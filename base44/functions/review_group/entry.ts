import { waitUntil } from "base44:runtime";
import { getCaller, normalizeEmail, requireStaffRetailer } from "../../shared/auth.ts";
import { recordEvent } from "../../shared/events.ts";
import { assertTransition, loadOwned, settleSingleTask } from "../../shared/groups.ts";
import { withOperation } from "../../shared/operations.ts";
import { notifyCreatorFor } from "../../shared/outreach.ts";
import { ApiError, handle, isString, maxLength, oneOf, required, validate } from "../../shared/response.ts";
import { groupView, taskStaffView } from "../../shared/views.ts";

// Staff-only brand review of a question group.
//   save                 edit brief / shot_outline / setup / note   suggested|reviewed -> reviewed
//   reject               not worth filming                          suggested|reviewed -> rejected
//   use_existing_answer  already answered elsewhere                 suggested|reviewed -> resolved_existing
//   approve_task         commission one clip                        suggested|reviewed -> task_approved
// approve_task on a task_approved group returns its existing task. Anything else
// returns invalid_state. Every mutation is keyed by operation_id.
// A newly approved task is handed to the Oasis Producer automatically (notify_creator).
const REWARD_CENTS = 1500;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default handle(async ({ req, input }) => {
  const caller = await getCaller(req);
  requireStaffRetailer(caller);
  validate(input, {
    group_id: [required(), isString(), maxLength(64)],
    action: [required(), oneOf(["save", "reject", "use_existing_answer", "approve_task"])],
    brief: [isString(), maxLength(2000)],
    shot_outline: [isString(), maxLength(2000)],
    setup: [isString(), maxLength(2000)],
    note: [isString(), maxLength(2000)],
    contributor_email: [isString(), maxLength(254)],
    operation_id: [required(), isString(), maxLength(100)],
  });
  const contributor_email = input.contributor_email === undefined ? caller.email : normalizeEmail(input.contributor_email);
  if (input.action === "approve_task" && !EMAIL.test(contributor_email)) {
    throw new ApiError("invalid_input", "Some fields are not valid.", {
      field_errors: [{ field: "contributor_email", message: "contributor_email must be an email address" }],
    });
  }

  const group0 = await loadOwned(caller, "QuestionGroup", input.group_id);
  let newTask = null; // set only when this call created the group's task

  const data = await withOperation(
    caller,
    { function_name: "review_group", operation_id: input.operation_id, retailer_id: group0.retailer_id },
    async () => {
      const db = caller.base44.asServiceRole.entities;
      const group = await loadOwned(caller, "QuestionGroup", input.group_id); // fresh read inside the claim

      // Double click or retry with a new operation_id: the group's task already exists.
      if (input.action === "approve_task" && group.status === "task_approved") {
        const { task } = await settleSingleTask(db, group.id);
        if (task) return { group: groupView(group), task: taskStaffView(task) };
      }

      const to = assertTransition(group, input.action);
      const edits = {};
      for (const field of ["brief", "shot_outline", "setup"]) {
        if (input[field] !== undefined) edits[field] = input[field].trim();
      }
      if (input.note !== undefined) edits.review_note = input.note.trim();

      if (input.action === "save" && Object.keys(edits).length === 0) {
        throw new ApiError("invalid_input", "Nothing to save: send brief, shot_outline, setup or note.");
      }

      let task = null;
      if (input.action === "approve_task") {
        const final = { ...group, ...edits };
        const missing = ["brief", "setup"].filter((f) => typeof final[f] !== "string" || final[f].trim() === "");
        if (missing.length > 0) {
          throw new ApiError("invalid_input", "A clip can't be commissioned without a brief and the exact setup.", {
            field_errors: missing.map((field) => ({ field, message: `${field} is required to approve a task` })),
          });
        }
        // Look up first, create only if none, then settle any race to one task.
        const existing = await settleSingleTask(db, group.id);
        task =
          existing.task ??
          (await db.FilmTask.create({
            retailer_id: group.retailer_id,
            group_id: group.id,
            product_id: group.product_id,
            status: "approved",
            brief: final.brief,
            shot_outline: final.shot_outline ?? null,
            setup: final.setup,
            contributor_email,
            reward_cents: REWARD_CENTS,
            reward_is_simulated: true,
            approved_at: new Date().toISOString(),
          }));
        const settled = await settleSingleTask(db, group.id);
        if (settled.task && settled.task.id !== task.id) task = settled.task;
        else if (!existing.task) {
          newTask = task;
          await recordEvent(caller, {
            retailer_id: group.retailer_id,
            entity: "FilmTask",
            entity_id: task.id,
            to_status: "approved",
            note: `commissioned from group ${group.id} for ${contributor_email}`,
          });
        }
      }

      const updated = await db.QuestionGroup.update(group.id, { ...edits, status: to });
      if (to !== group.status) {
        await recordEvent(caller, {
          retailer_id: group.retailer_id,
          entity: "QuestionGroup",
          entity_id: group.id,
          from_status: group.status,
          to_status: to,
          note: edits.review_note ?? null,
        });
      }
      return task ? { group: groupView(updated), task: taskStaffView(task) } : { group: groupView(updated) };
    },
  );

  // The Oasis Producer commissions the creator. Best effort and after the
  // response: a failure here never fails the approval (see OasisOutreach).
  if (newTask) {
    waitUntil(notifyCreatorFor(caller, newTask).catch((error) => console.error("notifyCreatorFor failed", error?.message)));
  }
  return data;
});
