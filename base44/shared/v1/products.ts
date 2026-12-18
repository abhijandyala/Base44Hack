// Reading a product page (JSON-LD first, then Open Graph) and checking product fields.
// Pure helpers: tests pass HTML strings and plain values.

import { ApiError } from "../response.ts";
import { isHttpsUrl, isOwnImage } from "./me.ts";
import { attrs, decode } from "./site.ts";

export const MAX_URLS = 50;
export const MAX_VARIANTS = 100;
// Shopify product pages are often 2-3 MB of HTML.
export const MAX_PAGE_BYTES = 5 * 1024 * 1024;

const clean = (v, max = 200) => (typeof v === "string" ? decode(v).replace(/\s+/g, " ").trim().slice(0, max) : "");

export function toCents(value) {
  const n = typeof value === "number" ? value : Number(String(value ?? "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) && n > 0 && n < 10_000_000 ? Math.round(n * 100) : null;
}

const asArray = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]);
const typeOf = (node) => asArray(node?.["@type"]).join(" ");

function* nodes(data) {
  for (const item of asArray(data)) {
    if (!item || typeof item !== "object") continue;
    yield item;
    if (Array.isArray(item["@graph"])) yield* nodes(item["@graph"]);
  }
}

const imageOf = (v) => {
  const first = asArray(v)[0];
  return typeof first === "string" ? first : typeof first?.url === "string" ? first.url : null;
};

function offerPrice(offers) {
  for (const o of asArray(offers)) {
    const cents = toCents(o?.price ?? o?.lowPrice ?? o?.priceSpecification?.price);
    if (cents) return { amount_cents: cents, currency: clean(o?.priceCurrency ?? o?.priceSpecification?.priceCurrency, 3).toUpperCase() || null };
  }
  return null;
}

const titleCase = (s) => s.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).trim();

// Some stores list variants only as links, e.g. ".../flip-flop-natural-black?size=8".
function optionsFromUrl(href, baseSlug) {
  try {
    const u = new URL(href);
    const slug = u.pathname.split("/").filter(Boolean).pop() ?? "";
    const rest = baseSlug && slug.startsWith(`${baseSlug}-`) ? slug.slice(baseSlug.length + 1) : "";
    return {
      size: clean(u.searchParams.get("size") ?? "", 40) || null,
      color: clean(u.searchParams.get("color") ?? "", 40) || (rest ? titleCase(rest).slice(0, 40) : null),
    };
  } catch {
    return { size: null, color: null };
  }
}

function variantFrom(node, i, baseSlug) {
  const fromUrl = typeof node?.url === "string" ? optionsFromUrl(node.url, baseSlug) : { size: null, color: null };
  const size = clean(node?.size?.name ?? node?.size, 40) || fromUrl.size;
  const color = clean(node?.color, 40) || fromUrl.color;
  const sku = clean(node?.sku, 80) || null;
  const label = clean(node?.name, 80) || [size, color].filter(Boolean).join(" / ") || sku || `Option ${i + 1}`;
  const options = {};
  if (size) options.size = size;
  if (color) options.color = color;
  return { id: sku ?? `v${i + 1}`, label, options, ...(sku ? { sku } : {}) };
}

// { title, image_url, price, variants, skus } or null when the page isn't a product.
export function readProductPage(html, pageUrl) {
  const head = html.slice(0, 600_000);
  let product = null;
  // JSON-LD can sit anywhere in a big storefront page; meta tags are in the head.
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      for (const node of nodes(JSON.parse(m[1].trim()))) {
        if (/\bProduct(Group)?\b/.test(typeOf(node))) {
          product = node;
          break;
        }
      }
    } catch {
      // broken JSON-LD: try the next block
    }
    if (product) break;
  }
  const metas = [...head.matchAll(/<meta\b[^>]*>/gi)].map((m) => attrs(m[0]));
  const meta = (...keys) => {
    for (const key of keys) {
      const hit = metas.find((a) => (a.property ?? a.name ?? "").toLowerCase() === key)?.content;
      if (hit) return hit.trim();
    }
    return null;
  };
  const abs = (href) => {
    try {
      const u = new URL(href, pageUrl);
      return u.protocol === "https:" ? u.toString() : null;
    } catch {
      return null;
    }
  };

  const ogType = (meta("og:type") ?? "").toLowerCase();
  const title = clean(product?.name, 200) || clean(meta("og:title") ?? "", 200) || clean(head.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "", 200);
  const image_url = abs(imageOf(product?.image) ?? meta("og:image:secure_url", "og:image") ?? "");
  let price = product ? offerPrice(product.offers) : null;
  if (!price) {
    const cents = toCents(meta("product:price:amount", "og:price:amount"));
    if (cents) price = { amount_cents: cents, currency: (meta("product:price:currency", "og:price:currency") ?? "").toUpperCase().slice(0, 3) || null };
  }

  const variantNodes = asArray(product?.hasVariant);
  const offerNodes = asArray(product?.offers).filter((o) => o && (o.sku || o.name));
  const source = variantNodes.length ? variantNodes : offerNodes.length > 1 ? offerNodes : [];
  const seen = new Set();
  const variants = [];
  const baseSlug = (() => {
    try {
      return new URL(pageUrl).pathname.split("/").filter(Boolean).pop() ?? "";
    } catch {
      return "";
    }
  })();
  source.forEach((node, i) => {
    const v = variantFrom(node, i, baseSlug);
    const key = v.sku ?? v.label;
    if (seen.has(key) || variants.length >= MAX_VARIANTS) return;
    seen.add(key);
    variants.push(v);
  });
  const skus = [...new Set([clean(product?.sku, 80), ...variants.map((v) => v.sku)].filter(Boolean))];

  const isProduct = !!product || ogType === "product" || ogType === "og:product" || !!price;
  if (!isProduct || !title) return null;
  if (!price && variantNodes.length) price = offerPrice(variantNodes.flatMap((v) => asArray(v.offers)));
  return { title, image_url, price, variants: variants.map(({ sku: _sku, ...v }) => v), skus };
}

// Same page, same product: strip tracking and fragments, keep Shopify's ?variant=.
export function canonicalUrl(raw) {
  const u = new URL(raw);
  u.hash = "";
  for (const key of [...u.searchParams.keys()]) {
    if (key !== "variant") u.searchParams.delete(key);
  }
  u.hostname = u.hostname.toLowerCase();
  return u.toString().replace(/\/$/, "");
}

const invalid = (field, message) => new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field, message }] });

// update_product / connect_shopify variants: [{ id?, label, options? { size?, color? } }]
export function checkVariants(list) {
  if (!Array.isArray(list) || list.length > MAX_VARIANTS) throw invalid("variants", `variants must be a list of at most ${MAX_VARIANTS}`);
  return list.map((v, i) => {
    if (!v || typeof v !== "object") throw invalid("variants", "each variant must be an object");
    const label = clean(v.label, 80);
    if (!label) throw invalid("variants", "each variant needs a label");
    const options = {};
    for (const key of ["size", "color"]) {
      const value = clean(v.options?.[key], 40);
      if (value) options[key] = value;
    }
    return { id: clean(v.id, 80) || `v${i + 1}`, label, options };
  });
}

// With `image` ({ appId, current }), a new image_url must be a file uploaded to this app
// (Shopify-imported images come in through add_products, not here).
export function productPatch(data, image = null) {
  const patch = {};
  if (data.title !== undefined) {
    const title = clean(data.title, 200);
    if (title.length < 2) throw invalid("title", "title must be 2 to 200 characters");
    patch.title = title;
  }
  if (data.image_url !== undefined) {
    if (data.image_url !== null && !(image ? isOwnImage(data.image_url, image) : isHttpsUrl(data.image_url))) throw invalid("image_url", "image_url must be an uploaded image");
    patch.image_url = data.image_url;
  }
  if (data.variants !== undefined) patch.variants = checkVariants(data.variants);
  if (data.status !== undefined) {
    if (!["active", "archived"].includes(data.status)) throw invalid("status", "status must be active or archived");
    patch.status = data.status;
  }
  return patch;
}

export function productOut(p) {
  return {
    id: p.id,
    brand_id: p.brand_id,
    title: p.title,
    url: p.url ?? null,
    image_url: p.image_url ?? null,
    price: p.price ?? null,
    variants: p.variants ?? [],
    source: p.source,
    status: p.status,
    shopify_product_id: p.external_ids?.shopify_product_id ?? null,
  };
}

// The Shopify store address a brand types: "acme", "acme.myshopify.com" or a URL.
export function normalizeShopDomain(value) {
  if (typeof value !== "string") return null;
  let s = value.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (/^[a-z0-9][a-z0-9-]{0,60}$/.test(s)) s = `${s}.myshopify.com`;
  return /^[a-z0-9][a-z0-9-]{0,60}\.myshopify\.com$/.test(s) ? s : null;
}
