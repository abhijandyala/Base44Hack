// Creator profile rules (Phase 4): the fixed attribute list, per-attribute privacy,
// and what the profile still needs. Pure helpers; tests pass plain values.
import { ApiError } from "../response.ts";

export const AGE_RANGES = ["18-24", "25-34", "35-44", "45-54", "55+"];
export const VISIBILITY = ["public", "brands_applied", "hidden"];
export const TOP_SIZES = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "3XL"];
export const BODY_SHAPES = ["slim", "athletic", "average", "curvy", "broad", "plus"];
export const SKIN_TONES = ["fair", "light", "medium", "tan", "brown", "deep"];
export const HAIR_TYPES = ["straight", "wavy", "curly", "coily"];

const text = (max) => (v) => {
  const s = String(v ?? "").replace(/\s+/g, " ").trim();
  return s.length >= 1 && s.length <= max ? s : null;
};
const oneOf = (list) => (v) => (list.includes(String(v)) ? String(v) : null);

// The fixed key list (CreatorProfile.attributes). Body measurements default to
// "Brands I apply to"; use_case defaults to public.
export const ATTRIBUTES = {
  height_cm: { body: true, check: (v) => { const n = Number(v); return Number.isInteger(n) && n >= 120 && n <= 230 ? String(n) : null; } },
  top_size: { body: true, check: oneOf(TOP_SIZES) },
  bottom_size: { body: true, check: (v) => { const s = text(12)(v); return s && /^[A-Za-z0-9 /x.-]+$/.test(s) ? s : null; } },
  shoe_size_us: { body: true, check: (v) => { const n = Number(v); return n >= 4 && n <= 16 && Number.isInteger(n * 2) ? String(n) : null; } },
  body_shape: { body: true, check: oneOf(BODY_SHAPES) },
  skin_tone: { body: true, check: oneOf(SKIN_TONES) },
  hair_type: { body: true, check: oneOf(HAIR_TYPES) },
  use_case: { body: false, check: text(60) },
};
export const ATTRIBUTE_KEYS = Object.keys(ATTRIBUTES);
export const defaultVisibility = (key) => (ATTRIBUTES[key]?.body ? "brands_applied" : "public");

const bad = (field, message) => new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field, message }] });

// Whole-list replace: one entry per key, unknown keys refused, empty values drop the key.
export function normalizeAttributes(list) {
  if (!Array.isArray(list)) throw bad("attributes", "attributes must be a list");
  if (list.length > ATTRIBUTE_KEYS.length) throw bad("attributes", `at most ${ATTRIBUTE_KEYS.length} attributes`);
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const key = item?.key;
    if (!ATTRIBUTES[key]) throw bad("attributes", `key must be one of ${ATTRIBUTE_KEYS.join(", ")}`);
    if (seen.has(key)) throw bad("attributes", `${key} is listed twice`);
    seen.add(key);
    if (item.value === undefined || item.value === null || item.value === "") continue;
    const value = ATTRIBUTES[key].check(item.value);
    if (value === null) throw bad("attributes", `${key} has a value we can't use`);
    const visibility = item.visibility ?? defaultVisibility(key);
    if (!VISIBILITY.includes(visibility)) throw bad("attributes", `visibility must be one of ${VISIBILITY.join(", ")}`);
    out.push({ key, value, visibility });
  }
  return out;
}

// Coarse region only: no street numbers, no zip codes.
export function normalizeRegion(v) {
  const s = String(v ?? "").replace(/\s+/g, " ").trim();
  if (s === "") return "";
  if (s.length < 2 || s.length > 60) throw bad("region", "region must be 2 to 60 characters");
  if (/\d{3,}/.test(s)) throw bad("region", "region should be an area like Austin area, not an address or zip code");
  return s;
}

export const FIRST_NAME = /^[\p{L}][\p{L}'-]{0,39}$/u;

// What the profile still needs, in pill order.
export function missingParts(profile, ownedCount) {
  const missing = [];
  if (!profile?.photo_url) missing.push("photo");
  if (profile?.intro?.status !== "ready") missing.push("intro");
  if (!ownedCount) missing.push("owned_item");
  return missing;
}

// Active once the basics are in (first name and photo). The intro video and an owned
// item are shown as missing (the corner pill) rather than locking the app.
export const statusFor = (profile) => (profile.first_name && profile.photo_url ? "active" : "onboarding");

export function profileOut(p) {
  return {
    id: p.id,
    status: p.status,
    first_name: p.first_name ?? null,
    photo_url: p.photo_url ?? null,
    region: p.region ?? null,
    age_range: p.age_range ?? null,
    attributes: p.attributes ?? [],
    intro: { status: p.intro?.status ?? "none" },
  };
}

// Owned items.
export const MAX_OWNED = 50;
export const OWNED_SINCE = /^(19|20)\d{2}-(0[1-9]|1[0-2])$/;
export const ownedOut = (o) => ({
  id: o.id,
  product_id: o.product_id || null,
  brand_id: o.brand_id || null,
  item_label: o.item_label,
  variant_label: o.variant_label ?? null,
  owned_since: o.owned_since ?? null,
  visibility: o.visibility ?? "brands_applied",
  proof: { status: o.proof?.status ?? "none" },
});
export const sameItem = (a, b) =>
  (a.product_id && a.product_id === b.product_id && (a.variant_label ?? "") === (b.variant_label ?? "")) ||
  (!a.product_id && !b.product_id && String(a.item_label).toLowerCase() === String(b.item_label).toLowerCase());
