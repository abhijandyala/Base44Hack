import { allowFields, getUser, requireBrandMember } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { callRailway, RailwayCallError } from "../../shared/railway.ts";
import { integrations } from "../../shared/integrations.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { normalizeShopDomain } from "../../shared/v1/products.ts";
import { armNightly } from "../../shared/v1/discovery.ts";

// A brand admin connects their review app (Judge.me) so its reviews feed the question
// finder (Phase 9). The key goes straight to Railway (POST /v1/integrations, kind judgeme),
// which checks it by reading one review and keeps it encrypted. Base44 never stores, logs
// or returns the key. The store address defaults to the connected Shopify store.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["brand_id", "kind", "api_key", "shop_domain"]);
  const { brand } = await requireBrandMember(caller, data.brand_id, "admin");
  const field_errors = [];
  if (data.kind !== "judgeme") field_errors.push({ field: "kind", message: "kind must be judgeme" });
  const shop_domain = normalizeShopDomain(data.shop_domain ?? brand.shopify_shop_domain);
  if (!shop_domain) field_errors.push({ field: "shop_domain", message: "shop_domain must be your store's .myshopify.com address" });
  const key = typeof data.api_key === "string" ? data.api_key.trim() : "";
  if (!/^[A-Za-z0-9_-]{10,200}$/.test(key)) field_errors.push({ field: "api_key", message: "api_key must be the private API token from Judge.me" });
  if (field_errors.length) throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors });
  if (integrations().railway().mode !== "connected") {
    throw new ApiError("temporary_failure", "Review connections aren't available right now.", { reason: "railway_not_connected" });
  }
  await rateLimit(caller, { name: "connect_review_source", limit: 10, windowSeconds: 3600 });

  try {
    await callRailway("/v1/integrations", { brand_id: brand.id, kind: "judgeme", shop_domain, secret: key }, { timeoutMs: 30_000 });
  } catch (error) {
    if (error instanceof RailwayCallError && error.code === "invalid_input") {
      throw new ApiError("invalid_input", "Judge.me didn't accept that key for this store.", {
        reason: error.reason ?? "token_rejected",
        field_errors: [{ field: "api_key", message: "Judge.me didn't accept that key for this store" }],
      });
    }
    console.warn("connect_review_source: Railway call failed", error?.status ?? error?.message);
    throw new ApiError("temporary_failure", "We couldn't reach Judge.me. Try again.");
  }

  const db = caller.base44.asServiceRole.entities;
  const review_source = { kind: "judgeme", shop_domain, connected_at: new Date().toISOString() };
  await db.Brand.update(brand.id, { review_source });
  await armNightly(callRailway, { ...brand, review_source });
  await db.AuditLog.create({ actor_user_id: caller.user_id, action: "review_source.connect", target_kind: "brand", target_id: brand.id, after: { kind: "judgeme", shop_domain } });
  return { ok: true, kind: "judgeme", shop_domain };
});
