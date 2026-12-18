import { createClientFromRequest } from "npm:@base44/sdk";
import { verifyFromRailway } from "../../shared/railway.ts";
import { appUrlFrom, notify } from "../../shared/v1/notify.ts";
import { applyMoneyUpdate, checkMoneyUpdate } from "../../shared/v1/money.ts";

const reply = (status, body) => Response.json(body, { status });

// Railway → Base44 after every ledger change: the latest wallet, earnings or video money
// state, with a version. Only calls signed by Railway are accepted. A version not newer
// than the stored one is ignored, so a late or repeated call is harmless. A failure
// answers 5xx and Railway sends it again, newer.
export default async (req) => {
  if (req.method !== "POST") return reply(400, { code: "invalid_input", message: "POST only." });
  let result;
  try {
    result = await verifyFromRailway(req, "rw_money_update");
  } catch {
    return reply(409, { code: "invalid_state", message: "This app isn't connected to Railway yet." });
  }
  if (!result.ok) return reply(401, { code: "unauthorized", message: "Bad signature.", reason: result.reason });
  const problem = checkMoneyUpdate(result.body);
  if (problem) return reply(400, { code: "invalid_input", message: problem });
  try {
    const client = createClientFromRequest(req);
    const send = (input) => notify({ base44: client }, { ...input, app_url: appUrlFrom(req) });
    return reply(200, { data: await applyMoneyUpdate(client.asServiceRole.entities, result.body, { notify: send }) });
  } catch (err) {
    console.error("rw_money_update", err?.message);
    return reply(500, { code: "temporary_failure", message: "Couldn't save that. Send it again." });
  }
};
