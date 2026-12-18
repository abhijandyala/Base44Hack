// The picking-window timers for one posting (Phase 6 card 4), kept by Railway:
//   posting_deadline:<id>  at deadline_at while open, full or paused → starts picking
//   picking_reminder:<id>  2 days, then 1 day, before picking_closes_at while picking
//   picking_close:<id>     at picking_closes_at while picking → not-picked leftovers, done
// syncPostingTimers(railway, posting) sets the ones the posting's state needs and cancels
// the rest; call it after every status or deadline change. Handlers re-check the posting,
// so a timer that fires late or twice changes nothing.
export const POSTING_TIMERS = ["posting_deadline", "picking_reminder", "picking_close"];
export const REMINDER_DAYS = [2, 1];
const DAY = 86_400_000;
const key = (kind, id) => `/v1/timers/${encodeURIComponent(`${kind}:${id}`)}`;

/** When the next picking reminder is due, or null when none is left. */
export function nextReminderAt(closesAt, now = Date.now()) {
  const closes = Date.parse(closesAt ?? "");
  if (!Number.isFinite(closes)) return null;
  for (const d of REMINDER_DAYS) {
    const at = closes - d * DAY;
    if (at > now + 60_000) return new Date(at).toISOString();
  }
  return null;
}

/** Which timers this posting wants: { kind: fire_at }. */
export function wantedTimers(p, now = Date.now()) {
  if (["open", "full", "paused"].includes(p.status) && p.deadline_at) return { posting_deadline: p.deadline_at };
  if (p.status === "picking" && p.picking_closes_at) {
    const out = { picking_close: p.picking_closes_at };
    const remind = nextReminderAt(p.picking_closes_at, now);
    if (remind) out.picking_reminder = remind;
    return out;
  }
  return {};
}

/**
 * Sets the wanted timers (throws if Railway refuses, so callers can answer
 * temporary_failure) and cancels the others (best effort: a stray one re-checks and stops).
 * `firing` is the kind being handled right now: it isn't cancelled from inside its own run.
 */
export async function syncPostingTimers(railway, p, now = Date.now(), { firing } = {}) {
  if (!railway || !p?.id) return {};
  const want = wantedTimers(p, now);
  for (const kind of POSTING_TIMERS) {
    if (kind === firing && !want[kind]) continue; // Railway finishes the one that's firing.
    if (want[kind]) {
      await railway(key(kind, p.id), { kind, ref_id: p.id, fire_at: want[kind] }, { method: "PUT" });
    } else {
      await railway(key(kind, p.id), null, { method: "DELETE" }).catch((e) => console.warn("timer cancel failed", kind, p.id, e?.message));
    }
  }
  return want;
}
