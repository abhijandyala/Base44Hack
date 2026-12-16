// The shareable answer page /answers/:id (Phase 7 card 3): one published answer,
// its brand and product, and other published answers for the same product.
import { brandForWidget, publicAnswer } from "./widget.ts";

export const MORE_ANSWERS = 6;
const isWebUrl = (u) => typeof u === "string" && /^https?:\/\//i.test(u);

// Returns the page, or null when the answer isn't published on the answer page.
export async function answerPage(db, answer) {
  if (!answer || answer.status !== "published" || !(answer.placements ?? []).includes("answer_page")) return null;
  const [brand] = await db.Brand.filter({ id: answer.brand_id }, undefined, 1);
  if (!brand || brand.status === "suspended") return null;
  const main = await publicAnswer(db, answer, brand);
  if (!main) return null;
  const [product] = answer.product_id ? await db.BrandProduct.filter({ id: answer.product_id }, undefined, 1) : [];
  const siblings = answer.product_id
    ? (await db.Answer.filter({ brand_id: brand.id, product_id: answer.product_id, status: "published" }, "-published_at", 30))
        .filter((a) => a.id !== answer.id && (a.placements ?? []).includes("answer_page"))
        .sort((x, y) => String(y.published_at ?? "").localeCompare(String(x.published_at ?? "")))
    : [];
  const more = [];
  for (const a of siblings) {
    const one = await publicAnswer(db, a, brand);
    if (one) more.push(one);
    if (more.length >= MORE_ANSWERS) break;
  }
  return {
    answer: { ...main, published_at: answer.published_at ?? null },
    brand: { ...brandForWidget(brand), logo_url: isWebUrl(brand.logo_url) ? brand.logo_url : null, website_url: isWebUrl(brand.website_url) ? brand.website_url : null },
    product: product ? { title: product.title ?? null, url: isWebUrl(product.url) ? product.url : null, image_url: isWebUrl(product.image_url) ? product.image_url : null } : null,
    more,
  };
}
