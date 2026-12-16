// The answer widget (Phase 7 card 2): which product a page is, and the published
// answers for it. Pure logic over the entities; get_widget_answers is the door.

export const WIDGET_KEY = /^[a-km-zA-HJ-NP-Z2-9]{24}$/;
export const MAX_ANSWERS = 12;

const MUX_STREAM = "https://stream.mux.com";

// "https://www.Shop.com/products/rain-jacket/?variant=1#x" → "shop.com/products/rain-jacket"
export function normalizeUrl(raw) {
  try {
    const u = new URL(String(raw));
    if (!/^https?:$/.test(u.protocol)) return null;
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    const path = decodeURIComponent(u.pathname).replace(/\/+$/, "").toLowerCase();
    return `${host}${path}`;
  } catch {
    return null;
  }
}

// Shopify product pages also live under /collections/<x>/products/<handle>.
export function productHandle(raw) {
  const n = normalizeUrl(raw);
  const m = n && n.match(/\/products\/([^/]+)$/);
  return m ? m[1] : null;
}

// Validates the widget's product input. Returns { url, shopify_product_id, sku } or an error message.
export function readProductInput(product) {
  if (!product || typeof product !== "object" || Array.isArray(product)) return { error: "product is required" };
  const out = { url: null, shopify_product_id: null, sku: null };
  if (product.url != null) {
    if (typeof product.url !== "string" || product.url.length > 2000 || !normalizeUrl(product.url)) return { error: "product.url must be a web address" };
    out.url = product.url;
  }
  if (product.shopify_product_id != null) {
    const id = String(product.shopify_product_id).replace(/^gid:\/\/shopify\/Product\//, "");
    if (!/^\d{1,20}$/.test(id)) return { error: "product.shopify_product_id must be a Shopify product id" };
    out.shopify_product_id = id;
  }
  if (product.sku != null) {
    const sku = String(product.sku).trim();
    if (!sku || sku.length > 100) return { error: "product.sku must be 1 to 100 characters" };
    out.sku = sku;
  }
  if (!out.url && !out.shopify_product_id && !out.sku) return { error: "product needs a url, shopify_product_id or sku" };
  return out;
}

// The brand's product this page shows: Shopify id first, then SKU, then the page address.
export function matchProduct(products, input) {
  const live = products.filter((p) => p.status !== "archived");
  if (input.shopify_product_id) {
    const hit = live.find((p) => String(p.external_ids?.shopify_product_id ?? "").replace(/^gid:\/\/shopify\/Product\//, "") === input.shopify_product_id);
    if (hit) return hit;
  }
  if (input.sku) {
    const sku = input.sku.toLowerCase();
    const hit = live.find((p) => (p.external_ids?.skus ?? []).some((s) => String(s).toLowerCase() === sku));
    if (hit) return hit;
  }
  if (input.url) {
    const want = normalizeUrl(input.url);
    const exact = live.find((p) => p.url && normalizeUrl(p.url) === want);
    if (exact) return exact;
    const handle = productHandle(input.url);
    const host = want.split("/")[0];
    if (handle) {
      const hit = live.find((p) => p.url && productHandle(p.url) === handle && normalizeUrl(p.url).split("/")[0] === host);
      if (hit) return hit;
    }
  }
  return null;
}

// Where the widget plays an answer from. Mux: the public copy's MP4 (label burned in).
// Dev mode: the original file; the widget shows the label itself either way.
export function answerMedia(a) {
  const pub = a.public ?? {};
  if (pub.playback_id) {
    return { mode: "mux", video_url: `${MUX_STREAM}/${pub.playback_id}/highest.mp4`, poster_url: pub.thumbnail_url ?? `${MUX_STREAM.replace("stream", "image")}/${pub.playback_id}/thumbnail.jpg?width=640`, captions_url: pub.captions_url ?? null };
  }
  if (pub.provider === "dev" && pub.file_url) return { mode: "dev", video_url: pub.file_url, poster_url: null, captions_url: null };
  return null;
}

export function ownerLabel(verified, brandName) {
  return `${verified ? "Verified owner" : "Owner"} · Paid by ${brandName}`;
}

// The published answers for one product, newest first, as the widget shows them.
export async function widgetAnswers(db, { brand, product }) {
  const rows = (await db.Answer.filter({ brand_id: brand.id, product_id: product.id, status: "published" }, "-published_at", 50))
    .filter((a) => (a.placements ?? []).includes("widget"))
    .sort((x, y) => String(y.published_at ?? y.created_date ?? "").localeCompare(String(x.published_at ?? x.created_date ?? "")));
  const out = [];
  for (const a of rows) {
    const one = await publicAnswer(db, a, brand);
    if (one) out.push(one);
    if (out.length >= MAX_ANSWERS) break;
  }
  return out;
}

// One answer as shoppers see it (widget and answer page). Null when it has no media.
export async function publicAnswer(db, a, brand) {
  const media = answerMedia(a);
  if (!media) return null;
  const [question, sub, posting] = await Promise.all([
    a.question_id ? db.BrandQuestion.filter({ id: a.question_id }, undefined, 1).then((r) => r[0]) : null,
    a.submission_id ? db.Submission.filter({ id: a.submission_id }, undefined, 1).then((r) => r[0]) : null,
    a.posting_id && db.Posting ? db.Posting.filter({ id: a.posting_id }, undefined, 1).then((r) => r[0]) : null,
  ]);
  const item = sub?.ownership_id ? (await db.Ownership.filter({ id: sub.ownership_id }, undefined, 1))[0] : null;
  const card = a.creator_card ?? {};
  return {
    id: a.id,
    question_text: question?.text ?? posting?.question_text ?? "",
    ...media,
    duration_s: sub?.duration_s ?? sub?.mux?.duration_s ?? null,
    label: ownerLabel(item?.proof?.status === "verified", brand.name),
    creator_card: { first_name: card.first_name ?? "An owner", photo_url: card.photo_url ?? null, fit_line: card.fit_line ?? null },
  };
}

export function brandForWidget(brand) {
  return { name: brand.name, color: /^#[0-9a-f]{6}$/i.test(brand.colors?.primary ?? "") ? brand.colors.primary : "#1269C1" };
}
