import { allowFields, getUser, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { handle } from "../../shared/response.ts";
import { BLOCK_LIMIT, blockTarget, setBlock } from "../../shared/v1/blocks.ts";

// Blocks the other side of a brand-creator pair (Phase 10 card 2): the caller's side gets one
// Block row (twice is a no-op) and the pair's conversation closes. They can't message each
// other and the creator can't send videos to the brand's jobs.
// In: { conversation_id, as? } or { brand_id, creator_id, as }. Out: { ok, blocked }.
// The caller must be on the side named (a member of the brand, or the creator); anything
// else is not_found. 30 block and unblock calls a day per user.
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getUser(req));
  const data = allowFields(input, ["conversation_id", "as", "brand_id", "creator_id"]);
  await rateLimit(caller, BLOCK_LIMIT);
  const { pair, side } = await blockTarget(caller, req, data);
  return setBlock(caller.base44.asServiceRole.entities, { pair, side, user_id: caller.user_id, block: true });
});
