import { allowFields, getUser } from "../../shared/access.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { brandForRead } from "../../shared/v1/brand-read.ts";
import { emptyCounts, MAX_POSTINGS, postingOrder, POSTINGS_PAGE, videoCounts } from "../../shared/v1/brand-home.ts";
import { postingOut, STATUSES } from "../../shared/v1/postings.ts";

const invalid = (field, message) => new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field, message }] });

// The brand's postings, newest first, each with its product and video counts.
// status filters to one status; cursor is the offset as a string. Demo brand ids
// read the seeded demo brand (localhost and staging only).
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["brand_id", "status", "cursor"]);
  const { brand } = await brandForRead(caller, req, data.brand_id);
  if (data.status !== undefined && !STATUSES.includes(data.status)) throw invalid("status", `status must be one of ${STATUSES.join(", ")}`);
  const offset = data.cursor === undefined ? 0 : Number(data.cursor);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_POSTINGS) throw invalid("cursor", "cursor is not valid");

  const db = caller.base44.asServiceRole.entities;
  const query = { brand_id: brand.id };
  if (data.status) query.status = data.status;
  const rows = (await db.Posting.filter(query, "-created_date", MAX_POSTINGS)).sort(postingOrder);
  const page = rows.slice(offset, offset + POSTINGS_PAGE);

  const ids = new Set(page.map((p) => p.id));
  const [subs, products] = await Promise.all([
    page.length ? db.Submission.filter({ brand_id: brand.id }, "-created_date", 5000) : [],
    page.length ? db.BrandProduct.filter({ brand_id: brand.id }, "-created_date", 5000) : [],
  ]);
  const counts = videoCounts(subs.filter((s) => ids.has(s.posting_id)));
  const productBy = new Map(products.map((p) => [p.id, p]));
  return {
    items: page.map((p) => ({ ...postingOut(p, { product: productBy.get(p.product_id) }), counts: counts.get(p.id) ?? emptyCounts() })),
    next_cursor: rows.length > offset + POSTINGS_PAGE ? String(offset + POSTINGS_PAGE) : null,
  };
});
