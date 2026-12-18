// The brand a brand page reads: a member's own brand, or, for the demo brand ids
// (brand_trailhead…) on localhost and staging only, the seeded demo brand (read-only).
import { requireBrandMember } from "../access.ts";
import { DEMO_BRAND_IDS, marketContext } from "../market/guard.ts";
import { ApiError } from "../response.ts";

export async function brandForRead(caller, req, brand_id) {
  if (typeof brand_id === "string" && DEMO_BRAND_IDS.has(brand_id)) {
    if (marketContext(caller, req).isLive) throw new ApiError("not_found", "That brand doesn't exist.");
    const [brand] = await caller.base44.asServiceRole.entities.Brand.filter({ slug: `demo-${brand_id.replace(/^brand_/, "")}`, is_demo: true });
    if (!brand) throw new ApiError("not_found", "That brand doesn't exist.");
    return { brand, demo: true };
  }
  const { brand } = await requireBrandMember(caller, brand_id);
  return { brand, demo: false };
}
