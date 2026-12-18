import { allowFields, getUser, isRecordId } from "../../shared/access.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { conversationFor, sideOf, SIDES } from "../../shared/v1/message-access.ts";
import { noThreadReply, threadWithFlags } from "../../shared/v1/block-guards.ts";

const invalid = (field, message) => new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field, message }] });

// One thread: by conversation_id, or by the (brand_id, creator_id) pair, which answers
// { conversation: null, can_start } when the two haven't talked yet. Opening marks it
// read for the caller's side. Only the two parties can open it. blocked_by_me and
// blocked_by_them (Phase 10) say which side has a Block row for the pair.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["conversation_id", "as", "brand_id", "creator_id", "cursor"]);
  if (data.as !== undefined && !SIDES.includes(data.as)) throw invalid("as", "as must be brand or creator");
  const cursor = data.cursor === undefined || data.cursor === null ? 0 : Number(data.cursor);
  if (!Number.isInteger(cursor) || cursor < 0 || cursor > 5000) throw invalid("cursor", "cursor is not valid");
  const db = caller.base44.asServiceRole.entities;
  if (data.conversation_id !== undefined) {
    const { convo, side, readOnly } = await conversationFor(caller, req, data.conversation_id, data.as);
    return threadWithFlags(db, { convo, side, cursor, readOnly });
  }
  if (!isRecordId(data.brand_id) || !isRecordId(data.creator_id)) throw invalid("conversation_id", "Send conversation_id, or brand_id and creator_id");
  const side = await sideOf(caller, data.brand_id, data.creator_id, data.as);
  const [convo] = await db.Conversation.filter({ brand_id: data.brand_id, creator_id: data.creator_id }, "-created_date", 1);
  if (convo) return threadWithFlags(db, { convo, side, cursor, readOnly: false });
  return noThreadReply(db, { brand_id: data.brand_id, creator_id: data.creator_id }, side);
});
