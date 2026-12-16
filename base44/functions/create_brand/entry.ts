import { allowFields, getUser, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle, isString, maxLength, required, validate } from "../../shared/response.ts";
import { refuseSuspended } from "../../shared/v1/admin.ts";
import { brandOut } from "../../shared/v1/brand.ts";
import { normalizeWebsite, randomKey, uniqueSlug } from "../../shared/v1/me.ts";
import { appUrlFrom, notify } from "../../shared/v1/notify.ts";
import { suggestFromSite } from "../../shared/v1/site.ts";

const MAX_OWNED_BRANDS = 5;

// Phase 3: a signed-in person gives their website; we read it and suggest the
// brand's name, logo, colors and category (Base44's built-in AI fills what the
// page doesn't say). The caller becomes the owner. The brand stays "onboarding"
// until update_brand confirms the basics.
// If the site can't be opened we answer invalid_input (site_unreachable); the
// screen then asks for the name and calls again with { name }, which skips the fetch.
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getUser(req));
  const data = allowFields(input, ["website_url", "name"]);
  validate(data, { website_url: [required(), isString(), maxLength(300)], name: [isString(), maxLength(80)] });
  const website_url = normalizeWebsite(data.website_url);
  if (!website_url) {
    throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "website_url", message: "website_url must be a website address" }] });
  }
  const typedName = data.name?.replace(/\s+/g, " ").trim();
  if (data.name !== undefined && (!typedName || typedName.length < 2)) {
    throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "name", message: "name must be 2 to 80 characters" }] });
  }

  const db = caller.base44.asServiceRole.entities;
  await refuseSuspended(db, caller);
  const owned = await db.BrandMember.filter({ user_id: caller.user_id, role: "owner", status: "active" });
  if (owned.length >= MAX_OWNED_BRANDS) {
    throw new ApiError("invalid_state", `You can own up to ${MAX_OWNED_BRANDS} brands.`, { reason: "too_many_brands" });
  }
  await rateLimit(caller, { name: "create_brand", limit: 5, windowSeconds: 3600 });

  const tools = caller.base44.asServiceRole.integrations?.Core;
  let suggested = { name: typedName ?? null, logo_url: null, colors: {}, category: "other" };
  if (!typedName) {
    suggested = await suggestFromSite(website_url, {
      invokeLLM: tools?.InvokeLLM ? (args) => tools.InvokeLLM(args) : null,
      upload: tools?.UploadFile ? async (file) => (await tools.UploadFile({ file }))?.file_url ?? null : null,
    });
  }

  const name = suggested.name;
  const brand = await db.Brand.create({
    name,
    slug: await uniqueSlug(db, name),
    website_url,
    ...(suggested.logo_url ? { logo_url: suggested.logo_url } : {}),
    colors: suggested.colors,
    category: suggested.category,
    status: "onboarding",
    widget_key: randomKey(24),
    wallet_available_cents: 0,
    wallet_reserved_cents: 0,
  });
  await db.BrandMember.create({ brand_id: brand.id, user_id: caller.user_id, email: (caller.email ?? "").toLowerCase(), role: "owner", status: "active" });
  await db.AuditLog.create({ actor_user_id: caller.user_id, action: "brand.create", target_kind: "brand", target_id: brand.id, after: { name, website_url, suggested: !typedName } });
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
  return { brand: brandOut(brand, "owner"), suggested };
});
