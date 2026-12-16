import { findById, getCaller, requireSignedIn, requireTaskAccess } from "../../shared/auth.ts";
import { REVIEW_URL_SECONDS, signedUrl } from "../../shared/media.ts";
import { ApiError, handle, isString, maxLength, oneOf, required, validate } from "../../shared/response.ts";
import { evidenceContributorView, evidenceStaffView, productView, taskContributorView, taskStaffView } from "../../shared/views.ts";

// Read one film task, shaped for who is asking.
//   reviewer    = staff of the task's retailer: full task, every evidence revision,
//                 the group's question summary and the product
//   contributor = the task's assigned contributor only: brief, exact setup, shot
//                 outline, reward, their evidence revisions and review notes
// { task_id, as? }: "as" picks the view when the caller is both (the demo
// account); by default staff get the reviewer view.
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getCaller(req));
  validate(input, {
    task_id: [required(), isString(), maxLength(64)],
    as: [oneOf(["reviewer", "contributor"])],
  });

  const db = caller.base44.asServiceRole.entities;
  const [task] = await findById(db.FilmTask, input.task_id);
  if (!task) throw new ApiError("not_found", "That task does not exist.");

  const isStaff = caller.retailer_ids.includes(task.retailer_id);
  const role = input.as ?? (isStaff ? "reviewer" : "contributor");
  requireTaskAccess(caller, task, role);

  const evidence = (await db.Evidence.filter({ task_id: task.id }, "revision", 100)).sort((a, b) => a.revision - b.revision);
  const [product] = task.product_id ? await db.Product.filter({ id: task.product_id }) : [];
  const latest = evidence[evidence.length - 1] ?? null;
  // Short-lived playback links, created per request; the storage location itself is never returned.
  const urls = await Promise.all(evidence.map((e) => signedUrl(caller, e.video_ref, REVIEW_URL_SECONDS)));

  if (role === "reviewer") {
    const [group] = await db.QuestionGroup.filter({ id: task.group_id });
    return {
      role,
      task: taskStaffView(task),
      product: productView(product),
      group: group
        ? { id: group.id, representative_question: group.representative_question, question_count: group.question_count, known_shopper_count: group.known_shopper_count }
        : null,
      evidence: evidence.map((e, i) => evidenceStaffView(e, urls[i])),
    };
  }

  return {
    role,
    task: taskContributorView(task),
    product: product ? { display_name: product.display_name, product_key: product.product_key, variant_key: product.variant_key, setup_notes: product.setup_notes } : null,
    evidence: evidence.map((e, i) => evidenceContributorView(e, urls[i])),
    review_note: latest?.reviewer_note ?? null,
  };
});
