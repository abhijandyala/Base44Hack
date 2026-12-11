import { getCaller, requireAdmin } from "../../shared/auth.ts";
import { oasisConfig, oasisListMessages, oasisPostMessage, oasisRequest, oasisThread } from "../../shared/oasis.ts";
import { ApiError, handle, isString, maxLength, oneOf, required, validate } from "../../shared/response.ts";

// Admin-only diagnostic for the Creatory Oasis room.
//   { action: "send", text, idempotency_key? } posts a message mentioning the Planner
//   { action: "reply", message_id, text } replies in that message's thread (mentions the Planner)
//   { action: "thread", message_id } returns the replies in that message's thread
//   { action: "read" } returns the latest messages: id, sender, type, thread fields, first 600 characters
const short = (m) => ({
  id: m.id,
  sender_type: m.sender_type ?? null,
  sender_id: m.sender_id ?? m.agent_id ?? m.user_id ?? null,
  message_type: m.message_type ?? null,
  thread_root_message_id: m.thread_root_message_id ?? null,
  reply_count: m.reply_count ?? null,
  sent_at: m.sent_at ?? null,
  keys: Object.keys(m),
  content: String(m.content ?? "").slice(0, 600),
});

export default handle(async ({ req, input }) => {
  const caller = requireAdmin(await getCaller(req));
  validate(input, {
    action: [required(), oneOf(["send", "read", "thread", "reply"])],
    message_id: [isString(), maxLength(64)],
    text: [isString(), maxLength(4000)],
    idempotency_key: [isString(), maxLength(100)],
  });
  const cfg = await oasisConfig(caller.base44);
  if (!cfg.api_key || !cfg.room_id || !cfg.planner_agent_id) throw new ApiError("invalid_state", "Run oasis_setup first.");
  if (input.action === "send") {
    if (!input.text) throw new ApiError("invalid_input", "text is required to send.");
    const res = await oasisPostMessage(cfg.api_key, cfg.room_id, { content: input.text, mentions: [cfg.planner_agent_id], idempotency_key: input.idempotency_key });
    if (!res.ok) throw new ApiError("temporary_failure", `Oasis refused the message (status ${res.status}).`);
    return { sent: short(res.body ?? {}) };
  }
  if (input.action === "reply") {
    if (!input.message_id || !input.text) throw new ApiError("invalid_input", "message_id and text are required to reply.");
    const res = await oasisRequest(cfg.api_key, `/rooms/${encodeURIComponent(cfg.room_id)}/messages`, {
      method: "POST",
      body: { content: input.text, thread_root_message_id: input.message_id, mentions: [cfg.planner_agent_id], ...(input.idempotency_key ? { idempotency_key: input.idempotency_key } : {}) },
    });
    if (!res.ok) throw new ApiError("temporary_failure", `Oasis refused the reply (status ${res.status}).`);
    return { sent: short(res.body ?? {}) };
  }
  if (input.action === "thread") {
    if (!input.message_id) throw new ApiError("invalid_input", "message_id is required to read a thread.");
    const t = await oasisThread(cfg.api_key, cfg.room_id, input.message_id);
    return { status: t.status, shape: t.shape, messages: t.messages.map(short) };
  }
  const { status, messages } = await oasisListMessages(cfg.api_key, cfg.room_id, 20);
  return { status, messages: messages.map(short) };
});
