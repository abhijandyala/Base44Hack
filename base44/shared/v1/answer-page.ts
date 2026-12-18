// The shareable answer page /answers/:id (Phase 7 card 3): one published answer,
// its brand and product, and other published answers for the same product.
import { brandForWidget, publicAnswer } from "./widget.ts";

export const MORE_ANSWERS = 6;
const isWebUrl = (u) => typeof u === "string" && /^https?:\/\//i.test(u);

// Returns the page, or null when the answer isn't published on the answer page.
// brand.id (Phase 10) lets the page hide Report from the brand's own team.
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
    brand: { id: brand.id, ...brandForWidget(brand), logo_url: isWebUrl(brand.logo_url) ? brand.logo_url : null, website_url: isWebUrl(brand.website_url) ? brand.website_url : null },
    product: product ? { title: product.title ?? null, url: isWebUrl(product.url) ? product.url : null, image_url: isWebUrl(product.image_url) ? product.image_url : null } : null,
    more,
  };
}

/**
 * Whether the signed-in caller made this answer or is on its brand's team (get_answer_page's
 * answer.mine, Phase 10): the page shows them no Report button. Never says who the creator is.
 */
export async function ownsAnswer(db, user_id, answer) {
  if (!user_id || !answer) return false;
  const [profile] = answer.creator_id ? await db.CreatorProfile.filter({ id: answer.creator_id }, undefined, 1) : [];
  if (profile?.user_id === user_id) return true;
  const rows = answer.brand_id ? await db.BrandMember.filter({ brand_id: answer.brand_id, user_id, status: "active" }, "-created_date", 1) : [];
  return rows.length > 0;
}
