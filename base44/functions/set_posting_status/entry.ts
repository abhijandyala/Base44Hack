import { allowFields, getUser } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { postingContext, postingForMember } from "../../shared/v1/posting-access.ts";
import { LIVE, postingOut, statusMove } from "../../shared/v1/postings.ts";
import { syncPostingTimers } from "../../shared/v1/posting-timers.ts";
import { callRailway } from "../../shared/railway.ts";
import { releaseFor } from "../../shared/v1/money.ts";

// Closing goes to picking while any video is ready or still on its way.
const READY = new Set(["ready", "processing", "checking", "changes_requested"]);
const COUNTED = new Set(["uploading", "processing", "checking", "ready", "changes_requested", "approved", "declined", "failed_check", "not_picked"]);

// pause / resume / close / cancel (admin). close moves to picking when videos are
// ready, otherwise to closed. cancel only before any video came in. When a posting
// stops being live, its question goes back to verified so it can be posted again.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["posting_id", "action"]);
  const { db, posting } = await postingForMember(caller, data.posting_id, "admin");
  await rateLimit(caller, { name: "set_posting_status", limit: 60, windowSeconds: 3600 });
  const subs = await db.Submission.filter({ posting_id: posting.id }, "-created_date", 1000);
  const patch = statusMove(data.action, posting, {
    submissions: subs.filter((s) => COUNTED.has(s.status)).length,
    ready: subs.filter((s) => READY.has(s.status)).length,
  });
  const next = { ...posting, ...patch };
  // A live posting that stops here gives its money back first; if that fails, nothing changes.
  if (LIVE.has(posting.status) && (patch.status === "closed" || patch.status === "cancelled")) await releaseFor(callRailway, posting);
  // Picking needs its close timer before the posting moves; cancellations are best effort.
  try {
    await syncPostingTimers(callRailway, next);
  } catch (err) {
    console.error("posting timers", posting.id, err?.message);
    throw new ApiError("temporary_failure", "Couldn't schedule this posting. Try again.");
  }
  await db.Posting.update(posting.id, patch);
  await db.AuditLog.create({ actor_user_id: caller.user_id, action: `posting.${data.action}`, target_kind: "posting", target_id: posting.id, before: { status: posting.status }, after: patch });

  const { question, product } = await postingContext(db, posting);
  // Cancelled or closed with nothing to pick: the question can be posted again.
  if (question && LIVE.has(posting.status) && (patch.status === "cancelled" || patch.status === "closed") && question.status === "posted") {
    await db.BrandQuestion.update(question.id, { status: "verified" });
  }
  return { posting: postingOut({ ...posting, ...patch }, { product, question }) };
});
