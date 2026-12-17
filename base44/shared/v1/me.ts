import { activeItems, introOut, missingParts } from "./creator-profile.ts";
import { isAppFile } from "./ownership-proof.ts";
import { emailPrefsOf } from "./email-prefs.ts";
// "Who am I" for the v1 app: the caller's brands and creator profile.
// Pure helpers take a service-role entities object, so tests can pass fakes.

const BRAND_FIELDS = (brand, member) => ({
  brand_id: brand.id,
  name: brand.name,
  logo_url: brand.logo_url ?? null,
  status: brand.status,
  role: member.role,
});

// The caller's brands as get_me lists them (active memberships, suspended brands left out).
export async function myBrands(db, user_id) {
  const members = await db.BrandMember.filter({ user_id, status: "active" });
  const brands = [];
  for (const member of members.slice(0, 20)) {
    const [brand] = await db.Brand.filter({ id: member.brand_id });
    if (brand && brand.status !== "suspended") brands.push(BRAND_FIELDS(brand, member));
  }
  return brands;
}

export async function loadMe(db, caller) {
  const brands = await myBrands(db, caller.user_id);
  const [profile] = await db.CreatorProfile.filter({ user_id: caller.user_id });
  const owned = profile ? activeItems(await db.Ownership.filter({ creator_id: profile.id }, "-created_date", 60)) : [];
  const creator = profile
    ? { id: profile.id, status: profile.status, first_name: profile.first_name ?? null, photo_url: profile.photo_url ?? null, intro: introOut(profile.intro), missing: missingParts(profile, owned.length) }
    : null;
  // Missing and null read_at both mean unread, so count in code rather than filter on null.
  const notes = await db.Notification.filter({ user_id: caller.user_id }, "-created_date", 200);
  const unreadNotifications = notes.filter((n) => !n.read_at).length;
  const user = caller.user ?? {};
  return {
    user: {
      id: caller.user_id,
      email: caller.email,
      full_name: user.full_name ?? null,
      role: caller.is_admin ? "admin" : "user",
      active_mode: user.active_mode ?? (brands.length > 0 && !creator ? "brand" : creator ? "creator" : null),
      // digests (discovery_ready, posting_match) default to on; transactional emails always send.
      email_prefs: emailPrefsOf(user),
    },
    brands,
    creator,
    unread: { notifications: unreadNotifications, messages: 0 },
  };
}

const SLUG_MAX = 40;
export function slugify(name) {
  const base = String(name)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX)
    .replace(/-+$/g, "");
  return base || "brand";
}

// A slug no other brand has: name, then name-2, name-3… (Base44 has no unique
// constraint, so this is checked before insert; a race is very unlikely at signup rates).
export async function uniqueSlug(db, name) {
  const base = slugify(name);
  for (let n = 1; n <= 50; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if ((await db.Brand.filter({ slug })).length === 0) return slug;
  }
  return `${base}-${crypto.randomUUID().slice(0, 8)}`;
}

export function randomKey(length = 24) {
  const alphabet = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
}

// http(s) URL, normalized; null when it isn't one.
export function normalizeWebsite(value) {
  if (typeof value !== "string") return null;
  let text = value.trim();
  if (text === "" || text.length > 300) return null;
  if (!/^https?:\/\//i.test(text)) text = `https://${text}`;
  try {
    const url = new URL(text);
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname.includes(".")) return null;
    return url.toString().replace(/\/$/, "");
  } catch {
    return null;
  }
}

// An image a user sets (creator photo, brand logo, product image) that public pages
// show: a file uploaded to this app (Base44's UploadFile), or the value already saved
// (a Shopify-imported image or a research-suggested logo stays as it was). Any other
// host is refused, so shoppers' browsers never load a host a user picked.
export function isOwnImage(value, { appId, current } = {}) {
  if (!isHttpsUrl(value)) return false;
  if (typeof current === "string" && value === current) return true;
  return typeof appId === "string" && isAppFile(value, appId);
}

// Photos must be https links (Base44's UploadFile returns one).
export function isHttpsUrl(value) {
  if (typeof value !== "string" || value.length > 1000) return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}
