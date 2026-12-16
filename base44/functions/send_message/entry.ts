import { allowFields, getById, getUser, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { conversationFor, sideOf } from "../../shared/v1/message-access.ts";
import { sendMessageUnlessBlocked } from "../../shared/v1/block-guards.ts";
import { appUrlFrom, notify } from "../../shared/v1/notify.ts";

// Sends a message (Phase 6 card 3). Into an existing thread by conversation_id, or by
// (brand_id, creator_id): a brand may start a thread only with a creator who sent it a
// video; a creator can only reply. Can tag a posting (the brand's) or a submission
// (this pair's). 30 messages a minute per person. Blocked threads answer
// invalid_state:blocked, as does any Block row for the pair (Phase 10), checked before a
// new thread is made; demo threads are read-only. The other side is notified.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  requireSignedIn(caller);
  const data = allowFields(input, ["conversation_id", "as", "brand_id", "creator_id", "body", "posting_id", "submission_id"]);
  await rateLimit(caller, { name: "send_message", limit: 30, windowSeconds: 60 });
  const db = caller.base44.asServiceRole.entities;
  let convo = null;
  let side;
  if (data.conversation_id !== undefined) {
    ({ convo, side } = await conversationFor(caller, req, data.conversation_id, data.as));
  } else {
    side = await sideOf(caller, data.brand_id, data.creator_id, data.as);
  }
  const out = await sendMessageUnlessBlocked(db, { convo, side, brand_id: data.brand_id, creator_id: data.creator_id, sender_user_id: caller.user_id, body: data.body, posting_id: data.posting_id, submission_id: data.submission_id });

  // Tell the other side: the creator, or every active member of the brand.
  const app_url = appUrlFrom(req);
  const brand = await getById(db.Brand, out.pair.brand_id);
  const creator = await getById(db.CreatorProfile, out.pair.creator_id);
  const preview = out.message.body.slice(0, 140);
  const to_side = side === "brand" ? "creator" : "brand";
  const from_name = side === "brand" ? (brand?.name ?? "A brand") : (creator?.first_name ?? "A creator");
  const targets = side === "brand"
    ? (creator?.user_id ? [creator.user_id] : [])
    : (await db.BrandMember.filter({ brand_id: out.pair.brand_id, status: "active" }, "-created_date", 20)).map((m) => m.user_id).filter((u) => u && u !== caller.user_id);
  for (const user_id of targets) {
    await notify(caller, { user_id, event: "new_message", data: { conversation_id: out.conversation_id, from_name, preview, to_side }, app_url }).catch((e) => console.warn("new_message notify failed", e?.message));
  }
  return { message: out.message, conversation_id: out.conversation_id };
});
