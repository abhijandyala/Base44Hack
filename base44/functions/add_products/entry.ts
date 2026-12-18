import { allowFields, getUser, requireBrandMember } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { canonicalUrl, MAX_PAGE_BYTES, MAX_URLS, productOut, readProductPage } from "../../shared/v1/products.ts";
import { checkUrl, safeFetch } from "../../shared/v1/site.ts";

const PARALLEL = 6;

// A brand pastes product page links; each page is read (JSON-LD, then Open Graph)
// through the guarded fetch in shared/v1/site.ts. Every URL is reported: added, or
// failed with a reason. A link the brand already added is reported, not duplicated.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["brand_id", "urls"]);
  const { brand } = await requireBrandMember(caller, data.brand_id);
  if (!Array.isArray(data.urls) || data.urls.length === 0 || data.urls.length > MAX_URLS || data.urls.some((u) => typeof u !== "string" || u.length > 2000)) {
    throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "urls", message: `urls must be 1 to ${MAX_URLS} links` }] });
  }
  await rateLimit(caller, { name: "add_products", limit: 20, windowSeconds: 3600 });
  await rateLimit(caller, { name: "add_products", limit: 40, windowSeconds: 3600, by: `brand:${brand.id}` });

  const db = caller.base44.asServiceRole.entities;
  const existing = await db.BrandProduct.filter({ brand_id: brand.id }, "-created_date", 2000);
  const known = new Set(existing.map((p) => p.url).filter(Boolean));

  const added = [];
  const failed = [];
  const jobs = [];
  const queued = new Set();
  for (const raw of data.urls) {
    const text = raw.trim();
    let url = null;
    try {
      url = await checkUrl(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    } catch {
      url = null;
    }
    if (!url) {
      failed.push({ url: text, message: "Not a public https link" });
      continue;
    }
    const canonical = canonicalUrl(url.toString());
    if (known.has(canonical) || queued.has(canonical)) {
      failed.push({ url: text, message: "Already added" });
      continue;
    }
    queued.add(canonical);
    jobs.push({ text, canonical });
  }

  const readOne = async ({ text, canonical }) => {
    let page;
    try {
      page = await safeFetch(canonical, { maxBytes: MAX_PAGE_BYTES, accept: "text/html" });
    } catch {
      return failed.push({ url: text, message: "We couldn't open that page" });
    }
    if (!/html/i.test(page.contentType)) return failed.push({ url: text, message: "That link isn't a web page" });
    const found = readProductPage(new TextDecoder().decode(page.bytes), page.url);
    if (!found) return failed.push({ url: text, message: "We couldn't find a product on that page" });
    const row = await db.BrandProduct.create({
      brand_id: brand.id,
      title: found.title,
      url: canonical,
      ...(found.image_url ? { image_url: found.image_url } : {}),
      ...(found.price ? { price: found.price } : {}),
      variants: found.variants,
      external_ids: { skus: found.skus },
      source: "link",
      status: "active",
    });
    added.push(productOut(row));
  };
  for (let i = 0; i < jobs.length; i += PARALLEL) {
    await Promise.all(jobs.slice(i, i + PARALLEL).map(readOne));
  }
  if (added.length) {
    await db.AuditLog.create({ actor_user_id: caller.user_id, action: "products.add", target_kind: "brand", target_id: brand.id, after: { added: added.length, failed: failed.length } });
  }
  return { added, failed };
});
