import { allowFields, getUser, requireBrandMember } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { brandOut, brandPatch, mirrorBrandToMarket } from "../../shared/v1/brand.ts";
import { callRailway } from "../../shared/railway.ts";
import { appIdFrom } from "../../shared/v1/ownership-proof.ts";
import { armNightly } from "../../shared/v1/discovery.ts";

// Brand admins edit the basics. The first successful save also finishes
// onboarding (status onboarding → active): it's the "confirm name, logo, colors" step.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["brand_id", "name", "logo_url", "colors", "category", "slug", "description", "niches"]);
  const { brand, member } = await requireBrandMember(caller, data.brand_id, "admin");
  await rateLimit(caller, { name: "update_brand", limit: 60, windowSeconds: 3600 });
  const { brand_id: _id, ...fields } = data;
  const patch = brandPatch(fields, { appId: appIdFrom(req), current: brand.logo_url });
  const db = caller.base44.asServiceRole.entities;
  if (patch.slug && patch.slug !== brand.slug) {
    const taken = await db.Brand.filter({ slug: patch.slug });
    if (taken.some((b) => b.id !== brand.id)) {
      throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "slug", message: "That address is taken" }] });
    }
  }
  if (brand.status === "onboarding") patch.status = "active";
  if (Object.keys(patch).length === 0) return { brand: brandOut(brand, member.role) };
  await db.Brand.update(brand.id, patch);
  const next = { ...brand, ...patch };
  await db.AuditLog.create({ actor_user_id: caller.user_id, action: "brand.update", target_kind: "brand", target_id: brand.id, after: patch });
  try {
    await mirrorBrandToMarket(db, next);
  } catch (error) {
    console.warn("update_brand: marketplace copy not updated", error?.message);
  }
  // Finishing setup starts the nightly question search (Phase 9).
  if (patch.status === "active") await armNightly(callRailway, next);
  return { brand: brandOut(next, member.role) };
});
