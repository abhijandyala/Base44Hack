import { getById, getUser, isRecordId } from "../../shared/access.ts";
import { runMarket } from "../../shared/market/run.ts";
import { handle } from "../../shared/response.ts";
import { brandOut, marketProfile, memberOut, widgetOut } from "../../shared/v1/brand.ts";
import { randomKey } from "../../shared/v1/me.ts";
import { appUrlFrom } from "../../shared/v1/notify.ts";

// v1 (api-contract §2 Phase 3): a team member of a real brand gets
// { brand, members, widget }. brand also carries the marketplace profile
// (description, niches, domain) the old Settings form still edits.
// Anyone else — creators looking at a brand they message, demo brands, the
// public — gets the marketplace's public card { brand } exactly as before.
export default handle(async ({ req, input }) => {
  const brand_id = input?.brand_id;
  const caller = await getUser(req);
  // Signed out never gets the member view, whatever a BrandMember row holds.
  if (caller?.is_signed_in && isRecordId(brand_id)) {
    const db = caller.base44.asServiceRole.entities;
    const brand = await getById(db.Brand, brand_id);
    if (brand && !brand.is_demo && brand.status !== "suspended") {
      const [me] = await db.BrandMember.filter({ brand_id, user_id: caller.user_id, status: "active" });
      if (me) {
        const rows = await db.BrandMember.filter({ brand_id });
        const members = rows
          .filter((m) => m.status !== "removed")
          .sort((a, b) => (a.status === b.status ? 0 : a.status === "active" ? -1 : 1))
          .map(memberOut);
        // Brands made before widget keys existed get one the first time a teammate opens it.
        if (!brand.widget_key) {
          brand.widget_key = randomKey(24);
          await db.Brand.update(brand.id, { widget_key: brand.widget_key });
        }
        const profile = await marketProfile(db, brand_id);
        const domain = profile.domain ?? (() => {
          try {
            return new URL(brand.website_url).hostname.replace(/^www\./, "");
          } catch {
            return null;
          }
        })();
        return {
          brand: {
            ...brandOut(brand, me.role),
            id: brand.id,
            // Moved to the Brand row in Phase 3; older brands still have them on the market record.
            description: brand.description ?? profile.description,
            niches: brand.niches ?? profile.niches,
            domain,
            logo_color: brand.colors?.primary ?? "#1269C1",
            is_verified: false,
          },
          members,
          me: { member_id: me.id, role: me.role },
          widget: widgetOut(brand, appUrlFrom(req)),
        };
      }
    }
  }
  return runMarket("get_brand", req, input);
});
