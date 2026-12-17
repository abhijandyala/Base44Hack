// Shared pieces for the v1 brand and team functions (Phase 3 card 1).
// Pure helpers take plain values or a service-role entities object, so tests can pass fakes.

import { ApiError } from "../response.ts";
import { BRAND_CATEGORIES, normalizeHex } from "./site.ts";
import { isHttpsUrl, isOwnImage, slugify } from "./me.ts";

export const INVITE_DAYS = 7;
export const MAX_MEMBERS = 25;
export const INVITE_ROLES = ["admin", "member"];
export const RESERVED_SLUGS = new Set(["admin", "api", "app", "brand", "brands", "creator", "creators", "join", "marketplace", "settings", "sign-in", "widget", "www", "help", "support"]);

const invalid = (field, message) => new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field, message }] });

export function brandOut(brand, role = null) {
  return {
    brand_id: brand.id,
    name: brand.name,
    slug: brand.slug ?? null,
    website_url: brand.website_url ?? null,
    logo_url: brand.logo_url ?? null,
    colors: brand.colors ?? {},
    category: brand.category ?? null,
    description: brand.description ?? "",
    niches: brand.niches ?? [],
    status: brand.status,
    ...(role ? { role } : {}),
  };
}

export function memberOut(m) {
  return {
    id: m.id,
    email: m.email,
    role: m.role,
    status: m.status,
    joined: m.status === "active",
    invited_at: m.status === "invited" ? (m.updated_date ?? m.created_date ?? null) : null,
  };
}

// The install snippet. The widget finds the product from the page address; a Shopify
// product id or SKU can be added as data-shopify-product-id / data-sku.
export function widgetOut(brand, appUrl) {
  return {
    key: brand.widget_key,
    script_url: `${appUrl}/widget.js`,
    snippet: `<script src="${appUrl}/widget.js" data-creatory-key="${brand.widget_key}" async></script>`,
  };
}

// Validates and normalizes update_brand fields. Returns the patch. With `image`
// ({ appId, current }), a new logo_url must be a file uploaded to this app.
export function brandPatch(data, image = null) {
  const patch = {};
  if (data.name !== undefined) {
    const name = String(data.name).replace(/\s+/g, " ").trim();
    if (name.length < 2 || name.length > 80) throw invalid("name", "name must be 2 to 80 characters");
    patch.name = name;
  }
  if (data.logo_url !== undefined) {
    if (data.logo_url !== null && !(image ? isOwnImage(data.logo_url, image) : isHttpsUrl(data.logo_url))) throw invalid("logo_url", "logo_url must be an uploaded image");
    patch.logo_url = data.logo_url;
  }
  if (data.colors !== undefined) {
    if (!data.colors || typeof data.colors !== "object" || Array.isArray(data.colors)) throw invalid("colors", "colors must be { primary, accent }");
    const colors = {};
    for (const key of ["primary", "accent"]) {
      if (data.colors[key] === undefined || data.colors[key] === null || data.colors[key] === "") continue;
      const hex = normalizeHex(data.colors[key]);
      if (!hex) throw invalid("colors", `colors.${key} must be a color like #1269c1`);
      colors[key] = hex;
    }
    patch.colors = colors;
  }
  if (data.category !== undefined) {
    if (!BRAND_CATEGORIES.includes(data.category)) throw invalid("category", `category must be one of ${BRAND_CATEGORIES.join(", ")}`);
    patch.category = data.category;
  }
  if (data.description !== undefined) {
    if (typeof data.description !== "string" || data.description.length > 600) throw invalid("description", "description must be at most 600 characters");
    patch.description = data.description.replace(/[ \t]+/g, " ").trim();
  }
  if (data.niches !== undefined) {
    if (!Array.isArray(data.niches) || data.niches.length > 8) throw invalid("niches", "niches must be a list of at most 8");
    const niches = [...new Set(data.niches.map((n) => (typeof n === "string" ? n.replace(/\s+/g, " ").trim() : "")).filter(Boolean))];
    if (niches.some((n) => n.length > 30)) throw invalid("niches", "each niche must be at most 30 characters");
    patch.niches = niches;
  }
  if (data.slug !== undefined) {
    const slug = String(data.slug).trim().toLowerCase();
    if (slug !== slugify(slug) || slug.length < 2 || RESERVED_SLUGS.has(slug)) {
      throw invalid("slug", "slug must be 2 to 40 lower-case letters, numbers and dashes");
    }
    patch.slug = slug;
  }
  return patch;
}

export const normalizeEmail = (value) => {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  return /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254 ? email : null;
};

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function inviteExpired(member, now = Date.now()) {
  const at = Date.parse(member.updated_date ?? member.created_date ?? "");
  return !Number.isFinite(at) || now - at > INVITE_DAYS * 86400_000;
}

// Keeps the old marketplace's copy of the brand in step with the v1 row, so the
// screens still on MarketRecord show the new name, logo and color. Retired with MarketRecord.
export async function mirrorBrandToMarket(db, brand) {
  const [row] = await db.MarketRecord.filter({ collection: "brands", record_id: brand.id });
  if (!row) return; // created on first use by shared/market/bridge.ts
  let payload = {};
  try {
    payload = JSON.parse(row.payload);
  } catch {
    // rebuild below
  }
  const next = {
    ...payload,
    name: brand.name,
    logo_url: brand.logo_url ?? null,
    logo_color: brand.colors?.primary ?? payload.logo_color ?? "#1269C1",
    description: brand.description ?? payload.description ?? "",
    niches: brand.niches ?? payload.niches ?? [],
  };
  const json = JSON.stringify(next);
  if (json !== row.payload) await db.MarketRecord.update(row.id, { payload: json });
}

// The marketplace profile fields (description, niches) still live on the market record.
export async function marketProfile(db, brand_id) {
  const [row] = await db.MarketRecord.filter({ collection: "brands", record_id: brand_id });
  if (!row) return { description: "", niches: [], domain: null };
  try {
    const p = JSON.parse(row.payload);
    return { description: p.description ?? "", niches: p.niches ?? [], domain: p.domain ?? null };
  } catch {
    return { description: "", niches: [], domain: null };
  }
}
