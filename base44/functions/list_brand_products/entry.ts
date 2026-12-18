import { allowFields, getUser } from "../../shared/access.ts";
import { brandForRead } from "../../shared/v1/brand-read.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { productOut } from "../../shared/v1/products.ts";

const PAGE = 60;

// The brand's products, newest first. status: "active" (default) or "archived".
// Cursor is the offset as a string (Base44 lists have no keyset cursor).
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["brand_id", "status", "cursor"]);
  // Demo sessions (localhost and staging only) read the seeded demo brand's products.
  const { brand } = await brandForRead(caller, req, data.brand_id);
  const status = data.status ?? "active";
  if (!["active", "archived"].includes(status)) {
    throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "status", message: "status must be active or archived" }] });
  }
  const offset = data.cursor === undefined ? 0 : Number(data.cursor);
  if (!Number.isInteger(offset) || offset < 0 || offset > 100_000) {
    throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "cursor", message: "cursor is not valid" }] });
  }
  const db = caller.base44.asServiceRole.entities;
  const rows = await db.BrandProduct.filter({ brand_id: brand.id, status }, "-created_date", PAGE + 1, offset);
  return {
    items: rows.slice(0, PAGE).map(productOut),
    next_cursor: rows.length > PAGE ? String(offset + PAGE) : null,
    shopify: brand.shopify_shop_domain ? { shop_domain: brand.shopify_shop_domain } : null,
    review_source: brand.review_source?.kind ? { kind: brand.review_source.kind, shop_domain: brand.review_source.shop_domain ?? null, connected_at: brand.review_source.connected_at ?? null } : null,
  };
});
