import { waitUntil } from "base44:runtime";
import { findById, getCaller, requireSignedIn, requireTaskAccess } from "../../shared/auth.ts";
import { recordEvent } from "../../shared/events.ts";
import { PUBLIC_URL_SECONDS, REVIEW_URL_SECONDS, signedUrl } from "../../shared/media.ts";
import { withOperation } from "../../shared/operations.ts";
import { notifyShoppersFor } from "../../shared/outreach.ts";
import { ApiError, handle, isString, maxLength, oneOf, required, validate } from "../../shared/response.ts";
import { answerStaffView, evidenceStaffView, taskStaffView } from "../../shared/views.ts";

// Staff of the task's retailer review a submitted clip and control its answer.
//   request_revision  latest revision, submitted/approved -> evidence revision_requested, task revision_requested (note required)
//   approve           latest revision, submitted          -> evidence approved, task evidence_approved (not if inconclusive)
//   publish           an approved revision with consent   -> PublishedAnswer published (same slug on every republish)
//   withdraw          the task's published answer         -> answer withdrawn (gone from both public routes)
// Repeating an action that already happened returns the current state.
const ACTIONS = ["request_revision", "approve", "publish", "withdraw"];

const slugFor = (product, group) =>
  `${product.product_key}-${product.variant_key}-${group.id.slice(-6)}`.toLowerCase().replace(/[^a-z0-9-]+/g, "-");

export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getCaller(req));
  validate(input, {
    task_id: [required(), isString(), maxLength(64)],
    action: [required(), oneOf(ACTIONS)],
    evidence_id: [isString(), maxLength(64)],
    note: [isString(), maxLength(2000)],
    video_description: [isString(), maxLength(1000)],
    operation_id: [required(), isString(), maxLength(100)],
  });
  if (input.action !== "withdraw" && !input.evidence_id) {
    throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "evidence_id", message: "evidence_id is required" }] });
  }
  if (input.action === "request_revision" && !(input.note ?? "").trim()) {
    throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "note", message: "Tell the contributor what to change." }] });
  }

  const db = caller.base44.asServiceRole.entities;
  const [task0] = await findById(db.FilmTask, input.task_id);
  if (!task0) throw new ApiError("not_found", "That task does not exist.");
  requireTaskAccess(caller, task0, "reviewer");

  return withOperation(caller, { function_name: "review_evidence", operation_id: input.operation_id, retailer_id: task0.retailer_id }, async () => {
    const [task] = await db.FilmTask.filter({ id: task0.id });
    const evidence = input.evidence_id ? (await findById(db.Evidence, input.evidence_id, { task_id: task.id }))[0] : null;
    if (input.evidence_id && !evidence) throw new ApiError("not_found", "That revision does not exist for this task.");
    const isLatest = evidence && evidence.id === task.latest_evidence_id;
    const reply = async (t, e, answer = null) => ({
      task: taskStaffView(t),
      ...(e ? { evidence: evidenceStaffView(e, await signedUrl(caller, e.video_ref, REVIEW_URL_SECONDS)) } : {}),
      ...(answer ? { answer: { ...answerStaffView(answer), video_url: answer.status === "published" ? await signedUrl(caller, answer.public_video_ref, PUBLIC_URL_SECONDS) : null } } : {}),
    });
    const event = (entity, id, from, to, note = null) =>
      recordEvent(caller, { retailer_id: task.retailer_id, entity, entity_id: id, from_status: from, to_status: to, note });

    if (input.action === "request_revision") {
      if (evidence.status === "revision_requested") return reply(task, evidence);
      // The latest revision, submitted or already approved (to replace an approved clip, e.g. with
      // better footage). A published answer stays live on its old revision until a new one is published.
      if (!isLatest || !["submitted", "approved"].includes(evidence.status)) {
        throw new ApiError("invalid_state", `Only the latest revision can be sent back (this one is ${evidence.status.replace("_", " ")}).`);
      }
      const note = input.note.trim();
      const e = await db.Evidence.update(evidence.id, { status: "revision_requested", reviewer_note: note });
      const t = await db.FilmTask.update(task.id, { status: "revision_requested" });
      await event("Evidence", evidence.id, evidence.status, "revision_requested", note);
      await event("FilmTask", task.id, task.status, "revision_requested", note);
      return reply(t, e);
    }

    if (input.action === "approve") {
      if (evidence.status === "approved") return reply(task, evidence);
      if (!isLatest || evidence.status !== "submitted") {
        throw new ApiError("invalid_state", `Only the latest submitted revision can be approved (this one is ${evidence.status.replace("_", " ")}).`);
      }
      if (evidence.observed_result === "inconclusive") {
        throw new ApiError("invalid_state", "Inconclusive evidence can't be approved as an answer. Request a revision with what to clarify.");
      }
      const e = await db.Evidence.update(evidence.id, { status: "approved", ...(input.note ? { reviewer_note: input.note.trim() } : {}) });
      const t = await db.FilmTask.update(task.id, { status: "evidence_approved" });
      await event("Evidence", evidence.id, "submitted", "approved", input.note ?? null);
      await event("FilmTask", task.id, task.status, "evidence_approved");
      return reply(t, e);
    }

    const [existing] = await db.PublishedAnswer.filter({ group_id: task.group_id }, "created_date", 1);

    if (input.action === "withdraw") {
      if (!existing) throw new ApiError("invalid_state", "This task has no published answer to withdraw.");
      if (existing.status === "withdrawn") return reply(task, null, existing);
      const a = await db.PublishedAnswer.update(existing.id, { status: "withdrawn", withdrawn_at: new Date().toISOString() });
      await event("PublishedAnswer", existing.id, "published", "withdrawn", input.note ?? null);
      return reply(task, null, a);
    }

    // publish
    if (evidence.status !== "approved" || evidence.consent_to_publish !== true) {
      throw new ApiError("invalid_state", "Only an approved revision with the contributor's consent can be published.");
    }
    if (existing && existing.status === "published" && existing.evidence_id === evidence.id) {
      return reply(task, evidence, existing);
    }
    const [product] = await db.Product.filter({ id: task.product_id });
    const [group] = await db.QuestionGroup.filter({ id: task.group_id });
    const snapshot = {
      retailer_id: task.retailer_id,
      task_id: task.id,
      evidence_id: evidence.id,
      group_id: group.id,
      product_id: product.id,
      status: "published",
      product_key: product.product_key,
      variant_key: product.variant_key,
      display_name: product.display_name,
      question: group.representative_question,
      observed_result: evidence.observed_result,
      summary: evidence.summary,
      conditions: evidence.conditions,
      public_video_ref: evidence.video_ref,
      video_url: null, // never stored: signed per request
      video_description: (input.video_description ?? "").trim() || evidence.summary,
      published_at: new Date().toISOString(),
      withdrawn_at: null,
    };
    const answer = existing
      ? await db.PublishedAnswer.update(existing.id, snapshot) // same slug
      : await db.PublishedAnswer.create({ ...snapshot, slug: slugFor(product, group) });
    await event("PublishedAnswer", answer.id, existing?.status ?? null, "published", `revision ${evidence.revision}`);
    // The Oasis Concierge tells opted-in shoppers. Best effort, after the response.
    waitUntil(notifyShoppersFor(caller, answer).catch((error) => console.error("notifyShoppersFor failed", error?.message)));
    return reply(task, evidence, answer);
  });
});
