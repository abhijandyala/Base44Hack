// Timers kept by Railway (Phase 5 card 2). Base44 sets one with PUT /v1/timers/{key}
// and cancels it with DELETE; when it's due Railway calls rw_timer_fired, which
// re-checks the record before acting, so a timer that fires twice changes nothing.
// The key is "<kind>:<ref_id>". Kinds: posting_deadline, picking_reminder and picking_close
// (card 4 of Phase 6, in picking.ts), check_overdue (card 4: re-sends a video whose
// check never came back) and upload_expiry (a video that never
// arrived within 24 hours gives its spot back). proof_code_expiry isn't needed:
// proof codes are checked when used. discovery (Phase 9) is the brand's nightly question
// search; it starts the run and moves itself to the next night (discovery.ts).
import { getById } from "../access.ts";
import { releaseSpot } from "./submissions.ts";
import { checkOverdue } from "./check-results.ts";
import { pickingClose, pickingReminder, postingDeadline } from "./picking.ts";
import { nightlyFired } from "./discovery.ts";

export const timerKey = (kind, ref_id) => `${kind}:${ref_id}`;
const path = (key) => `/v1/timers/${encodeURIComponent(key)}`;

export async function setTimer(railway, kind, ref_id, fire_at) {
  const key = timerKey(kind, ref_id);
  await railway(path(key), { kind, ref_id, fire_at }, { method: "PUT" });
  return key;
}

// Best effort: a timer that still fires is harmless, the handler re-checks.
export async function cancelTimer(railway, kind, ref_id) {
  try {
    await railway(path(timerKey(kind, ref_id)), null, { method: "DELETE" });
  } catch (err) {
    console.warn("timer cancel failed", kind, ref_id, err?.message);
  }
}

// What rw_timer_fired does. Returns { ok, ... } for Railway; `next` moves the timer.
export async function onTimerFired({ db, railway, body, notify = async () => {}, now = new Date() }) {
  const { key, kind, ref_id } = body ?? {};
  if (typeof key !== "string" || key !== timerKey(kind, ref_id)) return { ok: true, ignored: "bad_key" };
  if (kind === "upload_expiry") return uploadExpired({ db, railway, ref_id, now });
  if (kind === "check_overdue") return checkOverdue({ db, railway, notify, ref_id, now });
  if (kind === "posting_deadline") return postingDeadline({ db, railway, notify, ref_id, now });
  if (kind === "picking_reminder") return pickingReminder({ db, notify, ref_id, now });
  if (kind === "picking_close") return pickingClose({ db, railway, notify, ref_id, now });
  if (kind === "discovery") return nightlyFired({ db, railway, ref_id, now });
  return { ok: true, ignored: "unknown_kind" };
}

async function uploadExpired({ db, railway, ref_id, now }) {
  const sub = await getById(db.Submission, ref_id);
  if (!sub) return { ok: true, ignored: "gone" };
  if (sub.status !== "uploading") return { ok: true, ignored: sub.status };
  const due = Date.parse(sub.upload_expires_at ?? "");
  // The upload was restarted and its deadline moved: fire again then.
  if (Number.isFinite(due) && due > now.getTime() + 1000) return { ok: true, next: { key: timerKey("upload_expiry", sub.id), fire_at: sub.upload_expires_at } };
  await db.Submission.update(sub.id, { status: "upload_expired" });
  const posting = await getById(db.Posting, sub.posting_id);
  if (posting) await releaseSpot(db, railway, posting, sub.creator_id);
  return { ok: true, expired: sub.id };
}
