import { waitUntil } from "base44:runtime";
import { getCaller, requireStaffRetailer } from "../../shared/auth.ts";
import { recordEvent } from "../../shared/events.ts";
import { computeGroupCounts, loadOwned } from "../../shared/groups.ts";
import { oasisConfig, oasisThread } from "../../shared/oasis.ts";
import { requestBrandApprovalFor } from "../../shared/outreach.ts";
import { extractJsonBlock, validatePlan } from "../../shared/planner.ts";
import { ApiError, handle, isString, maxLength, required, validate } from "../../shared/response.ts";
import { groupView } from "../../shared/views.ts";

// Staff-only. The state of one Oasis planning request; each call is one poll.
//   { request_id } -> { request_id, status: "pending" | "succeeded" | "failed", groups?, error_message?, planner_thinking? }
// Reads the Planner's replies in the request message's thread and takes the
// latest reply that carries this request's correlation token. A valid plan
// becomes QuestionGroups (origin "oasis", status "suggested", counts computed
// here from the stored questions). A malformed plan fails the request with the
// reason; groups from earlier requests are never touched. Past the deadline
// with no plan, the request fails as timed out. Retry with start_oasis and
// retry_of_request_id.
const ACTIVE = ["suggested", "reviewed", "task_approved"];

async function storedGroups(db, ids) {
  if (!ids?.length) return [];
  return (await db.QuestionGroup.filter({ id: ids }, "created_date", 100)).map(groupView);
}

export default handle(async ({ req, input }) => {
  const caller = await getCaller(req);
  requireStaffRetailer(caller);
  validate(input, { request_id: [required(), isString(), maxLength(64)] });
  const request = await loadOwned(caller, "OasisRequest", input.request_id);
  const db = caller.base44.asServiceRole.entities;
  const view = async (r, extra = {}) => ({
    request_id: r.id,
    status: r.status,
    ...(r.status === "succeeded" ? { groups: await storedGroups(db, r.group_ids), ...(r.last_error ? { note: r.last_error } : {}) } : {}),
    ...(r.status === "failed" ? { error_message: r.last_error ?? "The request failed." } : {}),
    ...extra,
  });

  if (request.status !== "pending") return view(request);

  const fail = async (last_error) => {
    const r = await db.OasisRequest.update(request.id, { status: "failed", last_error });
    await recordEvent(caller, { retailer_id: request.retailer_id, entity: "OasisRequest", entity_id: request.id, from_status: "pending", to_status: "failed", note: last_error });
    return view(r);
  };

  const cfg = await oasisConfig(caller.base44);
  if (!cfg.api_key || !cfg.room_id) throw new ApiError("invalid_state", "Oasis isn't set up.");
  if (!request.request_message_id) return fail("The request was never delivered to Oasis.");

  const thread = await oasisThread(cfg.api_key, cfg.room_id, request.request_message_id);
  const replies = thread.messages.filter(
    (m) => m?.sender_type === "agent" && (!cfg.planner_agent_id || m.sender_id === cfg.planner_agent_id) && String(m.content ?? "").includes(request.correlation_token),
  );
  const reply = replies[replies.length - 1];

  if (!reply) {
    const pastDeadline = request.deadline_at && Date.now() > Date.parse(request.deadline_at);
    if (pastDeadline) return fail("Oasis did not send a plan before the deadline (6 minutes). Retry with a new operation_id.");
    await db.OasisRequest.update(request.id, { polls: (request.polls ?? 0) + 1 });
    const thinking = Array.isArray(thread.thinking_agent_ids) ? thread.thinking_agent_ids.includes(cfg.planner_agent_id) : undefined;
    return view(request, { ...(thinking === undefined ? {} : { planner_thinking: thinking }), upstream_status: thread.status });
  }

  // Apply once: a parallel poll may have applied it already.
  const [fresh] = await db.OasisRequest.filter({ id: request.id });
  if (fresh.status !== "pending") return view(fresh);

  const product = await loadOwned(caller, "Product", request.product_id);
  const question_id_map = JSON.parse(request.question_id_map ?? "{}");
  const checked = validatePlan(extractJsonBlock(reply.content), { token: request.correlation_token, product, question_id_map });
  if (!checked.ok) return fail(`Oasis sent a plan Creatory could not use: ${checked.error}.`);

  // Questions grouped elsewhere since the request was sent are left out.
  const active = await db.QuestionGroup.filter({ retailer_id: request.retailer_id, product_id: product.id, status: ACTIVE }, "-created_date", 500);
  const taken = new Set(active.flatMap((g) => g.member_question_ids ?? []));
  const questions = await db.Question.filter({ id: Object.values(question_id_map) }, "created_date", 1000);
  const byId = new Map(questions.map((q) => [q.id, q]));

  const created = [];
  const createdGroups = [];
  for (const g of checked.groups) {
    const members = g.member_question_ids.filter((id) => byId.has(id) && !taken.has(id));
    if (members.length === 0) continue;
    const rep = byId.get(members.includes(g.representative_question_id) ? g.representative_question_id : members[0]);
    const flagNote = g.flags.length ? ` Flags: ${g.flags.join(", ")}.` : "";
    const group = await db.QuestionGroup.create({
      retailer_id: request.retailer_id,
      product_id: product.id,
      batch_id: request.batch_id,
      status: "suggested",
      origin: "oasis",
      representative_question: rep.question_text,
      member_question_ids: members,
      ...computeGroupCounts(members.map((id) => byId.get(id))),
      brief: g.brief,
      shot_outline: g.shot_outline,
      setup: g.setup,
      visual_action: g.visual_action,
      price_cents: g.price_cents,
      flags: g.flags,
      review_reason: `${g.review_reason ?? "Grouped by the Oasis Planner."}${flagNote}`,
      oasis_request_id: request.id,
    });
    members.forEach((id) => taken.add(id));
    created.push(group.id);
    createdGroups.push(group);
    await recordEvent(caller, { retailer_id: request.retailer_id, entity: "QuestionGroup", entity_id: group.id, to_status: "suggested", note: `from Oasis request ${request.id}` });
  }
  if (created.length === 0 && checked.groups.length > 0) return fail("Every question Oasis grouped is already in another group.");
  const note = created.length === 0 ? "Oasis found no group of these questions that one clip can answer." : null;

  const done = await db.OasisRequest.update(request.id, {
    status: "succeeded",
    group_ids: created,
    last_valid_group_ids: created,
    reply_message_id: reply.id ?? null,
    polls: (request.polls ?? 0) + 1,
    last_error: note,
  });
  await recordEvent(caller, { retailer_id: request.retailer_id, entity: "OasisRequest", entity_id: request.id, from_status: "pending", to_status: "succeeded", note: note ?? `${created.length} groups` });
  // The Planner asks the brand lead to approve each new group (best effort, after the response).
  if (createdGroups.length > 0) {
    waitUntil(
      Promise.all(createdGroups.map((g) => requestBrandApprovalFor(caller, g))).catch((error) => console.error("brand approval request failed", error?.message)),
    );
  }
  return view(done, note ? { note } : {});
});
