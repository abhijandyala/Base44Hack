import { getCaller, requireStaffRetailer } from "../../shared/auth.ts";
import { loadOwned } from "../../shared/groups.ts";
import { withOperation } from "../../shared/operations.ts";
import { outreachView, requestBrandApprovalFor } from "../../shared/outreach.ts";
import { ApiError, handle, isString, maxLength, required, validate } from "../../shared/response.ts";

// Staff. Asks the Oasis Planner to get the brand lead's YES/NO on filming a
// suggested or reviewed group. Runs automatically for every new Oasis group
// (get_oasis_status); call it for any other group. The answer is applied by
// sync_oasis through review_group. One request per group.
//   { group_id, operation_id } -> { outreach, created }
export default handle(async ({ req, input }) => {
  const caller = await getCaller(req);
  requireStaffRetailer(caller);
  validate(input, {
    group_id: [required(), isString(), maxLength(64)],
    operation_id: [required(), isString(), maxLength(100)],
  });
  const group = await loadOwned(caller, "QuestionGroup", input.group_id);
  if (!["suggested", "reviewed"].includes(group.status)) {
    throw new ApiError("invalid_state", `This group is ${group.status.replace("_", " ")}, so there is nothing to approve.`);
  }
  return withOperation(caller, { function_name: "request_brand_approval", operation_id: input.operation_id, retailer_id: group.retailer_id }, async () => {
    const { outreach, created } = await requestBrandApprovalFor(caller, group, { operation_id: input.operation_id });
    return { outreach: outreachView(outreach), created };
  });
});
