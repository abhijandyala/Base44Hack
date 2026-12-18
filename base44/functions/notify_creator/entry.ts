import { findById, getCaller, requireSignedIn, requireTaskAccess } from "../../shared/auth.ts";
import { withOperation } from "../../shared/operations.ts";
import { notifyCreatorFor, outreachView } from "../../shared/outreach.ts";
import { ApiError, handle, isBoolean, isString, maxLength, required, validate } from "../../shared/response.ts";

// Staff of the task's retailer. Asks the Oasis Producer to commission the task's
// creator (or, with reminder: true, to send one reminder). Runs automatically
// when review_group approves a task; call it to resend or remind.
//   { task_id, operation_id, reminder? } -> { outreach, created }
// One commission per task: a repeat returns the existing outreach.
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getCaller(req));
  validate(input, {
    task_id: [required(), isString(), maxLength(64)],
    operation_id: [required(), isString(), maxLength(100)],
    reminder: [isBoolean()],
  });
  const [task] = await findById(caller.base44.asServiceRole.entities.FilmTask, input.task_id);
  if (!task) throw new ApiError("not_found", "That task does not exist.");
  requireTaskAccess(caller, task, "reviewer");
  if (input.reminder === true && !["approved", "revision_requested"].includes(task.status)) {
    throw new ApiError("invalid_state", "A reminder only makes sense while the task is waiting for a clip.");
  }
  return withOperation(caller, { function_name: "notify_creator", operation_id: input.operation_id, retailer_id: task.retailer_id }, async () => {
    const { outreach, created } = await notifyCreatorFor(caller, task, { reminder: input.reminder === true, operation_id: input.operation_id });
    return { outreach: outreachView(outreach), created };
  });
});
