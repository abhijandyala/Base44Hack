// Loads a posting for a brand teammate. Another brand's posting, or a demo one,
// answers not_found so nobody can tell it exists; signed out is always unauthorized.
import { getById, isRecordId, requireBrandMember, requireSignedIn } from "../access.ts";
import { ApiError } from "../response.ts";

export async function postingForMember(caller, posting_id, minRole = "member") {
  // Signed out is unauthorized before any lookup, so a real id and a made-up one answer alike.
  requireSignedIn(caller);
  if (!isRecordId(posting_id)) {
    throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "posting_id", message: "posting_id is required" }] });
  }
  const db = caller.base44.asServiceRole.entities;
  const posting = await getById(db.Posting, posting_id);
  if (!posting || posting.is_demo) throw new ApiError("not_found", "That posting doesn't exist.");
  try {
    const { brand, member } = await requireBrandMember(caller, posting.brand_id, minRole);
    return { db, posting, brand, member };
  } catch (error) {
    if (error?.code === "forbidden" && !error.extras?.reason) throw new ApiError("not_found", "That posting doesn't exist.");
    throw error;
  }
}

// The question and product a posting is about (either can be missing).
export async function postingContext(db, posting) {
  const [question, product] = await Promise.all([
    posting.question_id ? getById(db.BrandQuestion, posting.question_id) : null,
    posting.product_id ? getById(db.BrandProduct, posting.product_id) : null,
  ]);
  return { question, product };
}
