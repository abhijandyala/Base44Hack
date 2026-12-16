import { allowFields, getUser, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle, isString, maxLength, required, validate } from "../../shared/response.ts";
import { normalizeWebsite, randomKey, uniqueSlug } from "../../shared/v1/me.ts";
import { appUrlFrom, notify } from "../../shared/v1/notify.ts";

const MAX_OWNED_BRANDS = 5;

// Phase 2 (smallest version): a signed-in person creates a brand with a name and
// website and becomes its owner. Phase 3 adds logo, colors and category from the site.
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getUser(req));
  await rateLimit(caller, { name: "create_brand", limit: 5, windowSeconds: 3600 });
  const data = allowFields(input, ["name", "website_url"]);
  validate(data, { name: [required(), isString(), maxLength(80)], website_url: [required(), isString(), maxLength(300)] });
  const name = data.name.trim();
  const website_url = normalizeWebsite(data.website_url);
  if (!website_url) {
    throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "website_url", message: "website_url must be a website address" }] });
  }

  const db = caller.base44.asServiceRole.entities;
  const owned = await db.BrandMember.filter({ user_id: caller.user_id, role: "owner", status: "active" });
  if (owned.length >= MAX_OWNED_BRANDS) {
    throw new ApiError("invalid_state", `You can own up to ${MAX_OWNED_BRANDS} brands.`, { reason: "too_many_brands" });
  }

  const brand = await db.Brand.create({
    name,
    slug: await uniqueSlug(db, name),
    website_url,
    status: "onboarding",
    widget_key: randomKey(24),
    wallet_available_cents: 0,
    wallet_reserved_cents: 0,
  });
  await db.BrandMember.create({ brand_id: brand.id, user_id: caller.user_id, email: caller.email, role: "owner", status: "active" });
  await db.AuditLog.create({ actor_user_id: caller.user_id, action: "brand.create", target_kind: "brand", target_id: brand.id, after: { name, website_url } });
  try {
    await caller.base44.auth.updateMe({ active_mode: "brand" });
  } catch (error) {
    console.warn("create_brand: couldn't set active_mode", error?.message);
  }
  try {
    await notify(caller, { user_id: caller.user_id, email: caller.email, event: "welcome", data: { side: "brand", name: caller.user?.full_name, brand_name: name }, app_url: appUrlFrom(req) });
  } catch (error) {
    console.warn("create_brand: welcome notification failed", error?.message);
  }
  return { brand: { brand_id: brand.id, name: brand.name, slug: brand.slug, website_url, status: brand.status, role: "owner" } };
});
