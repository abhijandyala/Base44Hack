import { allowFields, getUser } from "../../shared/access.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { DEMO_CREATOR_ID, creatorForRead } from "../../shared/v1/creator-read.ts";
import { activeItems, LIVE_SUBMISSION, ownedOut, productCard } from "../../shared/v1/creator-profile.ts";

// My stuff: the caller's own items, newest first, with the linked product (if any)
// and whether a live submission uses each one (then it can't be removed). The
// localhost demo creator id (off live only) reads its seeded items.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input ?? {}, ["creator_id"]);
  let creator;
  if (typeof data.creator_id === "string" && DEMO_CREATOR_ID.test(data.creator_id)) {
    creator = (await creatorForRead(caller, req, data.creator_id)).creator;
  } else {
    if (!caller.is_signed_in) throw new ApiError("unauthorized", "Sign in to continue.");
    [creator] = await caller.base44.asServiceRole.entities.CreatorProfile.filter({ user_id: caller.user_id });
    if (!creator) return { items: [] };
  }
  const db = caller.base44.asServiceRole.entities;
  const items = activeItems(await db.Ownership.filter({ creator_id: creator.id }, "-created_date", 500));
  const productIds = [...new Set(items.map((o) => o.product_id).filter(Boolean))];
  const products = productIds.length ? await db.BrandProduct.filter({ id: { $in: productIds } }, undefined, 500) : [];
  const brandIds = [...new Set(products.map((p) => p.brand_id))];
  const brands = brandIds.length ? await db.Brand.filter({ id: { $in: brandIds } }, undefined, 500) : [];
  const productBy = new Map(products.map((p) => [p.id, p]));
  const brandBy = new Map(brands.map((b) => [b.id, b]));
  const subs = items.length ? await db.Submission.filter({ creator_id: creator.id }, "-created_date", 500) : [];
  const inUse = new Set(subs.filter((s) => LIVE_SUBMISSION.has(s.status)).map((s) => s.ownership_id));
  return {
    items: items.map((o) => {
      const p = o.product_id ? productBy.get(o.product_id) : null;
      return { ...ownedOut(o), product: p ? productCard(p, brandBy.get(p.brand_id)) : null, in_use: inUse.has(o.id) };
    }),
  };
});
