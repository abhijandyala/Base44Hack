// The old marketplace screens look brands and creators up in MarketRecord, but a
// real account starts in the v1 tables (create_brand, save_creator_profile). The
// first time a real brand or creator id reaches a marketplace function and has no
// marketplace record yet, this creates one from the v1 row: public basics only,
// with every stat at zero and nothing verified. Phase 3 retires MarketRecord.
// Only active accounts are bridged, and the public reads re-check the v1 row every
// time (hideInactiveV1), so a later suspension hides an already-bridged record too.

import { getById, isRecordId } from "../access.ts";
import { DEMO_BRAND_IDS, DEMO_CREATOR_IDS } from "./guard.ts";

const BRAND_ID_FNS = new Set(["get_brand"]);
const CREATOR_ID_FNS = new Set(["get_creator", "apply_to_campaign", "submit_content"]);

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
    if (brand && !brand.is_demo && brand.status === "active") {
      db.brands.push({
        id: brand.id,
        name: brand.name,
        domain: hostOf(brand.website_url),
        description: brand.description ?? "",
        niches: brand.niches ?? [],
        logo_color: brand.colors?.primary ?? "#1269C1",
        is_verified: false,
        created_at: brand.created_date ?? new Date().toISOString(),
      });
    }
  }
  const creator_id = CREATOR_ID_FNS.has(name) ? input.creator_id : undefined;
  if (typeof creator_id === "string" && !DEMO_CREATOR_IDS.has(creator_id) && !db.creators.some((c) => c.id === creator_id)) {
    const profile = await getById(v1.CreatorProfile, creator_id);
    if (profile && !profile.is_demo && profile.status === "active") {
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

// The public reads (get_creator, get_brand, list_creators) answer only for real
// brands and creators whose v1 row is active right now. A suspended or still-
// onboarding account, or one whose v1 row is gone, is dropped from this request's db
// (in memory only: saveMarket writes what is in db and deletes nothing).
// Fixture (demo) ids are not record ids and stay as they are.
const PUBLIC_READS = { get_creator: "creators", list_creators: "creators", get_brand: "brands" };
const ID_CHUNK = 100;

export async function hideInactiveV1(name, db, base44, input = {}) {
  const collection = PUBLIC_READS[name];
  if (!collection) return;
  // get_creator and get_brand answer for one record: only that id is looked up.
  const one = name === "get_creator" ? input?.creator_id : name === "get_brand" ? input?.brand_id : undefined;
  const ids = [...new Set(db[collection].map((r) => r.id).filter((id) => isRecordId(id) && (one === undefined || id === one)))];
  if (ids.length === 0) return;
  const entity = collection === "creators" ? base44.asServiceRole.entities.CreatorProfile : base44.asServiceRole.entities.Brand;
  // Only the ids this db holds, a chunk at a time, never the whole table.
  const active = new Set();
  for (let i = 0; i < ids.length; i += ID_CHUNK) {
    const chunk = ids.slice(i, i + ID_CHUNK);
    for (const row of await entity.filter({ id: { $in: chunk } }, undefined, chunk.length)) {
      if (row.status === "active" && !row.is_demo) active.add(row.id);
    }
  }
  const checked = new Set(ids);
  db[collection] = db[collection].filter((r) => !checked.has(r.id) || active.has(r.id));
}
