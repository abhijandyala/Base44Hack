import { allowFields, getUser } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { postingContext, postingForMember } from "../../shared/v1/posting-access.ts";
import { syncPostingTimers } from "../../shared/v1/posting-timers.ts";
import { callRailway } from "../../shared/railway.ts";
import { checkDeadline, MAX_DEADLINE_DAYS, postingFields, postingOut } from "../../shared/v1/postings.ts";

const DAY = 86_400_000;

// Drafts: any field. Open or paused postings: only a later deadline_at, at most
// 60 days after publishing. Anything else is posting_not_open.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["posting_id", "brief", "match", "requires_proof", "price_cents", "answers_wanted", "submission_cap", "deadline_at"]);
  const { db, posting } = await postingForMember(caller, data.posting_id);
  await rateLimit(caller, { name: "update_posting", limit: 120, windowSeconds: 3600 });
  const { posting_id: _id, ...changes } = data;

  let patch;
  if (posting.status === "draft") {
    patch = postingFields(changes, posting);
  } else if (posting.status === "open" || posting.status === "paused") {
    const other = Object.keys(changes).filter((k) => k !== "deadline_at");
    if (other.length || changes.deadline_at === undefined) {
      throw new ApiError("invalid_state", "Once published, only the deadline can move.", { reason: "posting_not_open" });
    }
    const at = checkDeadline(changes.deadline_at);
    if (Date.parse(at) <= Date.parse(posting.deadline_at)) {
      throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "deadline_at", message: "the new deadline must be later than the current one" }] });
    }
    if (Date.parse(at) > Date.parse(posting.published_at) + MAX_DEADLINE_DAYS * DAY) {
      throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "deadline_at", message: `the deadline must be within ${MAX_DEADLINE_DAYS} days of publishing` }] });
    }
    patch = { deadline_at: at };
  } else {
    throw new ApiError("invalid_state", "This posting can't be changed now.", { reason: "posting_not_open" });
  }
  if (Object.keys(patch).length) {
    if (posting.status !== "draft") {
      try {
        await syncPostingTimers(callRailway, { ...posting, ...patch });
      } catch (err) {
        console.error("posting_deadline timer", posting.id, err?.message);
    throw new ApiError("temporary_failure", "Couldn't schedule this posting's deadline. Try again.");
      }
    }
    await db.Posting.update(posting.id, patch);
    if (posting.status !== "draft") {
      await db.AuditLog.create({ actor_user_id: caller.user_id, action: "posting.extend", target_kind: "posting", target_id: posting.id, before: { deadline_at: posting.deadline_at }, after: patch });
    }
  }
  const { question, product } = await postingContext(db, posting);
  return { posting: postingOut({ ...posting, ...patch }, { product, question }) };
});
