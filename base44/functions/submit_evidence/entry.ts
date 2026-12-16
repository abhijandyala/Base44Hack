import { findById, getCaller, requireSignedIn, requireTaskAccess } from "../../shared/auth.ts";
import { recordEvent } from "../../shared/events.ts";
import { REVIEW_URL_SECONDS, signedUrl } from "../../shared/media.ts";
import { withOperation } from "../../shared/operations.ts";
import { ApiError, handle, isBoolean, isString, maxLength, oneOf, required, validate } from "../../shared/response.ts";
import { evidenceContributorView, taskContributorView } from "../../shared/views.ts";

// The assigned contributor submits a revision for review.
// { task_id, video_ref, observed_result, summary, conditions, confirmed_setup,
//   consent_to_publish, operation_id } -> { task, evidence }
// video_ref must be an upload from this contributor for this task. Each new
// clip makes a new revision (earlier ones are kept); resubmitting the same
// video_ref returns the revision it already made. The task moves to submitted.
const OPEN_STATUSES = ["approved", "revision_requested"];

export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getCaller(req));
  validate(input, {
    task_id: [required(), isString(), maxLength(64)],
    video_ref: [required(), isString(), maxLength(64)],
    observed_result: [required(), oneOf(["fit", "does_not_fit", "inconclusive"])],
    summary: [required(), isString(), maxLength(1000)],
    conditions: [required(), isString(), maxLength(1000)],
    confirmed_setup: [required(), isBoolean()],
    consent_to_publish: [required(), isBoolean()],
    operation_id: [required(), isString(), maxLength(100)],
  });
  const field_errors = [];
  if (input.confirmed_setup !== true) field_errors.push({ field: "confirmed_setup", message: "Confirm you filmed the exact setup in the brief." });
  if (input.consent_to_publish !== true) field_errors.push({ field: "consent_to_publish", message: "The clip can only be reviewed with consent to publish it." });
  if (field_errors.length > 0) throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors });

  const db = caller.base44.asServiceRole.entities;
  const [task0] = await findById(db.FilmTask, input.task_id);
  if (!task0) throw new ApiError("not_found", "That task does not exist.");
  requireTaskAccess(caller, task0, "contributor");

  const [upload] = await findById(db.EvidenceUpload, input.video_ref);
  if (!upload || upload.task_id !== task0.id || upload.uploaded_by_email !== caller.email) {
    throw new ApiError("invalid_input", "Some fields are not valid.", {
      field_errors: [{ field: "video_ref", message: "video_ref must be a clip you uploaded for this task." }],
    });
  }

  return withOperation(caller, { function_name: "submit_evidence", operation_id: input.operation_id, retailer_id: task0.retailer_id }, async () => {
    const all = await db.Evidence.filter({ task_id: task0.id }, "revision", 200);

    // Same clip again (a retry with a new operation_id): return the revision it already made.
    const already = all.find((e) => e.upload_id === upload.id);
    if (already) {
      const [task] = await db.FilmTask.filter({ id: task0.id });
      return { task: taskContributorView(task), evidence: evidenceContributorView(already, await signedUrl(caller, already.video_ref, REVIEW_URL_SECONDS)) };
    }

    const [task] = await db.FilmTask.filter({ id: task0.id });
    if (!OPEN_STATUSES.includes(task.status)) {
      throw new ApiError("invalid_state", `This task is ${task.status.replace("_", " ")}, so it isn't taking a new revision.`);
    }

    const revision = all.reduce((max, e) => Math.max(max, e.revision ?? 0), 0) + 1;
    const evidence = await db.Evidence.create({
      retailer_id: task.retailer_id,
      task_id: task.id,
      revision,
      status: "submitted",
      upload_id: upload.id,
      video_ref: upload.file_uri,
      uploaded_by_email: caller.email,
      observed_result: input.observed_result,
      summary: input.summary.trim(),
      conditions: input.conditions.trim(),
      confirmed_setup: true,
      consent_to_publish: true,
      operation_id: input.operation_id,
    });
    await db.EvidenceUpload.update(upload.id, { status: "attached" });
    const updated = await db.FilmTask.update(task.id, { status: "submitted", latest_evidence_id: evidence.id });
    await recordEvent(caller, { retailer_id: task.retailer_id, entity: "Evidence", entity_id: evidence.id, to_status: "submitted", note: `revision ${revision}` });
    await recordEvent(caller, { retailer_id: task.retailer_id, entity: "FilmTask", entity_id: task.id, from_status: task.status, to_status: "submitted", note: `revision ${revision}` });

    return {
      task: taskContributorView(updated),
      evidence: evidenceContributorView(evidence, await signedUrl(caller, evidence.video_ref, REVIEW_URL_SECONDS)),
    };
  });
});
