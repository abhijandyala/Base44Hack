import { allowFields, getById, getUser, isRecordId, requireBrandMember } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { cleanQuestionText, MAX_PER_BRAND, questionOut, sameQuestionKey } from "../../shared/v1/questions.ts";

const invalid = (field, message) => new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field, message }] });

// A brand teammate types a shopper question. Typed questions start verified: the
// brand wrote it, so there's nothing to approve. product_id empty = brand-wide.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["brand_id", "product_id", "variant_id", "text"]);
  const { brand } = await requireBrandMember(caller, data.brand_id);
  const text = cleanQuestionText(data.text);
  const db = caller.base44.asServiceRole.entities;

  let product = null;
  if (data.product_id !== undefined && data.product_id !== null && data.product_id !== "") {
    if (!isRecordId(data.product_id)) throw invalid("product_id", "product_id is not valid");
    product = await getById(db.BrandProduct, data.product_id);
    if (!product || product.brand_id !== brand.id) throw new ApiError("not_found", "That product doesn't exist.");
    if (product.status !== "active") throw new ApiError("invalid_state", "Restore this product before adding questions.", { reason: "product_archived" });
  }
  let variant_id = null;
  if (data.variant_id !== undefined && data.variant_id !== null && data.variant_id !== "") {
    if (!product) throw invalid("variant_id", "variant_id needs a product_id");
    if (!(product.variants ?? []).some((v) => v.id === data.variant_id)) throw invalid("variant_id", "That option isn't on this product");
    variant_id = data.variant_id;
  }
  await rateLimit(caller, { name: "add_question", limit: 120, windowSeconds: 3600 });

  const existing = await db.BrandQuestion.filter({ brand_id: brand.id }, "-created_date", MAX_PER_BRAND);
  if (existing.length >= MAX_PER_BRAND) throw new ApiError("invalid_state", "This brand has too many questions. Reject some first.", { reason: "too_many_questions" });
  const key = sameQuestionKey(text);
  const twin = existing.find((q) => (q.product_id || null) === (product?.id ?? null) && sameQuestionKey(q.text) === key);
  if (twin) {
    throw new ApiError("invalid_input", "That question is already on this product.", {
      reason: twin.status === "rejected" ? "duplicate_rejected" : "duplicate",
      field_errors: [{ field: "text", message: twin.status === "rejected" ? "You rejected this question before. Restore it instead." : "That question is already on this product." }],
    });
  }

  const row = await db.BrandQuestion.create({
    brand_id: brand.id,
    ...(product ? { product_id: product.id } : {}),
    ...(variant_id ? { variant_id } : {}),
    text,
    status: "verified",
    origin: "typed",
    times_asked: 0,
    examples: [],
  });
  await db.AuditLog.create({ actor_user_id: caller.user_id, action: "question.add", target_kind: "question", target_id: row.id, after: { text, product_id: product?.id ?? null } });
  return { question: questionOut(row, product) };
});
