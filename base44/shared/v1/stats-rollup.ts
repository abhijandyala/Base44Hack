// rw_stats_rollup (Phase 7 card 5): Railway's 5-minute roll-up of widget events.
// Each row is an answer's absolute total for one UTC day, so a repeat is harmless.
// Writes AnswerStatDaily (one row per answer per day) and recomputes Answer.totals
// as the sum of that answer's days.
import { getById, isRecordId } from "../access.ts";

export const MAX_ROWS = 500;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const COUNTS = ["impressions", "plays", "watch_ms", "add_to_cart"];

// Returns an error message or null.
export function checkRollup(body) {
  const rows = body?.rows;
  if (!Array.isArray(rows)) return "rows must be a list";
  if (rows.length > MAX_ROWS) return `at most ${MAX_ROWS} rows`;
  for (const r of rows) {
    if (!r || typeof r !== "object") return "each row must be an object";
    if (!isRecordId(r.answer_id)) return "answer_id is not valid";
    if (typeof r.date !== "string" || !DATE.test(r.date) || Number.isNaN(Date.parse(`${r.date}T00:00:00Z`))) return "date is not valid";
    for (const k of COUNTS) if (!Number.isSafeInteger(r[k]) || r[k] < 0) return `${k} must be a whole number of 0 or more`;
  }
  return null;
}

export async function applyRollup(db, rows) {
  const byAnswer = new Map();
  for (const r of rows) byAnswer.set(r.answer_id, [...(byAnswer.get(r.answer_id) ?? []), r]);
  let days = 0;
  let skipped = 0;
  for (const [answerId, list] of byAnswer) {
    const answer = await getById(db.Answer, answerId);
    if (!answer) {
      skipped += list.length;
      continue;
    }
    for (const r of list) {
      const counts = Object.fromEntries(COUNTS.map((k) => [k, r[k]]));
      const [existing] = await db.AnswerStatDaily.filter({ answer_id: answerId, date: r.date }, undefined, 1);
      if (existing) {
        if (COUNTS.some((k) => (existing[k] ?? 0) !== counts[k])) await db.AnswerStatDaily.update(existing.id, counts);
      } else {
        await db.AnswerStatDaily.create({ answer_id: answerId, brand_id: answer.brand_id, date: r.date, ...counts });
      }
      days++;
    }
    const all = await db.AnswerStatDaily.filter({ answer_id: answerId }, "-date", 2000);
    const totals = {
      plays: all.reduce((t, s) => t + (s.plays ?? 0), 0),
      watch_ms: all.reduce((t, s) => t + (s.watch_ms ?? 0), 0),
      add_to_cart: all.reduce((t, s) => t + (s.add_to_cart ?? 0), 0),
    };
    const before = answer.totals ?? {};
    if (totals.plays !== before.plays || totals.watch_ms !== before.watch_ms || totals.add_to_cart !== before.add_to_cart) {
      await db.Answer.update(answerId, { totals });
    }
  }
  return { days, skipped };
}
