import { getCaller, requireStaffRetailer } from "../../shared/auth.ts";
import { oasisConfig, oasisListMessages, oasisThread } from "../../shared/oasis.ts";
import { recordEvent } from "../../shared/events.ts";
import { applyOutreachReply, outreachView } from "../../shared/outreach.ts";
import { ApiError, handle } from "../../shared/response.ts";

// Staff. Reads what the Oasis teammates reported and applies it. For each open
// outreach of the caller's retailer, it reads the replies in its request's
// thread, plus the room's recent main-timeline messages, and applies each
// teammate JSON block whose correlation token matches. Idempotent: a reply is
// applied once. Safe to call on a timer (every 10-30 s) while a screen is open.
// A brand lead's YES/NO to a brand_approval approves or rejects the group
// through review_group.
//   {} -> { checked, applied: [{ outreach_id, event, status }], outreach: [outreach view, newest first] }
const OPEN = ["sent", "acknowledged", "replied"];

// The brand's YES/NO goes through review_group itself, called as this same
// staff user, so the approval rules (one task per group, the Producer
// commission) are exactly the in-app ones. Keyed by the outreach, so a repeat
// sync never approves twice.
async function actOnBrandAnswer(caller, outreach, event) {
  const action = event === "brand_approved" ? "approve_task" : "reject";
  let action_result;
  try {
    const res = await caller.base44.functions.invoke("review_group", {
      group_id: outreach.group_id,
      action,
      note: event === "brand_approved" ? "Approved by the brand lead via Oasis" : "Declined by the brand lead via Oasis",
      operation_id: `oasis-${action}-${outreach.id}`,
    });
    const data = res.data?.data;
    action_result = action === "approve_task" ? `task_approved:${data?.task?.id ?? "?"}` : "rejected";
  } catch (error) {
    const body = error?.response?.data;
    action_result = `error:${body?.code ?? "temporary_failure"}: ${String(body?.message ?? error?.message ?? "").slice(0, 200)}`;
  }
  const updated = await caller.base44.asServiceRole.entities.OasisOutreach.update(outreach.id, { action_result });
  await recordEvent(caller, { retailer_id: outreach.retailer_id, entity: "QuestionGroup", entity_id: outreach.group_id, to_status: action === "approve_task" ? "task_approved" : "rejected", note: `brand answer via Oasis: ${action_result}` });
  return updated;
}

export default handle(async ({ req }) => {
  const caller = await getCaller(req);
  const retailer_id = requireStaffRetailer(caller);
  const cfg = await oasisConfig(caller.base44);
  if (!cfg.api_key || !cfg.room_id) throw new ApiError("invalid_state", "Oasis isn't set up (run oasis_setup).");
  const db = caller.base44.asServiceRole.entities;

  const open = await db.OasisOutreach.filter({ retailer_id, status: OPEN }, "-created_date", 25);
  const main = (await oasisListMessages(cfg.api_key, cfg.room_id, 50)).messages;
  const applied = [];
  for (let outreach of open) {
    if (!outreach.request_message_id) continue;
    const thread = (await oasisThread(cfg.api_key, cfg.room_id, outreach.request_message_id)).messages;
    const candidates = [...thread, ...main].filter((m) => String(m?.content ?? "").includes(outreach.correlation_token));
    candidates.sort((a, b) => String(a.sent_at).localeCompare(String(b.sent_at)));
    for (const message of candidates) {
      const result = await applyOutreachReply(caller, outreach, message);
      if (result) {
        outreach = result.outreach;
        const entry = { outreach_id: outreach.id, event: result.event, status: outreach.status };
        if (outreach.kind === "brand_approval" && ["brand_approved", "brand_declined"].includes(result.event) && !outreach.action_result) {
          outreach = await actOnBrandAnswer(caller, outreach, result.event);
          entry.action_result = outreach.action_result;
        }
        applied.push(entry);
      }
    }
  }
  const all = await db.OasisOutreach.filter({ retailer_id }, "-created_date", 50);
  return { checked: open.length, applied, outreach: all.map(outreachView) };
});
