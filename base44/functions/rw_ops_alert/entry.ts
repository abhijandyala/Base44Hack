import { createClientFromRequest } from "npm:@base44/sdk";
import { verifyFromRailway } from "../../shared/railway.ts";
import { appUrlFrom, notify } from "../../shared/v1/notify.ts";
import { checkOpsAlert, tellAdminsOnce } from "../../shared/v1/ops-alert.ts";

const reply = (status, body) => Response.json(body, { status });

// Railway → Base44 when something failed for good on Railway, or a Base44 function keeps
// failing (Phase 10 card 3, docs/build/ops-design.md §3). Only calls signed by Railway are
// accepted. In: { alert_key, kind, title, lines, severity, link? }. Every Creatory admin
// gets an ops_alert notification (email once Resend is set), once per alert_key, so
// Railway can safely send it again.
export default async (req) => {
  if (req.method !== "POST") return reply(400, { code: "invalid_input", message: "POST only." });
  let result;
  try {
    result = await verifyFromRailway(req, "rw_ops_alert");
  } catch {
    return reply(409, { code: "invalid_state", message: "This app isn't connected to Railway yet." });
  }
  if (!result.ok) return reply(401, { code: "unauthorized", message: "Bad signature.", reason: result.reason });
  const checked = checkOpsAlert(result.body);
  if (!checked.ok) return reply(400, { code: "invalid_input", message: `${checked.field} is not valid.` });
  const data = checked.data;
  try {
    const client = createClientFromRequest(req);
    const db = client.asServiceRole.entities;
    const app_url = appUrlFrom(req);
    const { admins, told } = await tellAdminsOnce(db, data, (user_id) =>
      notify({ base44: client }, { user_id, event: "ops_alert", data, app_url }),
    );
    console.warn(`rw_ops_alert: ${data.kind} ${data.alert_key} told ${told} of ${admins} admins`);
    return reply(200, { data: { admins, told } });
  } catch (err) {
    console.error("rw_ops_alert", err?.message);
    return reply(500, { code: "temporary_failure", message: "Couldn't tell the admins. Send it again." });
  }
};
