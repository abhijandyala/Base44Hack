import { allowFields, getById, getUser, isRecordId, requireBrandMember } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { postingFields, postingOut } from "../../shared/v1/postings.ts";

// Saves a draft posting for one verified question. A question has at most one draft:
// creating again for the same question updates that draft instead of adding another.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["brand_id", "question_id", "brief", "match", "requires_proof", "price_cents", "answers_wanted", "submission_cap", "deadline_at"]);
  const { brand } = await requireBrandMember(caller, data.brand_id);
  if (!isRecordId(data.question_id)) {
    throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "question_id", message: "question_id is required" }] });
  }
  const db = caller.base44.asServiceRole.entities;
  const question = await getById(db.BrandQuestion, data.question_id);
  if (!question || question.brand_id !== brand.id) throw new ApiError("not_found", "That question doesn't exist.");
  if (question.status !== "verified") {
    throw new ApiError("invalid_state", question.status === "posted" || question.status === "answered" ? "A posting already uses this question." : "Verify this question first.", {
      reason: question.status === "posted" || question.status === "answered" ? "question_in_use" : "question_not_verified",
    });
  }
  if (!question.product_id) {
    throw new ApiError("invalid_state", "Pick a product for this question first: owners answer about a product.", { reason: "question_has_no_product" });
  }
  const product = await getById(db.BrandProduct, question.product_id);
  if (!product || product.status !== "active") throw new ApiError("invalid_state", "Restore this product first.", { reason: "product_archived" });
  await rateLimit(caller, { name: "create_posting", limit: 60, windowSeconds: 3600 });

  const [draft] = await db.Posting.filter({ question_id: question.id, status: "draft" });
  const fields = postingFields(data, draft ?? {});
  let row;
  if (draft) {
    await db.Posting.update(draft.id, fields);
    row = { ...draft, ...fields };
  } else {
    row = await db.Posting.create({
      brand_id: brand.id,
      product_id: product.id,
      question_id: question.id,
      match: [],
      requires_proof: false,
      ...fields,
      status: "draft",
      funding: "manual",
      spots_taken: 0,
      approved_count: 0,
      reserved_cents: 0,
    });
    await db.AuditLog.create({ actor_user_id: caller.user_id, action: "posting.create", target_kind: "posting", target_id: row.id, after: { question_id: question.id, price_cents: row.price_cents } });
  }
  return { posting: postingOut(row, { product, question }) };
});
