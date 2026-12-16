import { isRecordId } from "../access.ts";

// Names for money screens (Phase 8 card 5): which posting or video a ledger row is about.
// Railway only knows ids; Base44 knows what they were.

/** { [submission_id]: { posting_id, question, product, brand, creator } } */
export async function aboutSubmissions(db, ids) {
  const subIds = [...new Set(ids)].filter(isRecordId).slice(0, 200);
  if (!subIds.length) return new Map();
  const subs = await db.Submission.filter({ id: { $in: subIds } }, undefined, 200);
  const postings = await aboutPostings(db, subs.map((s) => s.posting_id));
  const creatorIds = [...new Set(subs.map((s) => s.creator_id))].filter(isRecordId);
  const creators = creatorIds.length ? await db.CreatorProfile.filter({ id: { $in: creatorIds } }, undefined, 200) : [];
  const creatorBy = new Map(creators.map((c) => [c.id, c]));
  return new Map(subs.map((s) => [s.id, { ...(postings.get(s.posting_id) ?? {}), posting_id: s.posting_id, creator: creatorBy.get(s.creator_id)?.first_name ?? null }]));
}

/** { [posting_id]: { posting_id, question, product, product_image, brand, brand_logo } } */
export async function aboutPostings(db, ids) {
  const postingIds = [...new Set(ids)].filter(isRecordId).slice(0, 200);
  if (!postingIds.length) return new Map();
  const postings = await db.Posting.filter({ id: { $in: postingIds } }, undefined, 200);
  const productIds = [...new Set(postings.map((p) => p.product_id))].filter(isRecordId);
  const brandIds = [...new Set(postings.map((p) => p.brand_id))].filter(isRecordId);
  const [products, brands] = await Promise.all([
    productIds.length ? db.BrandProduct.filter({ id: { $in: productIds } }, undefined, 200) : [],
    brandIds.length ? db.Brand.filter({ id: { $in: brandIds } }, undefined, 200) : [],
  ]);
  const productBy = new Map(products.map((p) => [p.id, p]));
  const brandBy = new Map(brands.map((b) => [b.id, b]));
  return new Map(postings.map((p) => {
    const product = productBy.get(p.product_id);
    const brand = brandBy.get(p.brand_id);
    return [p.id, {
      posting_id: p.id,
      question: p.question_text ?? null,
      product: product?.title ?? null,
      product_image: product?.image_url ?? null,
      brand: brand?.name ?? null,
      brand_logo: brand?.logo_url ?? null,
    }];
  }));
}
