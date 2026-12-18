// What a viewer may see of a creator profile (Phase 4 card 5). Pure helpers; the
// function get_creator_profile loads rows and passes them in.
//
// Viewer levels:
//  - self: the creator. Everything, with each item's visibility shown.
//  - brand: a member of a brand this creator submitted a video to. Public plus
//    "Brands I apply to" details and items.
//  - public: anyone else, signed in or not. Public details and items only.
// Hidden details and items are never shown to anyone but the creator. Proof marks
// for others are "verified" or "self-declared": a rejected or pending proof isn't shared.

import { introOut, ownedOut, TOP_SIZES } from "./creator-profile.ts";

export const ANSWER_LIMIT = 24;
export const LIVE_ANSWER = new Set(["ready", "published"]);
// A creator counts as having applied to a brand once a video reached it.
export const NOT_YET_SENT = new Set(["uploading", "upload_expired"]);

const canSee = (visibility, level) =>
  level === "self" || visibility === "public" || (level === "brand" && visibility === "brands_applied");

export const visibleAttributes = (attrs, level) =>
  (Array.isArray(attrs) ? attrs : [])
    .filter((a) => canSee(a.visibility ?? "brands_applied", level))
    .map((a) => (level === "self" ? { key: a.key, value: a.value, visibility: a.visibility } : { key: a.key, value: a.value }));

export const visibleItems = (items, level) => items.filter((o) => canSee(o.visibility ?? "brands_applied", level));

export function appliedToBrand(submissions, brandIds) {
  return submissions.some((s) => brandIds.has(s.brand_id) && !NOT_YET_SENT.has(s.status));
}

// Months between "YYYY-MM" and now.
export function monthsOwned(ownedSince, now = new Date()) {
  const m = /^(\d{4})-(\d{2})/.exec(ownedSince ?? "");
  if (!m) return null;
  return Math.max(0, (now.getUTCFullYear() - Number(m[1])) * 12 + (now.getUTCMonth() + 1 - Number(m[2])));
}

function compare(attribute, have, op, want) {
  if (have === null || have === undefined || have === "") return "unknown";
  let a;
  let b;
  if (attribute === "top_size") {
    a = TOP_SIZES.indexOf(String(have).toUpperCase());
    b = TOP_SIZES.indexOf(String(want).toUpperCase());
    if (a < 0 || b < 0) return op === "=" ? (String(have).toLowerCase() === String(want).toLowerCase() ? "meets" : "does_not_meet") : "unknown";
  } else if (["height_cm", "shoe_size_us", "months_owned"].includes(attribute)) {
    a = Number(have);
    b = Number(want);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return "unknown";
  } else {
    return String(have).trim().toLowerCase() === String(want).trim().toLowerCase() ? "meets" : "does_not_meet";
  }
  const ok = op === ">=" ? a >= b : op === "<=" ? a <= b : a === b;
  return ok ? "meets" : "does_not_meet";
}

// One who-can-answer rule against the profile and the owned item. A detail the
// viewer can't see counts as unknown, so the result never leaks a hidden value.
export function ruleResult(rule, { attributes, item, level, now }) {
  let have = null;
  if (rule.attribute === "size_owned") have = item?.variant_label ?? null;
  else if (rule.attribute === "months_owned") have = item ? monthsOwned(item.owned_since, now) : null;
  else have = visibleAttributes(attributes, level).find((a) => a.key === rule.attribute)?.value ?? null;
  return { attribute: rule.attribute, op: rule.op, want: rule.value, value: have, result: compare(rule.attribute, have, rule.op, rule.value) };
}

// The posting's product among the creator's items: same product, else same label.
export function itemForProduct(items, product) {
  if (!product) return null;
  return items.find((o) => o.product_id === product.id) ?? items.find((o) => !o.product_id && String(o.item_label).trim().toLowerCase() === String(product.title ?? "").trim().toLowerCase()) ?? null;
}

const proofMark = (o, level) => (level === "self" ? o.proof?.status ?? "none" : o.proof?.status === "verified" ? "verified" : "self_declared");

export function itemOut(o, { level, product, brand, pinned }) {
  const base = ownedOut(o);
  const out = {
    id: base.id,
    item_label: base.item_label,
    variant_label: base.variant_label,
    owned_since: base.owned_since,
    proof: proofMark(o, level),
    product: product ? { id: product.id, title: product.title, image_url: product.image_url ?? null, brand: brand ? { name: brand.name, logo_url: brand.logo_url ?? null } : null } : null,
    pinned: !!pinned,
  };
  if (level === "self") {
    out.visibility = base.visibility;
    if (base.proof.reason) out.proof_reason = base.proof.reason;
  }
  return out;
}

export function fitOut({ posting, product, brand, items, attributes, level, now = new Date() }) {
  const item = itemForProduct(items, product);
  return {
    posting_id: posting.id,
    question: posting.question_text ?? null,
    product: product ? { id: product.id, title: product.title, image_url: product.image_url ?? null, brand: brand ? { name: brand.name, logo_url: brand.logo_url ?? null } : null } : null,
    owns: !!item,
    item: item ? { variant_label: item.variant_label ?? null, owned_since: item.owned_since ?? null, months_owned: monthsOwned(item.owned_since, now) } : null,
    proof: item ? proofMark(item, level) : null,
    rules: (posting.match ?? []).map((r) => ruleResult(r, { attributes, item, level, now })),
  };
}

const muxPlayback = (id) => ({ kind: "hls", url: `https://stream.mux.com/${id}.m3u8`, poster: `https://image.mux.com/${id}/thumbnail.jpg?time=1` });

export function answerOut(a, { posting, product, brand }) {
  const pub = a.public ?? {};
  const video = pub.playback_id ? muxPlayback(pub.playback_id) : null;
  return {
    id: a.id,
    question: posting?.question_text ?? null,
    product: product ? { title: product.title, image_url: product.image_url ?? null } : null,
    brand: brand ? { name: brand.name, logo_url: brand.logo_url ?? null } : null,
    video,
    poster: video?.poster ?? pub.thumbnail_url ?? pub.poster_url ?? product?.image_url ?? a.creator_card?.photo_url ?? null,
    duration_s: pub.duration_s ?? null,
    disclosure: a.disclosure ?? null,
  };
}

// Measured signals only. Anything without data is null and shows as "New".
export function statsOut(profile, { answers, items }) {
  const s = profile.stats ?? {};
  return {
    approved_answers: answers.length,
    on_time_rate: typeof s.on_time_rate === "number" && answers.length >= 3 ? s.on_time_rate : null,
    rating: null,
    verified_items: items.filter((o) => o.proof?.status === "verified").length,
    owned_items: items.length,
    joined_at: profile.created_date ?? null,
  };
}

export function profileView(p, level) {
  const intro = introOut(p.intro);
  return {
    id: p.id,
    first_name: p.first_name ?? null,
    photo_url: p.photo_url ?? null,
    region: p.region ?? null,
    age_range: level === "public" ? null : p.age_range ?? null,
    attributes: visibleAttributes(p.attributes, level),
    intro: level === "self" ? intro : { status: intro.status, playback: intro.playback, duration_s: intro.duration_s },
    ...(level === "self" ? { status: p.status } : {}),
  };
}
