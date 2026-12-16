import { allowFields, getById, getUser, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { conversationFor, sideOf } from "../../shared/v1/message-access.ts";
import { sendMessage } from "../../shared/v1/messages.ts";
import { appUrlFrom, notify } from "../../shared/v1/notify.ts";

// Sends a message (Phase 6 card 3). Into an existing thread by conversation_id, or by
// (brand_id, creator_id): a brand may start a thread only with a creator who sent it a
// video; a creator can only reply. Can tag a posting (the brand's) or a submission
// (this pair's). 30 messages a minute per person. Blocked threads answer
// invalid_state:blocked; demo threads are read-only. The other side is notified.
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
  const out = await sendMessage(db, { convo, side, brand_id: data.brand_id, creator_id: data.creator_id, sender_user_id: caller.user_id, body: data.body, posting_id: data.posting_id, submission_id: data.submission_id });

  // Tell the other side: the creator, or every active member of the brand.
  const app_url = appUrlFrom(req);
  const brand = await getById(db.Brand, out.pair.brand_id);
  const creator = await getById(db.CreatorProfile, out.pair.creator_id);
  const preview = out.message.body.slice(0, 140);
  const targets = side === "brand"
    ? (creator?.user_id ? [{ user_id: creator.user_id, title: `${brand?.name ?? "A brand"} sent you a message`, link: `/creator/messages?conversation=${out.conversation_id}` }] : [])
    : (await db.BrandMember.filter({ brand_id: out.pair.brand_id, status: "active" }, "-created_date", 20)).map((m) => ({ user_id: m.user_id, title: `${creator?.first_name ?? "A creator"} replied`, link: `/brand/messages?conversation=${out.conversation_id}` }));
  for (const t of targets) {
    if (!t.user_id) continue;
    await notify(caller, { user_id: t.user_id, event: "new_message", title: t.title, body: preview, link: t.link, data: { conversation_id: out.conversation_id }, app_url }).catch((e) => console.warn("new_message notify failed", e?.message));
  }
  return { message: out.message, conversation_id: out.conversation_id };
});
