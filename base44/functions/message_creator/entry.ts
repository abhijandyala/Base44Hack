import { allowFields, getById, getUser, isRecordId, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { sendMessage } from "../../shared/v1/messages.ts";
import { appUrlFrom, notify } from "../../shared/v1/notify.ts";
import { postingForMember } from "../../shared/v1/posting-access.ts";

// From review mode: a brand teammate messages the creator of a video on their posting.
// Only creators who sent a video to this brand can be messaged this way.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  requireSignedIn(caller);
  const data = allowFields(input, ["submission_id", "body"]);
  const notFound = () => new ApiError("not_found", "That video doesn't exist.");
  if (!isRecordId(data.submission_id)) throw notFound();
  await rateLimit(caller, { name: "message_creator", limit: 60, windowSeconds: 3600 });
  const db = caller.base44.asServiceRole.entities;
  const sub = await getById(db.Submission, data.submission_id);
  if (!sub || sub.is_demo) throw notFound();
  const { posting, brand } = await postingForMember(caller, sub.posting_id);
  if (posting.brand_id !== sub.brand_id) throw notFound();
  const out = await sendMessage(db, { brand_id: posting.brand_id, creator_id: sub.creator_id, sender: "brand", sender_user_id: caller.user_id, body: data.body, posting_id: posting.id, submission_id: sub.id });
  const creator = await getById(db.CreatorProfile, sub.creator_id);
  if (creator?.user_id) {
    await notify(caller, { user_id: creator.user_id, event: "new_message", title: `${brand?.name ?? "A brand"} sent you a message`, body: String(data.body).trim().slice(0, 140), link: `/creator/jobs/${posting.id}`, data: { conversation_id: out.conversation_id, posting_id: posting.id }, app_url: appUrlFrom(req) }).catch((e) => console.warn("message notify failed", e?.message));
  }
  return out;
});
