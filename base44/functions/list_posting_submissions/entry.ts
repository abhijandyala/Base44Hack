import { allowFields, getById, getUser, isRecordId } from "../../shared/access.ts";
import { marketContext } from "../../shared/market/guard.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { videoProvider } from "../../shared/video.ts";
import { postingForMember } from "../../shared/v1/posting-access.ts";
import { postingSubmissions, STAGES } from "../../shared/v1/posting-submissions.ts";

const invalid = (field, message) => new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field, message }] });

// A posting's videos by stage, for the brand's team: counts for every tab and one page
// of the chosen stage. Another brand's posting answers not_found. Seeded demo postings
// open read-only off live (localhost and staging), like get_posting.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["posting_id", "stage", "cursor"]);
  const stage = data.stage ?? "ready";
  if (!Object.hasOwn(STAGES, stage)) throw invalid("stage", `stage must be one of ${Object.keys(STAGES).join(", ")}`);
  const cursor = data.cursor === undefined || data.cursor === null ? 0 : Number(data.cursor);
  if (!Number.isInteger(cursor) || cursor < 0 || cursor > 5000) throw invalid("cursor", "cursor is not valid");

  const db = caller.base44.asServiceRole.entities;
  let posting = isRecordId(data.posting_id) ? await getById(db.Posting, data.posting_id) : null;
  if (posting?.is_demo) {
    if (marketContext(caller, req).isLive) throw new ApiError("not_found", "That posting doesn't exist.");
  } else {
    ({ posting } = await postingForMember(caller, data.posting_id));
  }
  if (posting.status === "draft") return { posting: { id: posting.id, status: "draft" }, stage, counts: Object.fromEntries(Object.keys(STAGES).map((s) => [s, 0])), items: [], next_cursor: null };
  const [brand, product] = await Promise.all([getById(db.Brand, posting.brand_id), getById(db.BrandProduct, posting.product_id)]);
  return postingSubmissions({ db, posting, product, brand, stage, cursor, provider: videoProvider() });
});
