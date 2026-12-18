import { allowFields, getUser } from "../../shared/access.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { brandForRead } from "../../shared/v1/brand-read.ts";
import { creatorForRead } from "../../shared/v1/creator-read.ts";
import { inboxFor } from "../../shared/v1/block-guards.ts";

const invalid = (field, message) => new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field, message }] });

// The inbox for one side (Phase 6 card 3): as "brand" (brand_id, a team member) or as
// "creator" (the caller's own profile). Newest first, 30 a page, with the unread total;
// brands also get can_start: creators who sent a video and have no thread yet, minus
// creators in a block with the brand (Phase 10).
// Demo brand and creator ids read the seeded demo threads (localhost and staging only).
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["as", "brand_id", "creator_id", "cursor"]);
  if (data.as !== "brand" && data.as !== "creator") throw invalid("as", "as must be brand or creator");
  const cursor = data.cursor === undefined || data.cursor === null ? 0 : Number(data.cursor);
  if (!Number.isInteger(cursor) || cursor < 0 || cursor > 5000) throw invalid("cursor", "cursor is not valid");
  const db = caller.base44.asServiceRole.entities;
  if (data.as === "brand") {
    const { brand, demo } = await brandForRead(caller, req, data.brand_id);
    return { ...(await inboxFor(db, { side: "brand", self: brand, cursor })), read_only: demo };
  }
  const { creator, demo } = await creatorForRead(caller, req, data.creator_id);
  return { ...(await inboxFor(db, { side: "creator", self: creator, cursor })), read_only: demo };
});
