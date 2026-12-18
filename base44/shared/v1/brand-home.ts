// The brand Postings tab and Home: per-posting video counts, the home counts,
// the one next action and the 7-day plays. Pure helpers; tests pass plain rows.
// Real numbers only: anything with no data is null, never a made-up figure.

import { visibleSubmissions } from "./posting-submissions.ts";

export const CHECKING = new Set(["processing", "checking", "changes_requested"]);
export const POSTINGS_PAGE = 50;
export const MAX_POSTINGS = 1000;
export const HOME_REVIEW = 5;
const DAY = 86_400_000;

// Video counts per posting id, by the same rules as the posting's stage tabs: only the
// newest video of each retry chain, never uploads that didn't arrive.
export function videoCounts(submissions) {
  const by = new Map();
  for (const s of visibleSubmissions(submissions)) {
    const c = by.get(s.posting_id) ?? { checking: 0, ready: 0, approved: 0, declined: 0, not_picked: 0 };
    if (CHECKING.has(s.status)) c.checking += 1;
    else if (s.status in c) c[s.status] += 1;
    by.set(s.posting_id, c);
  }
  return by;
}
export const emptyCounts = () => ({ checking: 0, ready: 0, approved: 0, declined: 0, not_picked: 0 });

// Newest activity first: published (or created) date.
export const postingOrder = (a, b) => String(b.published_at ?? b.created_date ?? "").localeCompare(String(a.published_at ?? a.created_date ?? ""));

export function homeCounts({ products, questions, postings, submissions, answers }) {
  const by = (rows, status) => rows.filter((r) => r.status === status).length;
  return {
    products: products.filter((p) => p.status !== "archived").length,
    questions_suggested: by(questions, "suggested"),
    questions_verified: by(questions, "verified"),
    postings_open: postings.filter((p) => p.status === "open" || p.status === "full").length,
    postings_draft: by(postings, "draft"),
    postings_picking: by(postings, "picking"),
    videos_checking: submissions.filter((s) => CHECKING.has(s.status)).length,
    videos_ready: by(submissions, "ready"),
    videos_approved: by(submissions, "approved"),
    answers_live: by(answers, "published"),
  };
}

// The single most useful thing to do next, or null when there's nothing to do.
export function nextAction({ brand, counts, postings, questions, readyBy }) {
  if (brand.status === "onboarding") return { kind: "finish_setup", href: "/join?side=brand" };
  if (counts.products === 0) return { kind: "add_product", href: "/brand/products" };
  const review = postings.filter((p) => (readyBy.get(p.id)?.ready ?? 0) > 0).sort((a, b) => (readyBy.get(b.id).ready - readyBy.get(a.id).ready));
  if (review.length) return { kind: "review_videos", count: counts.videos_ready, posting_id: review[0].id, href: `/brand/postings/${review[0].id}` };
  const draft = postings.filter((p) => p.status === "draft").sort(postingOrder)[0];
  if (draft) return { kind: "finish_draft", posting_id: draft.id, href: `/brand/postings/${draft.id}` };
  const unposted = questions.find((q) => q.status === "verified" && q.product_id);
  if (unposted) return { kind: "post_question", question_id: unposted.id, text: unposted.text, href: "/brand/questions" };
  if (counts.questions_suggested > 0) return { kind: "verify_questions", count: counts.questions_suggested, href: "/brand/questions" };
  if (questions.length === 0) return { kind: "add_question", href: "/brand/questions" };
  return null;
}

// Plays, watch time and add-to-cart clicks for the last 7 days ending today (UTC),
// zeros filled, from the widget roll-up (AnswerStatDaily). null when the brand has
// never had an answer go live, so the screen shows an empty state, not a flat line.
export function plays7d(stats, answers, now = Date.now()) {
  if (!answers.some((a) => a.status === "published" || a.status === "withdrawn")) return null;
  const days = Array.from({ length: 7 }, (_, i) => new Date(now - (6 - i) * DAY).toISOString().slice(0, 10));
  const by = new Map(days.map((d) => [d, { date: d, plays: 0, watch_ms: 0, add_to_cart: 0 }]));
  for (const s of stats) {
    const day = by.get(s.date);
    if (!day) continue;
    day.plays += s.plays ?? 0;
    day.watch_ms += s.watch_ms ?? 0;
    day.add_to_cart += s.add_to_cart ?? 0;
  }
  return days.map((d) => by.get(d));
}
