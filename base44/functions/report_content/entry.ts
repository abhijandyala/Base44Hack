import { allowFields, getUser } from "../../shared/access.ts";
import { marketContext } from "../../shared/market/guard.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { handle } from "../../shared/response.ts";
import { REPORT_LIMITS, reportContent, reportInput, requireReporter } from "../../shared/v1/reports.ts";

// Reports a message, video, answer, profile or posting (Phase 10 card 2) to the admin
// queues. Signed in: anything the caller can see that isn't their own, 10 a day. Signed
// out: published answers only (the answer page), 5 a day per IP and 200 a day for all
// shoppers together; anything else is 401.
// One open report per reporter and target; reporting again updates it. Rules in
// shared/v1/reports.ts.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const fields = allowFields(input, ["target_kind", "target_id", "reason_code", "note"]);
  requireReporter(caller, fields.target_kind);
  const data = reportInput(fields);
  if (caller.is_signed_in) await rateLimit(caller, REPORT_LIMITS.signed_in);
  else {
    await rateLimit(caller, REPORT_LIMITS.signed_out);
    await rateLimit(caller, REPORT_LIMITS.signed_out_all);
  }
  const db = caller.base44.asServiceRole.entities;
  return reportContent(db, caller, data, { live: marketContext(caller, req).isLive });
});
