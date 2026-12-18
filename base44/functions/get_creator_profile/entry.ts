import { allowFields, getById, getUser, isRecordId } from "../../shared/access.ts";
import { marketContext } from "../../shared/market/guard.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { activeItems } from "../../shared/v1/creator-profile.ts";
import { ANSWER_LIMIT, answerOut, appliedToBrand, fitOut, itemForProduct, itemOut, LIVE_ANSWER, profileView, statsOut, visibleItems } from "../../shared/v1/creator-view.ts";

const SCAN = 500;
const LEGACY_DEMO_ID = /^creator_[a-z0-9_]{1,40}$/;
const VIEWABLE_POSTING = new Set(["open", "full", "picking", "completed"]);

// A creator's profile as the caller may see it (privacy rules in creator-view.ts).
// Anyone can call it, signed out too. `posting_id` adds the fit block: the posting's
// product, whether they own it, its proof, and each who-can-answer rule as meets /
// unknown / does_not_meet. Old demo ids (creator_maya) open the v1 demo profile.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  await rateLimit(caller, { name: "get_creator_profile", limit: 240, windowSeconds: 600 });
  const data = allowFields(input, ["creator_id", "posting_id"]);
  const db = caller.base44.asServiceRole.entities;
  const live = marketContext(caller, req).isLive;

  let profile = null;
  if (isRecordId(data.creator_id)) profile = await getById(db.CreatorProfile, data.creator_id);
  else if (typeof data.creator_id === "string" && LEGACY_DEMO_ID.test(data.creator_id)) {
    profile = (await db.CreatorProfile.filter({ user_id: `demo:${data.creator_id}`, is_demo: true }))[0] ?? null;
  } else {
    throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "creator_id", message: "creator_id is required" }] });
  }
  if (data.posting_id !== undefined && data.posting_id !== null && !isRecordId(data.posting_id)) {
    throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "posting_id", message: "posting_id must be a record id" }] });
  }
  const isSelf = !!profile && caller.is_signed_in && profile.user_id === caller.user_id;
  if (!profile || (!isSelf && (profile.status !== "active" || (live && profile.is_demo)))) throw new ApiError("not_found", "We couldn't find that creator.");

  // Brands the caller is on, and whether this creator sent one of them a video.
  let brandIds = new Set();
  if (caller.is_signed_in && !isSelf) {
    brandIds = new Set((await db.BrandMember.filter({ user_id: caller.user_id, status: "active" })).map((m) => m.brand_id));
  }
  const [ownRows, answerRows, subs, posting] = await Promise.all([
    db.Ownership.filter({ creator_id: profile.id }, "-created_date", SCAN),
    db.Answer.filter({ creator_id: profile.id }, "-created_date", SCAN),
    brandIds.size ? db.Submission.filter({ creator_id: profile.id }, "-created_date", SCAN) : [],
    data.posting_id ? getById(db.Posting, data.posting_id) : null,
  ]);
  const level = isSelf ? "self" : appliedToBrand(subs, brandIds) ? "brand" : "public";

  const items = visibleItems(activeItems(ownRows), level);
  const answers = answerRows.filter((a) => LIVE_ANSWER.has(a.status) && !(live && a.is_demo)).slice(0, ANSWER_LIMIT);
  const fitPosting = posting && (VIEWABLE_POSTING.has(posting.status) || brandIds.has(posting.brand_id) || isSelf) && !(live && posting.is_demo) ? posting : null;

  const postingIds = [...new Set(answers.map((a) => a.posting_id).filter(Boolean))];
  const answerPostings = postingIds.length ? await db.Posting.filter({ id: { $in: postingIds } }, undefined, SCAN) : [];
  const productIds = [...new Set([...items.map((o) => o.product_id), ...answers.map((a) => a.product_id), fitPosting?.product_id].filter(Boolean))];
  const products = productIds.length ? await db.BrandProduct.filter({ id: { $in: productIds } }, undefined, SCAN) : [];
  const brandIdsNeeded = [...new Set([...products.map((p) => p.brand_id), ...answers.map((a) => a.brand_id), fitPosting?.brand_id].filter(Boolean))];
  const brands = brandIdsNeeded.length ? await db.Brand.filter({ id: { $in: brandIdsNeeded } }, undefined, SCAN) : [];
  const productBy = new Map(products.map((p) => [p.id, p]));
  const brandBy = new Map(brands.map((b) => [b.id, b]));
  const postingBy = new Map(answerPostings.map((p) => [p.id, p]));

  const fitProduct = fitPosting ? productBy.get(fitPosting.product_id) ?? null : null;
  const pinnedId = fitProduct ? itemForProduct(items, fitProduct)?.id : null;
  const ordered = pinnedId ? [items.find((o) => o.id === pinnedId), ...items.filter((o) => o.id !== pinnedId)] : items;

  return {
    viewer: level,
    profile: profileView(profile, level),
    stats: statsOut(profile, { answers, items }),
    owned_items: ordered.map((o) => {
      const product = o.product_id ? productBy.get(o.product_id) : null;
      return itemOut(o, { level, product, brand: product ? brandBy.get(product.brand_id) : null, pinned: o.id === pinnedId });
    }),
    approved_answers: answers.map((a) => answerOut(a, { posting: postingBy.get(a.posting_id), product: productBy.get(a.product_id), brand: brandBy.get(a.brand_id) })),
    ...(fitPosting ? { fit: fitOut({ posting: fitPosting, product: fitProduct, brand: brandBy.get(fitPosting.brand_id), items, attributes: profile.attributes, level }) } : {}),
  };
});
