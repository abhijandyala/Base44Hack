// The creator a creator page reads: the caller's own profile, or, for the old demo
// creator ids (creator_maya…) on localhost and staging only, the seeded demo creator
// (read-only), so the localhost demo account sees the same pages. Mirrors brand-read.ts.
import { requireCreator } from "../access.ts";
import { marketContext } from "../market/guard.ts";
import { ApiError } from "../response.ts";

export const DEMO_CREATOR_ID = /^creator_[a-z0-9_]{1,40}$/;

export async function creatorForRead(caller, req, creator_id) {
  if (typeof creator_id === "string" && DEMO_CREATOR_ID.test(creator_id)) {
    if (marketContext(caller, req).isLive) throw new ApiError("not_found", "That creator doesn't exist.");
    const [creator] = await caller.base44.asServiceRole.entities.CreatorProfile.filter({ user_id: `demo:${creator_id}`, is_demo: true });
    if (!creator) throw new ApiError("not_found", "That creator doesn't exist.");
    return { creator, demo: true };
  }
  return { creator: await requireCreator(caller), demo: false };
}
