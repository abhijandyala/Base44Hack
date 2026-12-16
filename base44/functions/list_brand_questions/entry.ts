import { allowFields, getUser, isRecordId } from "../../shared/access.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { brandForRead } from "../../shared/v1/brand-read.ts";
import { searchState } from "../../shared/v1/discovery.ts";
import { MAX_PER_BRAND, PAGE, questionOrder, questionOut, questionSources, SOURCES, STATUSES } from "../../shared/v1/questions.ts";

const invalid = (field, message) => new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field, message }] });

// A brand's shopper questions, best first (score, then times asked, then newest).
// No status = everything except rejected. `source` keeps questions found there.
// Each item carries its product's title and image. Cursor is the offset as a string.
// Also: how many questions each source has (before the source filter) and the search state.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["brand_id", "product_id", "status", "source", "cursor"]);
  const { brand } = await brandForRead(caller, req, data.brand_id);
  if (data.status !== undefined && !STATUSES.includes(data.status)) throw invalid("status", `status must be one of ${STATUSES.join(", ")}`);
  if (data.source !== undefined && !SOURCES.includes(data.source)) throw invalid("source", `source must be one of ${SOURCES.join(", ")}`);
  if (data.product_id !== undefined && !isRecordId(data.product_id)) throw invalid("product_id", "product_id is not valid");
  const offset = data.cursor === undefined ? 0 : Number(data.cursor);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_PER_BRAND) throw invalid("cursor", "cursor is not valid");

  const db = caller.base44.asServiceRole.entities;
  const query = { brand_id: brand.id };
  if (data.product_id) query.product_id = data.product_id;
  if (data.status) query.status = data.status;
  // Base44 sorts by one field only, so the ranking happens here.
  const all = (await db.BrandQuestion.filter(query, "-created_date", MAX_PER_BRAND)).filter((q) => (data.status ? true : q.status !== "rejected"));
  const source_counts = {};
  for (const q of all) for (const s of questionSources(q)) source_counts[s] = (source_counts[s] ?? 0) + 1;
  const rows = (data.source ? all.filter((q) => questionSources(q).includes(data.source)) : all).sort(questionOrder);
  const page = rows.slice(offset, offset + PAGE);

  const productIds = [...new Set(page.map((q) => q.product_id).filter(Boolean))];
  const products = new Map();
  if (productIds.length) {
    for (const p of await db.BrandProduct.filter({ brand_id: brand.id }, "-created_date", 5000)) {
      if (productIds.includes(p.id)) products.set(p.id, p);
    }
  }
  return {
    items: page.map((q) => questionOut(q, products.get(q.product_id))),
    next_cursor: rows.length > offset + PAGE ? String(offset + PAGE) : null,
    source_counts,
    search: searchState(brand),
  };
});
