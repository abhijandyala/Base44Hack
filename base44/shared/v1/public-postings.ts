// Public job listings: what signed-out visitors and creators see of an open posting.
// Never money the brand pays (fee), funding, match rules' internals beyond the plain
// rules, or anything about other creators. Pure helpers; tests pass plain rows.

export const PUBLIC_PAGE = 24;
export const PUBLIC_MAX_PAGE = 50;
export const PUBLIC_SCAN = 1000;
export const PUBLIC_STATUSES = new Set(["open"]);

export const spotsLeft = (p) => Math.max(0, (p.submission_cap ?? (p.answers_wanted ?? 1) * 5) - (p.spots_taken ?? 0));

// A posting is listed when it's open, still taking videos, before its deadline,
// and its brand is active.
export function isListed(p, brand, now = Date.now()) {
  return PUBLIC_STATUSES.has(p.status) && spotsLeft(p) > 0 && Date.parse(p.deadline_at) > now && brand?.status === "active";
}

const fold = (s) => String(s ?? "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");
export function matchesSearch(item, q) {
  const words = fold(q).split(/\s+/).filter(Boolean).slice(0, 8);
  if (!words.length) return true;
  const hay = fold([item.question_text, item.product?.title, item.brand?.name].join(" "));
  return words.every((w) => hay.includes(w));
}

// id lets a creator Block the brand from the job page (Phase 10).
const brandCard = (b) => ({ id: b.id ?? null, name: b.name, logo_url: b.logo_url ?? null, slug: b.slug ?? null, category: b.category ?? null });
// id lets "I own this" on a job page add that product to My stuff in one step.
const productCard = (p) => (p ? { id: p.id, title: p.title, image_url: p.image_url ?? null } : null);

export function publicListItem(p, { brand, product }) {
  return {
    id: p.id,
    question_text: p.question_text,
    product: productCard(product),
    brand: brandCard(brand),
    price_cents: p.price_cents,
    spots_left: spotsLeft(p),
    answers_wanted: p.answers_wanted ?? 1,
    deadline_at: p.deadline_at,
    published_at: p.published_at ?? null,
    requires_proof: !!p.requires_proof,
    is_demo: !!p.is_demo,
  };
}

export function publicPostingOut(p, { brand, product }) {
  return {
    ...publicListItem(p, { brand, product }),
    brief: {
      requirements: p.brief?.requirements ?? [],
      shot_list: p.brief?.shot_list ?? [],
      avoid: p.brief?.avoid ?? [],
    },
    match: (p.match ?? []).map((m) => ({ attribute: m.attribute, op: m.op, value: m.value })),
  };
}

// Newest first.
export const publicOrder = (a, b) => String(b.published_at ?? b.created_date ?? "").localeCompare(String(a.published_at ?? a.created_date ?? ""));
