// The creator's side of the job listings (Phase 4 card 6): which open jobs are for
// things they own, how they match each job's "who can answer" rules, and what their
// home shows. Pure helpers; tests pass plain rows.
import { itemForProduct, ruleResult } from "./creator-view.ts";
import { publicListItem } from "./public-postings.ts";

// Submissions a creator still has going on a job (not finished, not given up).
export const OPEN_SUBMISSION = new Set(["uploading", "processing", "checking", "ready", "changes_requested", "approved"]);
// Money we expect once the brand approves and Phase 8 pays it out. Uploading isn't
// sent yet, so it isn't counted.
export const EXPECTED = new Set(["processing", "checking", "ready", "changes_requested", "approved"]);

// One result for the whole job: does_not_meet if any rule fails, unknown if any
// can't be told, otherwise meets (a job with no rules meets).
export function overallMatch(rules) {
  if (rules.some((r) => r.result === "does_not_meet")) return "does_not_meet";
  if (rules.some((r) => r.result === "unknown")) return "unknown";
  return "meets";
}

// The creator's own items that count: not removed.
export const liveItems = (items) => (items ?? []).filter((o) => !o.removed_at);

// A listed job as this creator sees it. The creator sees all their own details, so
// "unknown" means they haven't filled that detail in.
export function creatorJob({ posting, brand, product }, { items, attributes, submissions, now = new Date() }) {
  const item = product ? itemForProduct(items, product) : null;
  const rules = (posting.match ?? []).map((rule) => ruleResult(rule, { attributes, item, level: "self", now }));
  const mine = (submissions ?? []).find((s) => s.posting_id === posting.id && OPEN_SUBMISSION.has(s.status));
  return {
    ...publicListItem(posting, { brand, product }),
    owns_item: !!item,
    ownership_id: item?.id ?? null,
    proof: item ? (item.proof?.status ?? "none") : null,
    match: overallMatch(rules),
    match_rules: rules.map(({ attribute, op, want, value, result }) => ({ attribute, op, want, value, result })),
    my_submission: mine ? { id: mine.id, status: mine.status } : null,
  };
}

const MATCH_RANK = { meets: 0, unknown: 1, does_not_meet: 2 };
// Things you own first, then how well you match, then newest (the listing order).
export function marketplaceOrder(a, b) {
  if (a.owns_item !== b.owns_item) return a.owns_item ? -1 : 1;
  if (MATCH_RANK[a.match] !== MATCH_RANK[b.match]) return MATCH_RANK[a.match] - MATCH_RANK[b.match];
  return a._i - b._i;
}

export function rankJobs(listed, ctx) {
  return listed
    .map((row, i) => ({ ...creatorJob(row, ctx), _i: i }))
    .sort(marketplaceOrder)
    .map(({ _i, ...job }) => job);
}

// ---------- Home ----------

// Home stages for a submission. Uploading counts as checking (the creator still has
// to finish it); paid stays empty until Phase 8 moves money.
export const STAGE_OF = { uploading: "checking", processing: "checking", checking: "checking", ready: "ready", changes_requested: "changes_requested", approved: "approved" };

export function homeJob(s, { posting, brand, product }) {
  return {
    submission_id: s.id,
    posting_id: s.posting_id,
    status: s.status,
    question_text: posting?.question_text ?? null,
    product: product ? { title: product.title, image_url: product.image_url ?? null } : null,
    brand: brand ? { name: brand.name, logo_url: brand.logo_url ?? null } : null,
    price_cents: s.price_cents ?? posting?.price_cents ?? 0,
    sent_at: s.created_date ?? null,
    updated_at: s.updated_date ?? s.created_date ?? null,
  };
}

// The creator's money band (Phase 8 card 5). Expected: videos still waiting on the brand,
// plus approvals on pilot postings that are paid by hand. Clearing: approved and not paid
// out yet (Railway's clearing + available). Paid: paid out or on its way. `money` is the
// CreatorProfile.earnings copy from Railway; for demo creators the seeded numbers.
export function earningsFor(submissions, postingsById = new Map(), money = null, { demo = false } = {}) {
  const price = (s) => s.price_cents ?? postingsById.get(s.posting_id)?.price_cents ?? 0;
  const expected = (submissions ?? [])
    .filter((s) => EXPECTED.has(s.status))
    .filter((s) => s.status !== "approved" || (!demo && postingsById.get(s.posting_id)?.funding !== "wallet"))
    .reduce((sum, s) => sum + price(s), 0);
  const m = money ?? {};
  return {
    expected,
    clearing: (m.clearing ?? 0) + (m.available ?? 0),
    available: m.available ?? 0,
    paid: (m.paid ?? 0) + (m.in_transit ?? 0),
  };
}

// The one thing to do next, most urgent first.
export function nextAction({ jobs, missing, items, forMyItems, payouts = null }) {
  const fix = jobs.find((j) => j.status === "changes_requested");
  if (fix) return { kind: "fix_video", posting_id: fix.posting_id, brand: fix.brand, product: fix.product, href: `/creator/marketplace/${fix.posting_id}` };
  const upload = jobs.find((j) => j.status === "uploading");
  if (upload) return { kind: "finish_upload", posting_id: upload.posting_id, brand: upload.brand, product: upload.product, href: `/creator/marketplace/${upload.posting_id}` };
  // Money is owed but there's nowhere to send it (Phase 8 card 4).
  if (payouts?.owed_cents > 0 && payouts.status !== "ready" && payouts.status !== "on_hold") return { kind: "set_up_payouts", owed_cents: payouts.owed_cents, status: payouts.status, href: "/creator?payouts=setup" };
  if (missing.includes("owned_item")) return { kind: "add_item", href: "/creator/stuff" };
  const apply = forMyItems.find((j) => !j.my_submission && j.match !== "does_not_meet");
  if (apply && apply.requires_proof && apply.proof !== "verified") return { kind: "prove_item", posting_id: apply.id, product: apply.product, brand: apply.brand, href: "/creator/stuff" };
  if (apply) return { kind: "apply", posting_id: apply.id, product: apply.product, brand: apply.brand, price_cents: apply.price_cents, href: `/creator/marketplace/${apply.id}` };
  if (missing.includes("photo") || missing.includes("intro")) return { kind: "finish_profile", href: "/creator/profile" };
  if (liveItems(items).some((o) => (o.proof?.status ?? "none") === "none")) return { kind: "prove_item", href: "/creator/stuff" };
  return { kind: "find_job", href: "/creator/marketplace" };
}

// Inbox events a creator cares about.
export const CREATOR_EVENTS = new Set([
  "welcome",
  "brand_invite",
  "submission_received",
  "submission_failed_check",
  "submission_ready",
  "changes_requested",
  "submission_approved",
  "submission_declined",
  "submission_not_picked",
  "new_message",
  "ownership_verified",
  "ownership_rejected",
  "payout_setup_needed",
  "payout_sent",
  "payout_failed",
  "posting_match",
]);
