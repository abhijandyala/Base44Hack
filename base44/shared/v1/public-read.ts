// Loads what the public listings need: open postings with their brands and products.
// Demo postings only show off the live app (localhost and staging).
import { marketContext } from "../market/guard.ts";
import { isListed, publicOrder, PUBLIC_SCAN } from "./public-postings.ts";

export async function listedPostings(caller, req, now = Date.now()) {
  const db = caller.base44.asServiceRole.entities;
  const live = marketContext(caller, req).isLive;
  const rows = (await db.Posting.filter({ status: "open" }, "-created_date", PUBLIC_SCAN)).filter((p) => !(live && p.is_demo));
  const brandIds = [...new Set(rows.map((p) => p.brand_id))];
  const productIds = [...new Set(rows.map((p) => p.product_id))];
  // One query per table ($in), not one per row: several pages load this at once.
  const [brands, products] = await Promise.all([
    brandIds.length ? db.Brand.filter({ id: { $in: brandIds } }, undefined, PUBLIC_SCAN) : [],
    productIds.length ? db.BrandProduct.filter({ id: { $in: productIds } }, undefined, PUBLIC_SCAN) : [],
  ]);
  const brandBy = new Map(brands.map((b) => [b.id, b]));
  const productBy = new Map(products.map((p) => [p.id, p]));
  return rows
    .filter((p) => isListed(p, brandBy.get(p.brand_id), now))
    .sort(publicOrder)
    .map((p) => ({ posting: p, brand: brandBy.get(p.brand_id), product: productBy.get(p.product_id) ?? null }));
}
