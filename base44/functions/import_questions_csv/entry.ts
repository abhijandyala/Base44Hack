import { allowFields, getUser, requireBrandMember } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { callRailway, RailwayCallError } from "../../shared/railway.ts";
import { integrations } from "../../shared/integrations.ts";
import { ApiError, handle } from "../../shared/response.ts";

// A brand teammate imports a CSV of shopper questions for the question finder (Phase 9).
// The file is uploaded first (UploadFile), then read on Railway (POST /v1/discovery/csv).
// Columns: question, product (link or title), date?, source?. Valid rows are kept as a run
// of their own; rows with problems come back in row_errors. A file with no valid row is
// invalid_input with row_errors. (Oasis's staff-only import_questions is separate.)
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["brand_id", "file_url"]);
  const { brand } = await requireBrandMember(caller, data.brand_id);
  if (typeof data.file_url !== "string" || !/^https:\/\//.test(data.file_url) || data.file_url.length > 2000) {
    throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "file_url", message: "file_url must be the uploaded file's https address" }] });
  }
  if (integrations().railway().mode !== "connected") {
    throw new ApiError("temporary_failure", "Imports aren't available right now.", { reason: "railway_not_connected" });
  }
  await rateLimit(caller, { name: "import_questions_csv", limit: 20, windowSeconds: 3600 });

  const db = caller.base44.asServiceRole.entities;
  const rows = await db.BrandProduct.filter({ brand_id: brand.id, status: "active" }, "-created_date", 500);
  const products = rows
    .filter((p) => typeof p.title === "string" && p.title.trim())
    .map((p) => ({
      id: p.id,
      title: p.title.trim().slice(0, 200),
      ...(typeof p.url === "string" && p.url ? { url: p.url.slice(0, 1000) } : {}),
      ...(p.external_ids?.shopify_product_id ? { external_id: String(p.external_ids.shopify_product_id).slice(0, 100) } : {}),
      // Sizes and colors, so a group asking about "the medium" can point at that variant.
      ...(Array.isArray(p.variants) && p.variants.length
        ? { variants: p.variants.slice(0, 100).map((v) => ({ ...(v?.id ? { id: String(v.id) } : {}), ...(v?.label ? { label: String(v.label).slice(0, 100) } : {}), options: { ...(v?.options?.size ? { size: String(v.options.size).slice(0, 50) } : {}), ...(v?.options?.color ? { color: String(v.options.color).slice(0, 50) } : {}) } })) }
        : {}),
    }));

  let answer;
  try {
    answer = await callRailway("/v1/discovery/csv", { brand_id: brand.id, file_url: data.file_url, products }, { timeoutMs: 60_000 });
  } catch (error) {
    if (error instanceof RailwayCallError && error.code === "invalid_input") {
      let row_errors = [];
      let message = "We couldn't import that file.";
      try {
        const body = JSON.parse(error.body);
        if (Array.isArray(body?.row_errors)) row_errors = body.row_errors.slice(0, 200);
        if (typeof body?.message === "string") message = body.message;
      } catch {
        // keep the defaults
      }
      throw new ApiError("invalid_input", message, { reason: error.reason ?? "file_unreadable", row_errors });
    }
    console.warn("import_questions_csv: Railway call failed", error?.status ?? error?.message);
    throw new ApiError("temporary_failure", "We couldn't read that file. Try again.");
  }
  const out = answer?.data ?? {};
  await db.AuditLog.create({ actor_user_id: caller.user_id, action: "questions.import_csv", target_kind: "brand", target_id: brand.id, after: { run_id: out.run_id, imported: out.imported, rows: out.rows } });
  return { run_id: out.run_id, imported: out.imported ?? 0, rows: out.rows ?? 0, row_errors: out.row_errors ?? [], unmatched_products: out.unmatched_products ?? 0 };
});
