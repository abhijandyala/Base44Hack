// Where a block bites (Phase 10 card 2, docs/build/report-block-design.md). The entry
// functions call these instead of the plain helpers, so the Deno checks run the same code
// the functions do. The block rules themselves are in blocks.ts. While either side of a
// brand-creator pair has a Block row:
//   - send_message refuses invalid_state:blocked, also before a new thread is made
//   - create_video_upload (submission) and retry_submission refuse it, so no new video
//     reaches the brand (videos already sent stay reviewable)
//   - an upload started before the block can't finish after it: complete_video_upload
//     (dev mode) refuses and mux_webhook ignores the video; either way the row is withdrawn
//     and a first attempt gives its spot back
//   - list_conversations.can_start and get_conversation's can_start leave the pair out,
//     and get_conversation says which side blocked (blocked_by_me / blocked_by_them)
//   - publish_posting's posting_match skips the creator
//
// Functions take `db` (asServiceRole.entities), so tests pass fakes.
import { getById, isRecordId } from "../access.ts";
import { blockedCreatorIds, blockedError, blockFlags, pairBlocks, refuseBlocked } from "./blocks.ts";
import { hasSubmitted, listConversations, openConversation, sendMessage } from "./messages.ts";
import { completeSubmissionUpload, dropUploadTimer, ownSubmission, releaseSpot, retrySubmission, startSubmission } from "./submissions.ts";

/** send_message: refuses a blocked pair before sendMessage can start a thread. Demo threads skip it (read-only anyway). */
export async function sendMessageUnlessBlocked(db, args) {
  const { convo } = args;
  if (!convo?.is_demo) await refuseBlocked(db, convo ? { brand_id: convo.brand_id, creator_id: convo.creator_id } : { brand_id: args.brand_id, creator_id: args.creator_id });
  return sendMessage(db, args);
}

/**
 * create_video_upload (submission): a posting of a brand in a block with the creator
 * refuses before a spot is taken or an upload resumed. Drafts and made-up ids fall
 * through to startSubmission's not_found, so a block never reveals a draft.
 */
export async function startSubmissionUnlessBlocked(args) {
  const { db, profile, input } = args;
  const posting = isRecordId(input?.posting_id) ? await getById(db.Posting, input.posting_id) : null;
  if (posting && posting.status !== "draft") await refuseBlocked(db, { brand_id: posting.brand_id, creator_id: profile.id });
  return startSubmission(args);
}

/** retry_submission: no new attempt for a brand in a block with the creator. Someone else's video stays not_found. */
export async function retrySubmissionUnlessBlocked(args) {
  const { db, profile, input } = args;
  const prev = await ownSubmission(db, profile, input?.submission_id);
  await refuseBlocked(db, { brand_id: prev.brand_id, creator_id: profile.id });
  return retrySubmission(args);
}

/**
 * An upload that arrives after a block landed doesn't reach the brand: the "uploading" row
 * is withdrawn and its upload timer dropped. A first attempt gives its spot back; a retry's
 * earlier video keeps the spot (videos already sent stay reviewable). True if dropped.
 * `railway` may be null (tests): then only the row changes.
 */
export async function dropUploadIfBlocked(db, railway, sub) {
  if (sub?.status !== "uploading" || sub.is_demo) return false;
  if (!(await pairBlocks(db, { brand_id: sub.brand_id, creator_id: sub.creator_id })).length) return false;
  await db.Submission.update(sub.id, { status: "withdrawn" });
  if (railway) {
    await dropUploadTimer(railway, sub.id);
    const posting = sub.replaces_id ? null : await getById(db.Posting, sub.posting_id);
    if (posting) await releaseSpot(db, railway, posting, sub.creator_id);
  }
  return true;
}

/** complete_video_upload (submission, dev mode): an open upload of a blocked pair is withdrawn and refused. */
export async function completeUploadUnlessBlocked(args) {
  const { db, profile, input, railway = null } = args;
  const sub = await ownSubmission(db, profile, input?.submission_id);
  if (sub.status === "uploading" && sub.mux?.upload_id === input.upload_id && (await dropUploadIfBlocked(db, railway, sub))) throw blockedError();
  return completeSubmissionUpload(args);
}

/** list_conversations: the inbox; a brand's can_start leaves out creators in a block with it. */
export async function inboxFor(db, { side, self, cursor = 0 }) {
  const skipCreators = side === "brand" ? await blockedCreatorIds(db, self.id) : null;
  return listConversations(db, { side, self, cursor, skipCreators });
}

/** get_conversation on a thread: the thread plus blocked_by_me / blocked_by_them. */
export async function threadWithFlags(db, { convo, side, cursor = 0, readOnly = false }) {
  const out = await openConversation(db, { convo, side, cursor, readOnly });
  const c = out.conversation;
  return { ...out, conversation: { ...c, ...(await blockFlags(db, { brand_id: c.brand_id, creator_id: c.creator_id }, side)) } };
}

/** get_conversation by pair with no thread yet: can_start is false while either side blocks. */
export async function noThreadReply(db, { brand_id, creator_id }, side) {
  const flags = await blockFlags(db, { brand_id, creator_id }, side);
  const blocked = flags.blocked_by_me || flags.blocked_by_them;
  const can_start = side === "brand" && !blocked && (await hasSubmitted(db, brand_id, creator_id));
  return { conversation: null, messages: [], next_cursor: null, can_start, ...flags };
}

/** publish_posting: the creators to tell about a new posting (posting_match): owners of the product, minus demo rows and blocked creators. */
export async function postingMatchCreatorIds(db, { brand_id, product_id, max }) {
  const blocked = await blockedCreatorIds(db, brand_id);
  const owners = (await db.Ownership.filter({ product_id }, "-created_date", max)).filter((o) => !o.is_demo);
  return [...new Set(owners.map((o) => o.creator_id))].filter((c) => !blocked.has(c));
}
