// v1 messages between a brand and a creator (Phase 6 card 3): one Conversation per
// (brand, creator), Messages in it that may tag a posting or a submission, and an unread
// count per side. A brand can start a thread only with a creator who sent it a video; a
// creator can only reply. Blocked threads refuse. Demo threads are read-only.
//
// Functions pass `db` (asServiceRole.entities) and plain rows, so tests use fakes.
import { getById, isRecordId } from "../access.ts";
import { ApiError } from "../response.ts";

export const BODY_MAX = 2000;
export const PAGE = 30;
export const MESSAGES_PAGE = 100;
// Videos that never arrived don't count as having sent the brand something.
const NOT_SENT = new Set(["uploading", "upload_expired"]);

const bad = (field, message, reason) => new ApiError("invalid_input", message, { ...(reason ? { reason } : {}), field_errors: [{ field, message }] });
const notFound = () => new ApiError("not_found", "That conversation doesn't exist.");

export function cleanBody(body) {
  if (typeof body !== "string" || !body.trim()) throw bad("body", "Write a message.");
  const t = body.trim();
  if (t.length > BODY_MAX) throw bad("body", `Keep it under ${BODY_MAX} characters.`);
  return t;
}

export const newest = (a, b) => String(b.last_message_at ?? b.created_date ?? "").localeCompare(String(a.last_message_at ?? a.created_date ?? ""));

export async function hasSubmitted(db, brand_id, creator_id) {
  const subs = await db.Submission.filter({ brand_id, creator_id }, "-created_date", 50);
  return subs.some((s) => !NOT_SENT.has(s.status));
}

const creatorParty = (c, id) => ({ id: c?.id ?? id, name: c?.first_name ?? c?.display_name ?? "A creator", photo_url: c?.photo_url ?? null });
const brandParty = (b, id) => ({ id: b?.id ?? id, name: b?.name ?? "A brand", photo_url: b?.logo_url ?? null });

/** The inbox for one side: brand (brand row) or creator (profile row). */
// `skipCreators`: creator ids left out of can_start (those in a block with the brand, Phase 10;
// block-guards.ts inboxFor fills it).
export async function listConversations(db, { side, self, cursor = 0, skipCreators = null, now = new Date() }) {
  const key = side === "brand" ? { brand_id: self.id } : { creator_id: self.id };
  const rows = (await db.Conversation.filter(key, "-last_message_at", 1000)).sort(newest);
  const page = rows.slice(cursor, cursor + PAGE);
  const otherIds = [...new Set(page.map((c) => (side === "brand" ? c.creator_id : c.brand_id)))].filter(isRecordId);
  const postingIds = [...new Set(page.map((c) => c.posting_id))].filter(isRecordId);
  const [others, postings] = await Promise.all([
    otherIds.length ? (side === "brand" ? db.CreatorProfile : db.Brand).filter({ id: { $in: otherIds } }, undefined, 200) : [],
    postingIds.length ? db.Posting.filter({ id: { $in: postingIds } }, undefined, 200) : [],
  ]);
  const otherBy = new Map(others.map((o) => [o.id, o]));
  const postingBy = new Map(postings.map((p) => [p.id, p]));
  const unreadKey = side === "brand" ? "unread_brand" : "unread_creator";
  const items = page.map((c) => {
    const otherId = side === "brand" ? c.creator_id : c.brand_id;
    const p = postingBy.get(c.posting_id);
    return {
      id: c.id,
      other: side === "brand" ? creatorParty(otherBy.get(otherId), otherId) : brandParty(otherBy.get(otherId), otherId),
      last_preview: c.last_preview ?? "",
      last_message_at: c.last_message_at ?? c.created_date ?? null,
      unread: c[unreadKey] ?? 0,
      posting: p ? { id: p.id, question_text: p.question_text ?? null } : null,
      status: c.status ?? "open",
    };
  });
  const out = {
    items,
    unread_total: rows.reduce((n, c) => n + (c[unreadKey] ?? 0), 0),
    next_cursor: rows.length > cursor + PAGE ? String(cursor + PAGE) : null,
  };
  // Brands may start a thread with any creator who sent them a video and has none yet,
  // unless either side blocked the other.
  if (side === "brand") {
    const talking = new Set([...rows.map((c) => c.creator_id), ...(skipCreators ?? [])]);
    const subs = await db.Submission.filter({ brand_id: self.id }, "-created_date", 1000);
    const ids = [...new Set(subs.filter((s) => !NOT_SENT.has(s.status) && !talking.has(s.creator_id)).map((s) => s.creator_id))].filter(isRecordId).slice(0, 50);
    const creators = ids.length ? await db.CreatorProfile.filter({ id: { $in: ids } }, undefined, 50) : [];
    out.can_start = creators.map((c) => creatorParty(c));
  }
  return out;
}

export const REMOVED_BODY = "Removed by Creatory";

// A message a founder removed (Phase 10) keeps its place in the thread without its text.
export function messageOut(m, side) {
  const removed = !!m.removed_at;
  return { id: m.id, sender: m.sender, mine: m.sender === side, body: removed ? REMOVED_BODY : m.body, removed, created_at: m.created_date ?? null, posting_id: m.posting_id ?? null, submission_id: m.submission_id ?? null };
}

/** One thread with its newest messages (oldest first on the page). Marks it read unless read-only. */
export async function openConversation(db, { convo, side, cursor = 0, readOnly = false }) {
  const all = await db.Message.filter({ conversation_id: convo.id }, "-created_date", 1000);
  // Newest first; messages made in the same instant (bulk seeds) fall back to record id, which grows in creation order.
  all.sort((a, b) => String(b.created_date ?? "").localeCompare(String(a.created_date ?? "")) || String(b.id).localeCompare(String(a.id)));
  const page = all.slice(cursor, cursor + MESSAGES_PAGE).reverse();
  const unreadKey = side === "brand" ? "unread_brand" : "unread_creator";
  if (!readOnly && (convo[unreadKey] ?? 0) > 0) await db.Conversation.update(convo.id, { [unreadKey]: 0 });
  const otherId = side === "brand" ? convo.creator_id : convo.brand_id;
  const [other, posting] = await Promise.all([
    getById(side === "brand" ? db.CreatorProfile : db.Brand, otherId),
    isRecordId(convo.posting_id) ? getById(db.Posting, convo.posting_id) : null,
  ]);
  return {
    conversation: {
      id: convo.id,
      brand_id: convo.brand_id,
      creator_id: convo.creator_id,
      other: side === "brand" ? creatorParty(other, otherId) : brandParty(other, otherId),
      posting: posting ? { id: posting.id, question_text: posting.question_text ?? null } : null,
      status: convo.status ?? "open",
      can_send: !readOnly && convo.status !== "blocked",
      read_only: !!readOnly,
    },
    messages: page.map((m) => messageOut(m, side)),
    next_cursor: all.length > cursor + MESSAGES_PAGE ? String(cursor + MESSAGES_PAGE) : null,
  };
}

// A tagged posting must be the brand's; a tagged submission must be this pair's.
export async function checkTags(db, { brand_id, creator_id, posting_id, submission_id }) {
  if (posting_id !== undefined && posting_id !== null) {
    const p = isRecordId(posting_id) ? await getById(db.Posting, posting_id) : null;
    if (!p || p.brand_id !== brand_id) throw bad("posting_id", "That posting isn't yours.");
  }
  if (submission_id !== undefined && submission_id !== null) {
    const s = isRecordId(submission_id) ? await getById(db.Submission, submission_id) : null;
    if (!s || s.brand_id !== brand_id || s.creator_id !== creator_id) throw bad("submission_id", "That video isn't part of this conversation.");
  }
}

/**
 * Adds one message. `convo` is an existing thread the caller is a party to, or null with
 * `brand_id`/`creator_id` for a brand starting one. Returns { message, conversation_id, created }.
 */
export async function sendMessage(db, { convo, side, brand_id, creator_id, sender_user_id, body, posting_id, submission_id, now = new Date() }) {
  const text = cleanBody(body);
  let thread = convo;
  if (!thread) {
    const [existing] = await db.Conversation.filter({ brand_id, creator_id }, "-created_date", 1);
    thread = existing ?? null;
  }
  if (thread?.is_demo) throw new ApiError("forbidden", "Demo conversations are read-only.", { reason: "demo_read_only" });
  if (thread?.status === "blocked") throw new ApiError("invalid_state", "This conversation is blocked.", { reason: "blocked" });
  const pair = { brand_id: thread?.brand_id ?? brand_id, creator_id: thread?.creator_id ?? creator_id };
  await checkTags(db, { ...pair, posting_id, submission_id });
  let created = false;
  if (!thread) {
    if (side !== "brand") throw new ApiError("forbidden", "Creators can reply, not start a conversation.", { reason: "creator_cannot_start" });
    if (!(await hasSubmitted(db, pair.brand_id, pair.creator_id))) throw new ApiError("forbidden", "You can message creators who sent you a video.", { reason: "no_submission" });
    thread = await db.Conversation.create({ ...pair, ...(posting_id ? { posting_id } : {}), status: "open", unread_brand: 0, unread_creator: 0, last_message_at: now.toISOString(), last_preview: "" });
    created = true;
  }
  const msg = await db.Message.create({ conversation_id: thread.id, sender: side, sender_user_id, body: text, ...(posting_id ? { posting_id } : {}), ...(submission_id ? { submission_id } : {}) });
  const other = side === "brand" ? "unread_creator" : "unread_brand";
  await db.Conversation.update(thread.id, { last_message_at: now.toISOString(), last_preview: text.slice(0, 140), [other]: (thread[other] ?? 0) + 1, ...(posting_id && !thread.posting_id ? { posting_id } : {}) });
  return { message: messageOut({ ...msg, created_date: msg.created_date ?? now.toISOString() }, side), conversation_id: thread.id, created, pair };
}
