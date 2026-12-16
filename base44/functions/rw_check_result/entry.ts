import { createClientFromRequest } from "npm:@base44/sdk";
import { callRailway, verifyFromRailway } from "../../shared/railway.ts";
import { applyCheckResult } from "../../shared/v1/check-results.ts";
import { appUrlFrom, notify } from "../../shared/v1/notify.ts";

const reply = (status, body) => Response.json(body, { status });

// Railway → Base44: the result of a video check. Only calls signed by Railway are
// accepted. A result for an older attempt, or for a video already decided, changes
// nothing, so a repeat is harmless. A failure answers 5xx and Railway retries.
export default async (req) => {
  if (req.method !== "POST") return reply(400, { code: "invalid_input", message: "POST only." });
  let result;
  try {
    result = await verifyFromRailway(req, "rw_check_result");
  } catch {
    return reply(409, { code: "invalid_state", message: "This app isn't connected to Railway yet." });
  }
  if (!result.ok) return reply(401, { code: "unauthorized", message: "Bad signature.", reason: result.reason });
  try {
    const client = createClientFromRequest(req);
    const db = client.asServiceRole.entities;
    const send = (input) => notify({ base44: client }, { ...input, app_url: appUrlFrom(req) });
    const { status, out } = await applyCheckResult({ db, railway: callRailway, notify: send, body: result.body });
    return status === 200 ? reply(200, { data: out }) : reply(status, out);
  } catch (err) {
    console.error("rw_check_result", result.body?.submission_id, err?.message);
    return reply(503, { code: "temporary_failure", message: "Try again." });
  }
};
