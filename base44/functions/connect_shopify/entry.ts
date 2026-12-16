import { allowFields, getUser, requireBrandMember } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { callRailway, RailwayCallError } from "../../shared/railway.ts";
import { integrations } from "../../shared/integrations.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { checkVariants, normalizeShopDomain, toCents } from "../../shared/v1/products.ts";
import { armNightly } from "../../shared/v1/discovery.ts";

// A brand admin connects their Shopify store with an Admin API access token.
// The token goes straight to Railway (POST /v1/integrations), which checks it with
// Shopify, keeps it encrypted, and returns the store's products. Base44 never stores,
// logs or returns the token. Products are upserted by shopify_product_id.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["brand_id", "shop_domain", "admin_token"]);
  const { brand } = await requireBrandMember(caller, data.brand_id, "admin");
  const shop_domain = normalizeShopDomain(data.shop_domain);
  const field_errors = [];
  if (!shop_domain) field_errors.push({ field: "shop_domain", message: "shop_domain must be your store's .myshopify.com address" });
  if (typeof data.admin_token !== "string" || !/^[A-Za-z0-9_-]{20,200}$/.test(data.admin_token.trim())) {
    field_errors.push({ field: "admin_token", message: "admin_token must be the Admin API access token from your Shopify app" });
  }
  if (field_errors.length) throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors });
  if (integrations().railway().mode !== "connected") {
    throw new ApiError("temporary_failure", "Store connections aren't available right now.", { reason: "railway_not_connected" });
  }
  await rateLimit(caller, { name: "connect_shopify", limit: 10, windowSeconds: 3600 });

  let answer;
  try {
    answer = await callRailway(
      "/v1/integrations",
      { brand_id: brand.id, kind: "shopify", shop_domain, secret: data.admin_token.trim() },
      { timeoutMs: 60_000 },
    );
  } catch (error) {
    if (error instanceof RailwayCallError && error.code === "invalid_input") {
      throw new ApiError("invalid_input", "Shopify didn't accept that store and token.", {
        reason: error.reason ?? "token_rejected",
        field_errors: [{ field: "admin_token", message: "Shopify didn't accept that token for this store" }],
      });
    }
    console.warn("connect_shopify: Railway call failed", error?.status ?? error?.message);
    throw new ApiError("temporary_failure", "We couldn't reach Shopify. Try again.");
  }

  const db = caller.base44.asServiceRole.entities;
  const existing = await db.BrandProduct.filter({ brand_id: brand.id }, "-created_date", 5000);
  const byShopifyId = new Map(existing.filter((p) => p.external_ids?.shopify_product_id).map((p) => [p.external_ids.shopify_product_id, p]));
  let imported = 0;
  let updated = 0;
  for (const p of (answer?.products ?? []).slice(0, 2000)) {
    const id = typeof p?.shopify_product_id === "string" ? p.shopify_product_id : null;
    const title = typeof p?.title === "string" ? p.title.trim().slice(0, 200) : "";
    if (!id || !title) continue;
    let variants = [];
    try {
      variants = checkVariants(Array.isArray(p.variants) ? p.variants.slice(0, 100) : []);
    } catch {
      variants = [];
    }
    const cents = toCents(p.price?.amount);
    const fields = {
      title,
      ...(typeof p.url === "string" && p.url.startsWith("https://") ? { url: p.url } : {}),
      ...(typeof p.image_url === "string" && p.image_url.startsWith("https://") ? { image_url: p.image_url } : {}),
      ...(cents ? { price: { amount_cents: cents, currency: String(p.price.currency ?? "").slice(0, 3).toUpperCase() || null } } : {}),
      variants,
      external_ids: { shopify_product_id: id, skus: Array.isArray(p.skus) ? p.skus.filter((s) => typeof s === "string").slice(0, 100) : [] },
    };
    const found = byShopifyId.get(id);
    if (found) {
      await db.BrandProduct.update(found.id, fields);
      updated += 1;
    } else {
      await db.BrandProduct.create({ brand_id: brand.id, ...fields, source: "shopify", status: "active" });
      imported += 1;
    }
  }
  await db.Brand.update(brand.id, { shopify_shop_domain: shop_domain });
  await armNightly(callRailway, { ...brand, shopify_shop_domain: shop_domain });
  await db.AuditLog.create({ actor_user_id: caller.user_id, action: "shopify.connect", target_kind: "brand", target_id: brand.id, after: { shop_domain, imported, updated } });
  return { imported, updated, shop_domain };
});
