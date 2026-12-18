import { allowFields, getById, getUser, isRecordId, requireBrandMember, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { cleanQuestionText, MAX_PER_BRAND, nextStatus, questionOut, sameQuestionKey } from "../../shared/v1/questions.ts";

// Verify a suggestion, reject one (rejected questions can be verified again to restore
// them), or fix the wording. Editing a suggestion also verifies it. A question a posting
// already uses can't change.
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getUser(req));
  const data = allowFields(input, ["question_id", "action", "text"]);
  if (!isRecordId(data.question_id)) {
    throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "question_id", message: "question_id is required" }] });
  }
  const db = caller.base44.asServiceRole.entities;
  const question = await getById(db.BrandQuestion, data.question_id);
  if (!question || question.is_demo) throw new ApiError("not_found", "That question doesn't exist.");
  try {
    await requireBrandMember(caller, question.brand_id);
  } catch (error) {
    // Someone else's question: answer as if it didn't exist.
    if (error?.code === "forbidden" && !error.extras?.reason) throw new ApiError("not_found", "That question doesn't exist.");
    throw error;
  }
  const status = nextStatus(data.action, question.status);
  const patch = { status };
  if (data.action === "edit") {
    const text = cleanQuestionText(data.text);
    const key = sameQuestionKey(text);
    if (key !== sameQuestionKey(question.text)) {
      const siblings = await db.BrandQuestion.filter({ brand_id: question.brand_id }, "-created_date", MAX_PER_BRAND);
      if (siblings.some((q) => q.id !== question.id && (q.product_id || null) === (question.product_id || null) && sameQuestionKey(q.text) === key)) {
        throw new ApiError("invalid_input", "That question is already on this product.", { reason: "duplicate", field_errors: [{ field: "text", message: "That question is already on this product." }] });
      }
    }
    patch.text = text;
  }
  await rateLimit(caller, { name: "update_question", limit: 300, windowSeconds: 3600 });
  if (patch.status === question.status && (patch.text === undefined || patch.text === question.text)) {
    return { question: questionOut(question, null) };
  }
  await db.BrandQuestion.update(question.id, patch);
  await db.AuditLog.create({ actor_user_id: caller.user_id, action: `question.${data.action}`, target_kind: "question", target_id: question.id, before: { status: question.status, text: question.text }, after: patch });
  const product = question.product_id ? await getById(db.BrandProduct, question.product_id) : null;
  return { question: questionOut({ ...question, ...patch }, product) };
});
