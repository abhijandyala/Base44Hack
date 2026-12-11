import { getCaller, requireStaffRetailer } from "../../shared/auth.ts";
import { loadOwned } from "../../shared/groups.ts";
import { withOperation } from "../../shared/operations.ts";
import { notifyShoppersFor, outreachView } from "../../shared/outreach.ts";
import { ApiError, handle, isString, maxLength, required, validate } from "../../shared/response.ts";

// Staff. Asks the Oasis Concierge to tell the shoppers who opted in that the
// answer is live. Runs automatically when review_evidence publishes.
//   { answer_id, operation_id } -> { outreach | null, recipients_count, created? }
// Only shoppers with a consented contact are included; none -> outreach null.
// One notification per publication: a repeat returns the existing outreach.
export default handle(async ({ req, input }) => {
  const caller = await getCaller(req);
  requireStaffRetailer(caller);
  validate(input, {
    answer_id: [required(), isString(), maxLength(64)],
    operation_id: [required(), isString(), maxLength(100)],
  });
  const answer = await loadOwned(caller, "PublishedAnswer", input.answer_id);
  if (answer.status !== "published") throw new ApiError("invalid_state", "Only a published answer can be announced.");
  return withOperation(caller, { function_name: "notify_shoppers", operation_id: input.operation_id, retailer_id: answer.retailer_id }, async () => {
    const result = await notifyShoppersFor(caller, answer, { operation_id: input.operation_id });
    return { outreach: outreachView(result.outreach), recipients_count: result.outreach?.recipients_count ?? result.recipients_count ?? 0, ...(result.created === undefined ? {} : { created: result.created }) };
  });
});
