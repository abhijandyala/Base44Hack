// v1 messages between a brand and a creator: one Conversation per (brand, creator),
// Messages in it, unread counts per side. Phase 6 card 2 uses it for "Message creator"
// in review mode; card 3 builds the inboxes (list_conversations / send_message) on it.
import { ApiError } from "../response.ts";

export const BODY_MAX = 2000;

export function cleanBody(body) {
  if (typeof body !== "string" || !body.trim()) throw new ApiError("invalid_input", "Write a message.", { field_errors: [{ field: "body", message: "Write a message." }] });
  const t = body.trim();
  if (t.length > BODY_MAX) throw new ApiError("invalid_input", `Keep it under ${BODY_MAX} characters.`, { field_errors: [{ field: "body", message: `Keep it under ${BODY_MAX} characters.` }] });
  return t;
}

export async function conversationFor(db, { brand_id, creator_id, posting_id }) {
  const [existing] = await db.Conversation.filter({ brand_id, creator_id }, "-created_date", 1);
  if (existing) return existing;
  return db.Conversation.create({ brand_id, creator_id, ...(posting_id ? { posting_id } : {}), status: "open", unread_brand: 0, unread_creator: 0 });
}

/** Adds one message and bumps the other side's unread count. */
export async function sendMessage(db, { brand_id, creator_id, sender, sender_user_id, body, posting_id, submission_id, now = new Date() }) {
  const text = cleanBody(body);
  const convo = await conversationFor(db, { brand_id, creator_id, posting_id });
  if (convo.status === "blocked") throw new ApiError("forbidden", "You can't message in this conversation.", { reason: "blocked" });
  const msg = await db.Message.create({ conversation_id: convo.id, sender, sender_user_id, body: text, ...(posting_id ? { posting_id } : {}), ...(submission_id ? { submission_id } : {}) });
  const other = sender === "brand" ? "unread_creator" : "unread_brand";
  await db.Conversation.update(convo.id, { last_message_at: now.toISOString(), last_preview: text.slice(0, 140), [other]: (convo[other] ?? 0) + 1 });
  return { conversation_id: convo.id, message_id: msg.id };
}
