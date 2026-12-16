// The old marketplace screens look brands and creators up in MarketRecord, but a
// real account starts in the v1 tables (create_brand, save_creator_profile). The
// first time a real brand or creator id reaches a marketplace function and has no
// marketplace record yet, this creates one from the v1 row: public basics only,
// with every stat at zero and nothing verified. Phase 3 retires MarketRecord.

import { getById } from "../access.ts";
import { DEMO_BRAND_IDS, DEMO_CREATOR_IDS } from "./guard.ts";

const BRAND_ID_FNS = new Set(["get_brand", "save_brand", "create_campaign", "get_brand_dashboard"]);
const CREATOR_ID_FNS = new Set(["get_creator", "save_creator", "get_creator_dashboard", "apply_to_campaign", "submit_content"]);

const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

export async function bridgeV1(name, input, db, base44) {
  const v1 = base44.asServiceRole.entities;
  const brand_id = BRAND_ID_FNS.has(name) ? input.brand_id : undefined;
  if (typeof brand_id === "string" && !DEMO_BRAND_IDS.has(brand_id) && !db.brands.some((b) => b.id === brand_id)) {
    const brand = await getById(v1.Brand, brand_id);
    if (brand && !brand.is_demo) {
      db.brands.push({
        id: brand.id,
        name: brand.name,
        domain: hostOf(brand.website_url),
        description: "",
        niches: [],
        logo_color: brand.colors?.primary ?? "#1269C1",
        is_verified: false,
        created_at: brand.created_date ?? new Date().toISOString(),
      });
    }
  }
  const creator_id = CREATOR_ID_FNS.has(name) ? input.creator_id : undefined;
  if (typeof creator_id === "string" && !DEMO_CREATOR_IDS.has(creator_id) && !db.creators.some((c) => c.id === creator_id)) {
    const profile = await getById(v1.CreatorProfile, creator_id);
    if (profile && !profile.is_demo) {
      db.creators.push({
        id: profile.id,
        name: profile.first_name ?? "",
        handle: "",
        location: profile.region ?? "",
        bio: "",
        avatar_color: "#1269C1",
        avatar_url: profile.photo_url ?? null,
        categories: [],
        content_types: [],
        platforms: [],
        stats: { views: 0, engagement_rate: 0, posts: 0, approved: 0, rejected: 0 },
        rating: { score: 0, count: 0 },
        tier: "new",
        is_verified: false,
        videos: [],
        joined_at: profile.created_date ?? new Date().toISOString(),
      });
    }
  }
}
