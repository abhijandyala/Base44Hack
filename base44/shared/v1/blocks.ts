// Blocks between a brand and a creator (Phase 10 card 2, docs/build/report-block-design.md).
// One Block row per (brand_id, creator_id, by): `by` is the side that blocked, and only that
// side can lift its own row. While either side has a row for the pair:
//   - the pair's Conversation is "blocked" and send_message refuses (also before a new thread)
//   - create_video_upload (submission) refuses on the brand's postings
//   - publish_posting doesn't tell the creator about the brand's new posting (posting_match)
// Videos already sent stay reviewable, so picking and money aren't stuck.
//
// Functions take `db` (asServiceRole.entities), so tests pass fakes.
import { getById, isRecordId, requireBrandMember, requireCreator, requireSignedIn } from "../access.ts";
import { ApiError } from "../response.ts";
import { conversationFor, sideOf, SIDES } from "./message-access.ts";

// 30 block and unblock calls a day per user, counted together.
export const BLOCK_LIMIT = { name: "block_user", limit: 30, windowSeconds: 24 * 60 * 60 };
export const LIST_MAX = 200;

const notFound = () => new ApiError("not_found", "We couldn't find that.");
const invalid = (field, message) => new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field, message }] });
export const blockedError = () => new ApiError("invalid_state", "This conversation is blocked.", { reason: "blocked" });

/** Every block row for the pair (either side). Old rows without `by` don't count. */
export async function pairBlocks(db, { brand_id, creator_id }) {
  if (!isRecordId(brand_id) || !isRecordId(creator_id)) return [];
  return (await db.Block.filter({ brand_id, creator_id }, "-created_date", 10)).filter((r) => SIDES.includes(r.by));
}

/** invalid_state:blocked when either side blocked the other. */
export async function refuseBlocked(db, pair) {
  if ((await pairBlocks(db, pair)).length) throw blockedError();
}

/** For get_conversation: whether the caller's side, or the other side, blocked. */
export async function blockFlags(db, pair, side) {
  const rows = await pairBlocks(db, pair);
  return { blocked_by_me: rows.some((r) => r.by === side), blocked_by_them: rows.some((r) => r.by !== side) };
}

/** Creators in a block with this brand (either side), for publish_posting's posting_match. */
export async function blockedCreatorIds(db, brand_id) {
  if (!isRecordId(brand_id)) return new Set();
  const rows = await db.Block.filter({ brand_id }, "-created_date", 1000);
  return new Set(rows.filter((r) => SIDES.includes(r.by)).map((r) => r.creator_id));
}

/**
 * Which pair and side a block_user / unblock_user call is about: { conversation_id } or
 * { brand_id, creator_id }, with `as` naming the caller's side. The caller must be on that
 * side and the pair real; anything else is not_found. Demo threads are read-only.
 */
export async function blockTarget(caller, req, data) {
  requireSignedIn(caller);
  if (data.as !== undefined && !SIDES.includes(data.as)) throw invalid("as", "as must be brand or creator");
  const db = caller.base44.asServiceRole.entities;
  let pair;
  let side;
  if (data.conversation_id !== undefined) {
    const found = await conversationFor(caller, req, data.conversation_id, data.as);
    if (found.readOnly) throw new ApiError("forbidden", "Demo conversations are read-only.", { reason: "demo_read_only" });
    pair = { brand_id: found.convo.brand_id, creator_id: found.convo.creator_id };
    side = found.side;
  } else {
    if (!isRecordId(data.brand_id) || !isRecordId(data.creator_id)) throw notFound();
    pair = { brand_id: data.brand_id, creator_id: data.creator_id };
    side = await sideOf(caller, pair.brand_id, pair.creator_id, data.as);
  }
  if (data.as !== undefined && side !== data.as) throw notFound();
  const [brand, creator] = await Promise.all([getById(db.Brand, pair.brand_id), getById(db.CreatorProfile, pair.creator_id)]);
  if (!brand || !creator) throw notFound();
  return { pair, side };
}

async function audit(db, row) {
  try {
    await db.AuditLog.create(row);
  } catch (err) {
    console.error("audit write failed", row.action, err?.message);
  }
}

// The pair's real thread (seeded demo threads are left as they are).
async function setConversations(db, pair, from, to) {
  for (const c of await db.Conversation.filter(pair, "-created_date", 10)) {
    if (!c.is_demo && (c.status ?? "open") === from) await db.Conversation.update(c.id, { status: to });
  }
}

/** block_user (block: true) / unblock_user (block: false). Returns { ok, blocked }. */
export async function setBlock(db, { pair, side, user_id, block }) {
  const mine = await db.Block.filter({ ...pair, by: side }, "-created_date", 10);
  if (block) {
    if (!mine.length) {
      const row = await db.Block.create({ ...pair, by: side, blocker_user_id: user_id });
      await audit(db, { actor_user_id: user_id, action: "block.add", target_kind: "Block", target_id: row.id, after: { ...pair, by: side } });
    }
    await setConversations(db, pair, "open", "blocked");
    return { ok: true, blocked: true };
  }
  for (const row of mine) {
    await db.Block.delete(row.id);
    await audit(db, { actor_user_id: user_id, action: "block.remove", target_kind: "Block", target_id: row.id, before: { ...pair, by: side, blocker_user_id: row.blocker_user_id ?? null } });
  }
  const left = await pairBlocks(db, pair);
  if (!left.length) await setConversations(db, pair, "blocked", "open");
  return { ok: true, blocked: left.length > 0 };
}

const creatorName = (c) => c?.first_name ?? c?.display_name ?? "A creator";

/** list_blocks: every block for the caller's side (`self` is the brand row or the profile). */
export async function listBlocks(db, { side, self }) {
  const key = side === "brand" ? { brand_id: self.id } : { creator_id: self.id };
  const rows = (await db.Block.filter(key, "-created_date", LIST_MAX)).filter((r) => SIDES.includes(r.by) && isRecordId(r.brand_id) && isRecordId(r.creator_id));
  const otherIds = [...new Set(rows.map((r) => (side === "brand" ? r.creator_id : r.brand_id)))];
  const others = otherIds.length ? await (side === "brand" ? db.CreatorProfile : db.Brand).filter({ id: { $in: otherIds } }, undefined, LIST_MAX) : [];
  const otherBy = new Map(others.map((o) => [o.id, o]));
  const blocks = rows
    .sort((a, b) => String(b.created_date ?? "").localeCompare(String(a.created_date ?? "")))
    .map((r) => ({
      brand_id: r.brand_id,
      brand_name: side === "brand" ? (self.name ?? "A brand") : (otherBy.get(r.brand_id)?.name ?? "A brand"),
      creator_id: r.creator_id,
      creator_name: side === "brand" ? creatorName(otherBy.get(r.creator_id)) : creatorName(self),
      by: r.by,
      mine: r.by === side,
      created_at: r.created_date ?? null,
    }));
  return { blocks };
}

/**
 * list_blocks for a caller: { as: "brand", brand_id } (an active member) or { as: "creator" }
 * (their own profile). Not on the brand, or no creator profile, is not_found (the contract
 * says so, and it doesn't tell a brand id apart from a made-up one); a suspended account
 * stays forbidden:suspended.
 */
export async function listBlocksFor(caller, data) {
  requireSignedIn(caller);
  if (!SIDES.includes(data.as)) throw invalid("as", "as must be brand or creator");
  let self;
  try {
    self = data.as === "brand" ? (await requireBrandMember(caller, data.brand_id)).brand : await requireCreator(caller, { allowOnboarding: true });
  } catch (err) {
    const reason = err?.extras?.reason;
    if (err instanceof ApiError && err.code === "forbidden" && (!reason || reason === "no_creator_profile")) throw notFound();
    throw err;
  }
  return listBlocks(caller.base44.asServiceRole.entities, { side: data.as, self });
}
