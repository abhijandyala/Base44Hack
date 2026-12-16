import { allowFields, getUser, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { linkKey, productCard, productMatches } from "../../shared/v1/creator-profile.ts";
import { marketContext } from "../../shared/market/guard.ts";

const SCAN = 1000;
const LIMIT = 12;

// "Link an item": finds Creatory products by name or brand, or by a pasted product
// link (matched to BrandProduct.url, ignoring www, trailing slash and query).
// Active products of active brands only; demo products off the live app only.
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getUser(req));
  const data = allowFields(input, ["q"]);
  const q = typeof data.q === "string" ? data.q.trim() : "";
  if (q.length < 2 || q.length > 300) throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "q", message: "q must be 2 to 300 characters" }] });
  await rateLimit(caller, { name: "search_products", limit: 300, windowSeconds: 600 });

  const db = caller.base44.asServiceRole.entities;
  const live = marketContext(caller, req).isLive;
  const products = (await db.BrandProduct.filter({ status: "active" }, "-created_date", SCAN)).filter((p) => !(live && p.is_demo));
  const brandIds = [...new Set(products.map((p) => p.brand_id))];
  const brands = brandIds.length ? await db.Brand.filter({ id: { $in: brandIds } }, undefined, SCAN) : [];
  const brandBy = new Map(brands.filter((b) => b.status === "active").map((b) => [b.id, b]));
  const key = /^https?:\/\//i.test(q) ? linkKey(q) : null;
  const hits = products.filter((p) => brandBy.has(p.brand_id) && (key ? linkKey(p.url ?? "") === key : productMatches(p, brandBy.get(p.brand_id), q)));
  return { items: hits.slice(0, LIMIT).map((p) => productCard(p, brandBy.get(p.brand_id))), by_link: !!key };
});
