// Which side of a conversation the caller is on. A creator is the thread's creator; a
// brand side is an active member of the thread's brand. Anyone else gets not_found.
// Seeded demo threads open read-only off live (also signed out), on the side asked for.
import { getById, isRecordId, requireBrandMember, requireSignedIn } from "../access.ts";
import { marketContext } from "../market/guard.ts";
import { ApiError } from "../response.ts";

const notFound = () => new ApiError("not_found", "That conversation doesn't exist.");
export const SIDES = ["brand", "creator"];

export async function ownProfile(caller) {
  if (!caller?.user_id) return null;
  const [p] = await caller.base44.asServiceRole.entities.CreatorProfile.filter({ user_id: caller.user_id });
  return p && p.status !== "suspended" ? p : null;
}

export async function isMember(caller, brand_id) {
  try {
    await requireBrandMember(caller, brand_id);
    return true;
  } catch (error) {
    if (error?.code === "forbidden" && !error.extras?.reason) return false;
    throw error;
  }
}

/** For an existing conversation id: { convo, side, readOnly }. */
export async function conversationFor(caller, req, conversation_id, as) {
  // Signed out, anything that isn't a readable demo thread is unauthorized, so a real
  // private thread and a made-up id answer alike.
  const missing = () => {
    requireSignedIn(caller);
    return notFound();
  };
  if (!isRecordId(conversation_id)) throw missing();
  const db = caller.base44.asServiceRole.entities;
  const convo = await getById(db.Conversation, conversation_id);
  if (!convo) throw missing();
  if (convo.is_demo) {
    if (marketContext(caller, req).isLive || !SIDES.includes(as)) throw missing();
    return { convo, side: as, readOnly: true };
  }
  requireSignedIn(caller);
  return { convo, side: await sideOf(caller, convo.brand_id, convo.creator_id, as), readOnly: false };
}

/** The caller's side for a (brand, creator) pair, preferring `as` when they're both. */
export async function sideOf(caller, brand_id, creator_id, as) {
  requireSignedIn(caller);
  const profile = await ownProfile(caller);
  const creatorOk = !!profile && profile.id === creator_id;
  if (as !== "brand" && creatorOk) return "creator";
  if (isRecordId(brand_id) && (await isMember(caller, brand_id))) return "brand";
  if (creatorOk) return "creator";
  throw notFound();
}
