// Moving a posting between statuses (pause / resume / close / cancel), shared by
// set_posting_status (a brand admin) and admin_resolve_report (a founder closing a
// reported posting). close goes to picking while any video is ready or still on its way,
// otherwise to closed; cancel only before any video came in. When a live posting stops,
// its money goes back first (if that fails, nothing changes) and its question goes back
// to verified so it can be posted again.
//
// Takes `db` (asServiceRole.entities) and a `railway(path, body, opts)` caller, so tests
// pass their own.
import { ApiError } from "../response.ts";
import { postingContext } from "./posting-access.ts";
import { LIVE, statusMove } from "./postings.ts";
import { syncPostingTimers } from "./posting-timers.ts";
import { releaseFor } from "./money.ts";

const READY = new Set(["ready", "processing", "checking", "changes_requested"]);
const COUNTED = new Set(["uploading", "processing", "checking", "ready", "changes_requested", "approved", "declined", "failed_check", "not_picked"]);

/** Returns { posting (after the move), patch, question, product }. Throws ApiError. */
export async function movePosting(db, railway, { posting, action, actor, now = Date.now() }) {
  const subs = await db.Submission.filter({ posting_id: posting.id }, "-created_date", 1000);
  const patch = statusMove(action, posting, {
    submissions: subs.filter((s) => COUNTED.has(s.status)).length,
    ready: subs.filter((s) => READY.has(s.status)).length,
    now,
  });
  const next = { ...posting, ...patch };
  // A live posting that stops here gives its money back first; if that fails, nothing changes.
  if (LIVE.has(posting.status) && (patch.status === "closed" || patch.status === "cancelled")) await releaseFor(railway, posting);
  // Picking needs its close timer before the posting moves; cancellations are best effort.
  try {
    await syncPostingTimers(railway, next, now);
  } catch (err) {
    console.error("posting timers", posting.id, err?.message);
    throw new ApiError("temporary_failure", "Couldn't schedule this posting. Try again.");
  }
  await db.Posting.update(posting.id, patch);
  await db.AuditLog.create({ actor_user_id: actor, action: `posting.${action}`, target_kind: "posting", target_id: posting.id, before: { status: posting.status }, after: patch });

  const { question, product } = await postingContext(db, posting);
  // Cancelled or closed with nothing to pick: the question can be posted again.
  if (question && LIVE.has(posting.status) && (patch.status === "cancelled" || patch.status === "closed") && question.status === "posted") {
    await db.BrandQuestion.update(question.id, { status: "verified" });
  }
  return { posting: next, patch, question, product };
}
