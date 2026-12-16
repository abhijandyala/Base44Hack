import { createClientFromRequest } from "npm:@base44/sdk";
import { verifyFromRailway } from "../../shared/railway.ts";
import { appUrlFrom, notify } from "../../shared/v1/notify.ts";
import { applyResults, checkResults } from "../../shared/v1/discovery.ts";

const reply = (status, body) => Response.json(body, { status });

// Railway → Base44 when a question search is grouped and ranked (Phase 9). Only calls
// signed by Railway are accepted. Safe to repeat for the same run. Verified, rejected,
// posted and answered questions only get counts and quotes added. A failure answers 5xx
// and Railway sends it again after 1, 5, 30, 120 and 360 minutes.
export default async (req) => {
  if (req.method !== "POST") return reply(400, { code: "invalid_input", message: "POST only." });
  let result;
  try {
    result = await verifyFromRailway(req, "rw_discovery_results");
  } catch {
    return reply(409, { code: "invalid_state", message: "This app isn't connected to Railway yet." });
  }
  if (!result.ok) return reply(401, { code: "unauthorized", message: "Bad signature.", reason: result.reason });
  const problem = checkResults(result.body);
  if (problem) return reply(400, { code: "invalid_input", message: problem });
  try {
    const client = createClientFromRequest(req);
    const send = (input) => notify({ base44: client }, { ...input, app_url: appUrlFrom(req) });
    return reply(200, { data: await applyResults(client.asServiceRole.entities, result.body, { notify: send }) });
  } catch (err) {
    console.error("rw_discovery_results", result.body?.run_id, err?.message);
    return reply(500, { code: "temporary_failure", message: "Couldn't save that. Send it again." });
  }
};
