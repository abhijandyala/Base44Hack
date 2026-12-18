import { allowFields, getUser, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { handle } from "../../shared/response.ts";
import { BLOCK_LIMIT, blockTarget, setBlock } from "../../shared/v1/blocks.ts";

// Lifts the caller's side's block on a brand-creator pair (Phase 10 card 2). Only the side
// that blocked can unblock its own row; the conversation reopens once no block is left.
// blocked says whether the other side's block remains.
// In: { conversation_id, as? } or { brand_id, creator_id, as }. Out: { ok, blocked }.
// The caller must be on the side named (a member of the brand, or the creator); anything
// else is not_found. 30 block and unblock calls a day per user.
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getUser(req));
  const data = allowFields(input, ["conversation_id", "as", "brand_id", "creator_id"]);
  await rateLimit(caller, BLOCK_LIMIT);
  const { pair, side } = await blockTarget(caller, req, data);
  return setBlock(caller.base44.asServiceRole.entities, { pair, side, user_id: caller.user_id, block: false });
});
