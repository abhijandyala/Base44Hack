import { createClientFromRequest } from "npm:@base44/sdk";
import { verifyFromRailway } from "../../shared/railway.ts";
import { applyRollup, checkRollup } from "../../shared/v1/stats-rollup.ts";

const reply = (status, body) => Response.json(body, { status });

// Railway → Base44 every 5 minutes: absolute daily totals of widget plays for answers
// with new events. Only calls signed by Railway are accepted. Safe to repeat. A failure
// answers 5xx and Railway sends the same rows again on its next run.
export default async (req) => {
  if (req.method !== "POST") return reply(400, { code: "invalid_input", message: "POST only." });
  let result;
  try {
    result = await verifyFromRailway(req, "rw_stats_rollup");
  } catch {
    return reply(409, { code: "invalid_state", message: "This app isn't connected to Railway yet." });
  }
  if (!result.ok) return reply(401, { code: "unauthorized", message: "Bad signature.", reason: result.reason });
  const problem = checkRollup(result.body);
  if (problem) return reply(400, { code: "invalid_input", message: problem });
  try {
    const db = createClientFromRequest(req).asServiceRole.entities;
    return reply(200, { data: { ok: true, ...(await applyRollup(db, result.body.rows)) } });
  } catch (err) {
    console.error("rw_stats_rollup", err?.message);
    return reply(503, { code: "temporary_failure", message: "Try again." });
  }
};
