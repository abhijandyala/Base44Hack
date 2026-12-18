import { allowFields, getUser, requireSignedIn } from "../../shared/access.ts";
import { handle } from "../../shared/response.ts";
import { listBlocksFor } from "../../shared/v1/blocks.ts";

// Every block for the caller's side (Phase 10 card 2), either way: { as: "brand", brand_id }
// for a brand the caller is on, or { as: "creator" } for their own profile. `mine` marks
// the rows their side made, which it can unblock. Drives Block/Unblock and Settings.
// A brand the caller isn't on, or no creator profile, is not_found.
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getUser(req));
  return listBlocksFor(caller, allowFields(input, ["as", "brand_id"]));
});
