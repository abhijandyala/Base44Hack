import { createClientFromRequest } from "npm:@base44/sdk";
import { verifyFromRailway } from "../../shared/railway.ts";
import { appUrlFrom, notify } from "../../shared/v1/notify.ts";

const reply = (status, body) => Response.json(body, { status });
const text = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
// What Railway sends in `kind`; anything else (and no kind at all) is the nightly money check.
const ALERT_KINDS = new Set(["stripe_refund_unexpected", "stripe_dispute"]);
const DEFAULT_TITLES = {
  money_check: "Money check: something doesn't match",
  stripe_refund_unexpected: "Stripe refunded money Creatory didn't send",
  stripe_dispute: "A card payment is disputed at Stripe",
};

// Railway → Base44 when the nightly money check finds something that doesn't match
// (Phase 8 card 6), or Stripe shows a refund Creatory didn't send or a dispute (Phase 10
// card 1, services/railway/src/refunds.ts). Only calls signed by Railway are accepted.
// Every Creatory admin gets it in their inbox, and by email once Resend is set up. The
// same alert is told once: its kind and id together (money checks and Stripe alerts are
// numbered separately, so the id alone can repeat).
export default async (req) => {
  if (req.method !== "POST") return reply(400, { code: "invalid_input", message: "POST only." });
  let result;
  try {
    result = await verifyFromRailway(req, "rw_money_alert");
  } catch {
    return reply(409, { code: "invalid_state", message: "This app isn't connected to Railway yet." });
  }
  if (!result.ok) return reply(401, { code: "unauthorized", message: "Bad signature.", reason: result.reason });
  const b = result.body ?? {};
  const check_id = text(b.check_id, 20);
  if (!/^[0-9]{1,18}$/.test(check_id)) return reply(400, { code: "invalid_input", message: "check_id is not valid." });
  const kind = ALERT_KINDS.has(b.kind) ? b.kind : "money_check";
  const data = {
    kind,
    check_id,
    title: text(b.title, 160) || DEFAULT_TITLES[kind],
    lines: (Array.isArray(b.lines) ? b.lines : []).slice(0, 11).map((l) => text(l, 300)),
    mode: text(b.mode, 20),
  };
  try {
    const client = createClientFromRequest(req);
    const db = client.asServiceRole.entities;
    const admins = (await db.User.filter({ role: "admin" }, undefined, 50)).filter((u) => u?.id);
    let told = 0;
    for (const admin of admins) {
      // Once per check per admin, so Railway can safely send it again.
      const recent = await db.Notification.filter({ user_id: admin.id, event: "money_alert" }, "-created_date", 20);
      if (recent.some((n) => n?.data?.check_id === check_id && (n.data.kind ?? "money_check") === kind)) continue;
      await notify({ base44: client }, { user_id: admin.id, event: "money_alert", data, app_url: appUrlFrom(req) });
      told++;
    }
    console.warn(`rw_money_alert: ${kind} ${check_id} told ${told} of ${admins.length} admins`);
    return reply(200, { data: { admins: admins.length, told } });
  } catch (err) {
    console.error("rw_money_alert", err?.message);
    return reply(500, { code: "temporary_failure", message: "Couldn't tell the admins. Send it again." });
  }
};
