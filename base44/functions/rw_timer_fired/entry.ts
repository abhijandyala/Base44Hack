import { createClientFromRequest } from "npm:@base44/sdk";
import { callRailway, verifyFromRailway } from "../../shared/railway.ts";
import { onTimerFired } from "../../shared/v1/timers.ts";
import { appUrlFrom, notify } from "../../shared/v1/notify.ts";

const reply = (status, body) => Response.json(body, { status });

// Railway → Base44: a timer is due. Only calls signed by Railway are accepted. Re-checks
// the record before acting, so a timer that fires twice changes nothing. A failure
// answers 5xx and Railway retries after 1, 5 and 30 minutes.
export default async (req) => {
  if (req.method !== "POST") return reply(400, { code: "invalid_input", message: "POST only." });
  let result;
  try {
    result = await verifyFromRailway(req, "rw_timer_fired");
  } catch {
    return reply(409, { code: "invalid_state", message: "This app isn't connected to Railway yet." });
  }
  if (!result.ok) return reply(401, { code: "unauthorized", message: "Bad signature.", reason: result.reason });
  try {
    const client = createClientFromRequest(req);
    const db = client.asServiceRole.entities;
    const send = (input) => notify({ base44: client }, { ...input, app_url: appUrlFrom(req) });
    const out = await onTimerFired({ db, railway: callRailway, body: result.body, notify: send });
    return reply(200, { data: out });
  } catch (err) {
    console.error("rw_timer_fired", result.body?.key, err?.message);
    return reply(503, { code: "temporary_failure", message: "Try again." });
  }
};
