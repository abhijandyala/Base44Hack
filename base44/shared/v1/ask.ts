// Ask owners (Phase 7 card 3): a shopper's question from the widget, and the email
// they asked for once an owner's answer is published.
//
// A question becomes (or bumps) a BrandQuestion for the brand's product: the same
// question typed again (case, punctuation and spacing ignored) only raises
// times_asked. An email is stored only with the shopper's consent, at most 50 per
// question, and is dropped once it has been sent.

import { cleanQuestionText, sameQuestionKey } from "./questions.ts";

export const MAX_ASKERS = 50;
export const MAX_EXAMPLES = 5;
const EMAIL = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[a-z]{2,24}$/i;
const LINK = /(https?:\/\/|www\.|<[a-z/])/i;

// Returns { text, email } or { error: { field, message } }.
export function readAsk({ question_text, email, consent }) {
  let text;
  try {
    text = cleanQuestionText(question_text);
  } catch {
    return { error: { field: "question_text", message: "Ask in 5 to 200 characters." } };
  }
  if (LINK.test(text)) return { error: { field: "question_text", message: "Ask without links." } };
  let address = null;
  if (email != null && email !== "") {
    const e = String(email).trim().toLowerCase();
    if (!EMAIL.test(e) || e.length > 254) return { error: { field: "email", message: "Enter a valid email." } };
    if (consent !== true) return { error: { field: "consent", message: "Tick the box to get an email when it's answered." } };
    address = e;
  }
  return { text, email: address };
}

// A shopper's own wording, kept as an example (BrandQuestion.examples item).
const example = (text, at) => ({ kind: "widget", quote: text, seen_at: at });

// Adds or bumps the question. Returns { question_id, created }.
export async function recordAsk(db, { brand, product, text, email, now = new Date() }) {
  const at = now.toISOString();
  const key = sameQuestionKey(text);
  const rows = await db.BrandQuestion.filter({ brand_id: brand.id, ...(product ? { product_id: product.id } : {}) }, "-created_date", 500);
  const same = rows.find((q) => (product ? true : !q.product_id) && sameQuestionKey(q.text ?? "") === key);
  const askers = (list) => {
    const kept = (list ?? []).filter((a) => a && (a.email || a.emailed_at));
    if (!email || kept.some((a) => a.email === email) || kept.filter((a) => a.email).length >= MAX_ASKERS) return kept;
    return [...kept, { email, asked_at: at }];
  };
  if (same) {
    const examples = same.examples ?? [];
    await db.BrandQuestion.update(same.id, {
      times_asked: (same.times_asked ?? 0) + 1,
      last_asked_at: at,
      askers: askers(same.askers),
      ...(examples.length < MAX_EXAMPLES && !examples.some((x) => x?.quote === text) ? { examples: [...examples, example(text, at)] } : {}),
    });
    return { question_id: same.id, created: false };
  }
  const row = await db.BrandQuestion.create({
    brand_id: brand.id,
    product_id: product?.id ?? "",
    text,
    status: "suggested",
    origin: "widget",
    times_asked: 1,
    last_asked_at: at,
    examples: [example(text, at)],
    askers: askers([]),
    is_demo: false,
  });
  return { question_id: row.id, created: true };
}

// After an answer is published: one email to each shopper who asked for it, then
// their address is dropped (kept: when they asked and when it was sent).
// `send(email)` resolves to an email status. Never throws.
export async function emailAskers(db, { question_id, send, now = new Date() }) {
  if (!question_id) return { sent: 0 };
  const [q] = await db.BrandQuestion.filter({ id: question_id }, undefined, 1);
  const waiting = (q?.askers ?? []).filter((a) => a?.email && !a.emailed_at);
  if (!waiting.length) return { sent: 0 };
  const at = now.toISOString();
  let sent = 0;
  for (const a of waiting) {
    try {
      await send(a.email);
      sent++;
    } catch (err) {
      console.warn("asker email failed", question_id, err?.message);
    }
  }
  const askers = (q.askers ?? []).map((a) => (a?.email && !a.emailed_at ? { asked_at: a.asked_at ?? null, emailed_at: at } : a));
  await db.BrandQuestion.update(q.id, { askers });
  return { sent };
}
