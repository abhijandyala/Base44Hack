// Brand questions: field checks, output shape and ordering. Pure helpers; tests pass
// plain values. The functions are list_brand_questions, add_question, update_question.

import { ApiError } from "../response.ts";

export const QUESTION_MIN = 5;
export const QUESTION_MAX = 200;
export const MAX_PER_BRAND = 2000;
export const PAGE = 200;
export const STATUSES = ["suggested", "verified", "rejected", "posted", "answered"];
// Questions a posting already uses can't be edited or rejected here.
export const LOCKED = new Set(["posted", "answered"]);

const invalid = (field, message) => new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field, message }] });

// Trims, collapses spaces and checks the length. Doesn't force a question mark:
// "Does it fit a 16-inch laptop" is still a question.
export function cleanQuestionText(value) {
  const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  if (text.length < QUESTION_MIN || text.length > QUESTION_MAX) {
    throw invalid("text", `text must be ${QUESTION_MIN} to ${QUESTION_MAX} characters`);
  }
  return text;
}

// For spotting the same question typed twice: case, punctuation and spacing ignored.
export const sameQuestionKey = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Score first (discovery, Phase 9), then how often it was asked, then newest.
export function questionOrder(a, b) {
  return (b.score ?? -1) - (a.score ?? -1) || (b.times_asked ?? 0) - (a.times_asked ?? 0) || String(b.created_date ?? "").localeCompare(String(a.created_date ?? ""));
}

// Never includes askers (shopper emails): those stay server-side.
export function questionOut(q, product) {
  return {
    id: q.id,
    brand_id: q.brand_id,
    product_id: q.product_id || null,
    variant_id: q.variant_id || null,
    text: q.text,
    status: q.status,
    origin: q.origin,
    times_asked: q.times_asked ?? 0,
    last_asked_at: q.last_asked_at ?? null,
    examples: (q.examples ?? []).slice(0, 5).map((e) => ({ kind: e.kind ?? null, quote: e.quote ?? "", url: e.url ?? null })),
    score: typeof q.score === "number" ? q.score : null,
    created_date: q.created_date ?? null,
    product: product ? { id: product.id, title: product.title, image_url: product.image_url ?? null } : null,
  };
}

// What each action does, from each status. Returns the new status or throws.
export function nextStatus(action, status) {
  if (LOCKED.has(status)) {
    throw new ApiError("invalid_state", "A posting already uses this question.", { reason: "question_in_use" });
  }
  if (action === "verify") return "verified";
  if (action === "reject") return "rejected";
  if (action === "edit") {
    if (status === "rejected") throw new ApiError("invalid_state", "Restore this question before editing it.", { reason: "question_rejected" });
    // Editing a suggestion is the brand saying yes to it.
    return "verified";
  }
  throw invalid("action", "action must be verify, reject or edit");
}
