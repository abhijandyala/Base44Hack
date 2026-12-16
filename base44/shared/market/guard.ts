// Who may call each old marketplace function, and with which fields.
// runMarket calls authorize() before the handler: it checks the caller against the
// brand or creator the request is about, and returns only the allowlisted fields.
// Anything else the caller sent (verified flags, ratings, tiers, stats, ids,
// approval or money fields) never reaches the handler.
//
// Ids: real brands and creators are the v1 Brand and CreatorProfile ids (what
// get_me returns). Demo brands and creators are the fixture ids ("brand_lumen",
// "creator_maya"). Demo accounts are local sessions with no Base44 login, so:
//   - anyone may read demo records (they're fictional);
//   - only off the live app (staging, localhost against staging) may a signed-out
//     caller change them. On live, demo records are read-only except for admins.
// Real records need the signed-in brand member or the creator who owns the profile,
// admins included (there's no founder path into someone else's brand in v1).

import { requireBrandMember, requireCreator } from "../access.ts";
import { ApiError } from "../response.ts";
import { LIVE_APP_ID } from "../v1/demo-world.ts";
import * as fx from "./fixtures.ts";

export const DEMO_BRAND_IDS = new Set(fx.brands.map((b) => b.id));
export const DEMO_CREATOR_IDS = new Set(fx.creators.map((c) => c.id));

const bad = (field, message) => new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field, message }] });
const UNSAFE = new Set(["__proto__", "constructor", "prototype"]);

// ---------- field checks ----------
const isPlain = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const str = (max) => (v, f) => {
  if (typeof v !== "string" || v.length > max) throw bad(f, `${f} must be text, at most ${max} characters`);
  return v;
};
const id = str(64);
const oneOf = (values) => (v, f) => {
  if (!values.includes(v)) throw bad(f, `${f} must be one of ${values.join(", ")}`);
  return v;
};
const bool = (v, f) => {
  if (typeof v !== "boolean") throw bad(f, `${f} must be true or false`);
  return v;
};
const num = (min, max) => (v, f) => {
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) throw bad(f, `${f} must be a number from ${min} to ${max}`);
  return v;
};
const strList = (maxItems, maxLen) => (v, f) => {
  if (!Array.isArray(v) || v.length > maxItems || v.some((x) => typeof x !== "string" || x.length > maxLen)) throw bad(f, `${f} must be a list of at most ${maxItems} short texts`);
  return v;
};
const isoOrNull = (v, f) => {
  if (v === null) return null;
  if (typeof v !== "string" || v.length > 40 || Number.isNaN(Date.parse(v))) throw bad(f, `${f} must be a date`);
  return v;
};
const shape = (spec) => (v, f) => {
  if (!isPlain(v)) throw bad(f, `${f} must be an object`);
  return pick(v, spec, `${f}.`);
};
const listOf = (maxItems, spec) => (v, f) => {
  if (!Array.isArray(v) || v.length > maxItems) throw bad(f, `${f} must be a list of at most ${maxItems}`);
  return v.map((item, i) => {
    if (!isPlain(item)) throw bad(`${f}[${i}]`, "must be an object");
    return pick(item, spec, `${f}[${i}].`);
  });
};

// Keeps only the fields in spec that were sent, each checked. Unknown fields are dropped.
export function pick(input, spec, prefix = "") {
  const out = {};
  if (!isPlain(input)) return out;
  for (const [field, check] of Object.entries(spec)) {
    if (UNSAFE.has(field) || !Object.hasOwn(input, field) || input[field] === undefined) continue;
    out[field] = check(input[field], prefix + field);
  }
  return out;
}

const PLATFORM = oneOf(["tiktok", "instagram", "youtube", "facebook", "x", "linkedin"]);
const BRAND_FIELDS = { name: str(80), domain: str(120), description: str(1000), niches: strList(6, 40), logo_color: str(16) };
const CAMPAIGN_FIELDS = {
  title: str(120),
  description: str(4000),
  content_type: str(40),
  platforms: strList(6, 20),
  deliverables: listOf(6, { platform: PLATFORM, count: num(1, 20) }),
  shot_list: strList(12, 300),
  categories: strList(6, 40),
  requirements: shape({ min_followers: num(0, 100_000_000), locations: strList(20, 40), age_min: num(13, 99) }),
  rate: shape({ amount: num(0, 100_000), unit: oneOf(["video", "month"]), bonus_per_1k_views: num(0, 1000) }),
  starts_at: isoOrNull,
  ends_at: isoOrNull,
  spots: num(1, 500),
  cover_seed: str(64),
  status: oneOf(["draft", "active", "paused", "archived"]),
  is_on_marketplace: bool,
};
const CREATOR_FIELDS = {
  name: str(80),
  handle: str(40),
  location: str(80),
  age: num(13, 120),
  bio: str(1000),
  categories: strList(6, 40),
  content_types: strList(10, 40),
  platforms: listOf(6, { platform: PLATFORM, handle: str(40), followers: num(0, 1_000_000_000) }),
  avatar_color: str(16),
};

// ---------- who is calling ----------
export function marketContext(caller, req) {
  const appId = req?.headers?.get?.("Base44-App-Id") ?? null;
  return { caller, isLive: !appId || appId === LIVE_APP_ID };
}

const canWriteDemo = (ctx) => !ctx.isLive || ctx.caller.is_admin;

function requireId(value, field) {
  if (typeof value !== "string" || value.trim() === "" || value.length > 64) throw bad(field, `${field} is required`);
  return value;
}

// Read or change data of this brand. Returns the brand id.
export async function asBrand(ctx, brand_id, { write = false, field = "brand_id" } = {}) {
  requireId(brand_id, field);
  if (DEMO_BRAND_IDS.has(brand_id)) {
    if (write && !canWriteDemo(ctx)) throw new ApiError("forbidden", "Demo brands are read-only here.", { reason: "demo_read_only" });
    return brand_id;
  }
  await requireBrandMember(ctx.caller, brand_id);
  return brand_id;
}

// Read or change data of this creator. Returns the creator id.
export async function asCreator(ctx, creator_id, { write = false, field = "creator_id" } = {}) {
  requireId(creator_id, field);
  if (DEMO_CREATOR_IDS.has(creator_id)) {
    if (write && !canWriteDemo(ctx)) throw new ApiError("forbidden", "Demo creators are read-only here.", { reason: "demo_read_only" });
    return creator_id;
  }
  const profile = await requireCreator(ctx.caller, { allowOnboarding: true });
  if (profile.id !== creator_id) throw new ApiError("not_found", "We couldn't find that.");
  return creator_id;
}

const byId = (list, rid) => (typeof rid === "string" ? list.find((x) => x.id === rid) : undefined);
const notFound = (what) => new ApiError("not_found", `${what} not found.`);
const isListed = (c) => c && c.is_on_marketplace === true && c.status === "active";

// May this caller see this campaign? Listed ones are public; others need the brand.
async function canSeeCampaign(ctx, campaign) {
  if (isListed(campaign)) return true;
  try {
    await asBrand(ctx, campaign.brand_id);
    return true;
  } catch {
    return false;
  }
}

// ---------- one rule per function ----------
// Each returns the input the handler gets. `db` is the loaded marketplace.
export const RULES = {
  // Public reads
  async list_campaigns(input, db, ctx) {
    const safe = pick(input, { search: str(200), category: str(40), platform: str(20), content_type: str(40), brand_id: id, status: str(20), only_marketplace: bool });
    // Drafts, paused and archived campaigns are only for the brand's own team.
    if (safe.only_marketplace === false) {
      safe.brand_id = await asBrand(ctx, safe.brand_id);
    }
    return safe;
  },
  async get_campaign(input, db, ctx) {
    const safe = pick(input, { campaign_id: id, creator_id: id });
    const campaign = byId(db.campaigns, requireId(safe.campaign_id, "campaign_id"));
    if (!campaign || !(await canSeeCampaign(ctx, campaign))) throw new ApiError("not_found", "This campaign is no longer available.");
    // my_application only for the creator themself
    if (safe.creator_id !== undefined) safe.creator_id = await asCreator(ctx, safe.creator_id);
    return safe;
  },
  list_creators(input) {
    return pick(input, { search: str(200), category: str(40), platform: str(20) });
  },
  get_creator(input) {
    return { creator_id: requireId(pick(input, { creator_id: id }).creator_id, "creator_id") };
  },
  get_brand(input) {
    return { brand_id: requireId(pick(input, { brand_id: id }).brand_id, "brand_id") };
  },
  research_brand(input) {
    return pick(input, { domain: str(200) });
  },

  // Brand
  async save_brand(input, db, ctx) {
    const brand_id = await asBrand(ctx, input?.brand_id, { write: true });
    return { brand_id, ...pick(input, BRAND_FIELDS) };
  },
  async create_campaign(input, db, ctx) {
    const brand_id = await asBrand(ctx, input?.brand_id, { write: true });
    return { brand_id, ...pick(input, CAMPAIGN_FIELDS) };
  },
  async update_campaign(input, db, ctx) {
    const campaign = byId(db.campaigns, requireId(input?.campaign_id, "campaign_id"));
    if (!campaign) throw notFound("Campaign");
    await asBrand(ctx, campaign.brand_id, { write: true });
    return { campaign_id: campaign.id, ...pick(input, CAMPAIGN_FIELDS) };
  },
  async list_applications(input, db, ctx) {
    return scopedList(input, db, ctx, { fit: str(20) });
  },
  async list_submissions(input, db, ctx) {
    return scopedList(input, db, ctx, {});
  },
  async review_application(input, db, ctx) {
    const safe = pick(input, { application_id: id, action: oneOf(["accept", "reject"]) });
    const application = byId(db.applications, requireId(safe.application_id, "application_id"));
    const campaign = application && byId(db.campaigns, application.campaign_id);
    if (!campaign) throw notFound("Application");
    await asBrand(ctx, campaign.brand_id, { write: true });
    if (!safe.action) throw bad("action", "action is required");
    return safe;
  },
  async invite_creator(input, db, ctx) {
    const safe = pick(input, { campaign_id: id, creator_id: id });
    const campaign = byId(db.campaigns, requireId(safe.campaign_id, "campaign_id"));
    if (!campaign) throw notFound("Campaign");
    await asBrand(ctx, campaign.brand_id, { write: true });
    if (!byId(db.creators, requireId(safe.creator_id, "creator_id"))) throw notFound("Creator");
    return safe;
  },
  async review_submission(input, db, ctx) {
    const safe = pick(input, { submission_id: id, action: oneOf(["approve", "request_changes"]), feedback: str(2000) });
    const submission = byId(db.submissions, requireId(safe.submission_id, "submission_id"));
    const campaign = submission && byId(db.campaigns, submission.campaign_id);
    if (!campaign) throw notFound("Submission");
    await asBrand(ctx, campaign.brand_id, { write: true });
    if (!safe.action) throw bad("action", "action is required");
    return safe;
  },
  async get_brand_dashboard(input, db, ctx) {
    return { brand_id: await asBrand(ctx, input?.brand_id) };
  },

  // Creator
  async save_creator(input, db, ctx) {
    const creator_id = await asCreator(ctx, input?.creator_id, { write: true });
    return { creator_id, ...pick(input, CREATOR_FIELDS) };
  },
  async apply_to_campaign(input, db, ctx) {
    const safe = pick(input, { campaign_id: id, creator_id: id, pitch: str(1000) });
    safe.creator_id = await asCreator(ctx, safe.creator_id, { write: true });
    const campaign = byId(db.campaigns, requireId(safe.campaign_id, "campaign_id"));
    const invited = db.applications.some((a) => a.campaign_id === safe.campaign_id && a.creator_id === safe.creator_id && a.status === "invited");
    if (!campaign || (!isListed(campaign) && !invited)) throw new ApiError("not_found", "This campaign is no longer available.");
    return safe;
  },
  async submit_content(input, db, ctx) {
    const safe = pick(input, { campaign_id: id, creator_id: id, video_ref: id, caption: str(2000), platform: PLATFORM });
    safe.creator_id = await asCreator(ctx, safe.creator_id, { write: true });
    requireId(safe.campaign_id, "campaign_id");
    if (safe.video_ref !== undefined) {
      const video = byId(db.videos, safe.video_ref);
      // The video must be one this caller uploaded (demo uploads belong to demo creators).
      const mine = video && (DEMO_CREATOR_IDS.has(safe.creator_id) ? video.owner === "demo" : video.owner === ctx.caller.user_id);
      if (!mine) throw bad("video_ref", "Upload your video first.");
    }
    return safe;
  },
  async get_creator_dashboard(input, db, ctx) {
    return { creator_id: await asCreator(ctx, input?.creator_id) };
  },

  // Messages
  async list_conversations(input, db, ctx) {
    const safe = pick(input, { role: oneOf(["brand", "creator"]), brand_id: id, creator_id: id });
    if (safe.role === "brand") return { role: "brand", brand_id: await asBrand(ctx, safe.brand_id) };
    if (safe.role === "creator") return { role: "creator", creator_id: await asCreator(ctx, safe.creator_id) };
    throw bad("role", "role is required");
  },
  async list_messages(input, db, ctx) {
    const safe = pick(input, { conversation_id: id, role: oneOf(["brand", "creator"]) });
    const conversation = byId(db.conversations, requireId(safe.conversation_id, "conversation_id"));
    if (!conversation) throw notFound("Conversation");
    if (!safe.role) throw bad("role", "role is required");
    await (safe.role === "brand" ? asBrand(ctx, conversation.brand_id) : asCreator(ctx, conversation.creator_id));
    // Opening a thread marks it read, which is a change: only where the caller may write.
    const party = safe.role === "brand" ? conversation.brand_id : conversation.creator_id;
    const demo = DEMO_BRAND_IDS.has(party) || DEMO_CREATOR_IDS.has(party);
    return { conversation_id: conversation.id, role: !demo || canWriteDemo(ctx) ? safe.role : undefined };
  },
  async send_message(input, db, ctx) {
    const safe = pick(input, { conversation_id: id, brand_id: id, creator_id: id, campaign_id: id, sender_role: oneOf(["brand", "creator"]), body: str(4000) });
    if (!safe.sender_role) throw bad("sender_role", "sender_role is required");
    const conversation = safe.conversation_id !== undefined ? byId(db.conversations, safe.conversation_id) : null;
    if (safe.conversation_id !== undefined && !conversation) throw notFound("Conversation");
    const brand_id = conversation?.brand_id ?? safe.brand_id;
    const creator_id = conversation?.creator_id ?? safe.creator_id;
    if (safe.sender_role === "brand") await asBrand(ctx, brand_id, { write: true });
    else await asCreator(ctx, creator_id, { write: true });
    if (!conversation) {
      // A new thread: the other side must exist, and a creator may only write to a
      // brand they've applied to or been invited by.
      if (!byId(db.creators, creator_id)) throw notFound("Creator");
      if (safe.sender_role === "creator") {
        const theirCampaigns = new Set(db.campaigns.filter((c) => c.brand_id === brand_id).map((c) => c.id));
        if (!db.applications.some((a) => a.creator_id === creator_id && theirCampaigns.has(a.campaign_id))) {
          throw new ApiError("forbidden", "You can message a brand once you've applied to one of its jobs.", { reason: "no_application" });
        }
      }
      if (safe.campaign_id !== undefined) {
        const campaign = byId(db.campaigns, safe.campaign_id);
        if (!campaign || campaign.brand_id !== brand_id) throw notFound("Campaign");
      }
    }
    return conversation ? { conversation_id: conversation.id, sender_role: safe.sender_role, body: safe.body } : { brand_id, creator_id, campaign_id: safe.campaign_id, sender_role: safe.sender_role, body: safe.body };
  },
};

// Applications and submissions are listed for one brand (its team), one creator
// (themself) or one campaign (the brand's team).
async function scopedList(input, db, ctx, extra) {
  const safe = pick(input, { brand_id: id, creator_id: id, campaign_id: id, status: str(30), ...extra });
  if (safe.brand_id !== undefined) {
    await asBrand(ctx, safe.brand_id);
    if (safe.campaign_id !== undefined && byId(db.campaigns, safe.campaign_id)?.brand_id !== safe.brand_id) throw notFound("Campaign");
    return safe; // a creator_id here only narrows the brand's own list
  }
  if (safe.creator_id !== undefined) {
    await asCreator(ctx, safe.creator_id);
    return safe;
  }
  if (safe.campaign_id !== undefined) {
    const campaign = byId(db.campaigns, safe.campaign_id);
    if (!campaign) throw notFound("Campaign");
    await asBrand(ctx, campaign.brand_id);
    return safe;
  }
  throw bad("brand_id", "brand_id, creator_id or campaign_id is required");
}

export async function authorize(name, input, db, ctx) {
  const rule = RULES[name];
  if (!rule) throw new ApiError("not_found", `Unknown marketplace function ${name}.`);
  return await rule(isPlain(input) ? input : {}, db, ctx);
}
