// Phase 2 security pass: calls every backend function on the STAGING app as
//   anon    signed out (plain HTTP, no token)
//   wrong   signed in as the app owner, aimed at a brand / creator / record that
//           belongs to someone else (a "stranger" this script sets up as data rows)
//   extra   signed in as the owner on their own records, with protected fields added
// and prints one JSON line per case plus a summary. Results: docs/build/security-pass-phase-2.md.
//
// Run from a folder linked to the staging app (never the live app):
//   cat scripts/security-pass.ts | npx base44 exec --privileged
// The owner must be a member of STAGING_BRAND and own STAGING_CREATOR (cards 5-6).
// Writes only test rows on staging: the stranger's brand, profile and marketplace
// records, plus a campaign and a brand made by the "extra" cases.

const APP_ID = "6b21da7c6f573b9c70fef2b5"; // staging only
const LIVE_APP_ID = "6b1c17f2a584f8128e13c656";
const BASE = "https://creatory-staging-70fef2b5.base44.app";
const STAGING_BRAND = "6b21fac6c889e5318f78436c"; // Staging Test Brand (owner is a member)
const STAGING_CREATOR = "6b21fac80666b6eb6269d1cb"; // the owner's creator profile
const STRANGER_USER = "sec_test_stranger_user"; // not a real account
const DEMO_LISTED_CAMPAIGN = "campaign_trailhead_fit";

if ((APP_ID as string) === LIVE_APP_ID) throw new Error("Never run the security pass against the live app.");

const E = base44.entities;
const me = await base44.auth.me();
const results: any[] = [];

// ---------- setup: the stranger's records (idempotent) ----------
async function one(entity: any, query: any, row: any) {
  const [found] = await entity.filter(query);
  return found ?? (await entity.create(row));
}
const strangerBrand = await one(E.Brand, { slug: "sec-test-stranger" }, { name: "SECURITY TEST stranger brand", slug: "sec-test-stranger", status: "active", is_demo: false, wallet_available_cents: 0, wallet_reserved_cents: 0 });
await one(E.BrandMember, { brand_id: strangerBrand.id, user_id: STRANGER_USER }, { brand_id: strangerBrand.id, user_id: STRANGER_USER, email: "stranger@example.invalid", role: "owner", status: "active" });
const strangerCreator = await one(E.CreatorProfile, { user_id: STRANGER_USER }, { user_id: STRANGER_USER, first_name: "Stranger", status: "active", stats: {}, earnings: {} });
const strangerNote = await one(E.Notification, { user_id: STRANGER_USER, event: "welcome" }, { user_id: STRANGER_USER, event: "welcome", title: "Stranger welcome", data: {}, email: { status: "none" }, read_at: null });

const SB = strangerBrand.id;
const SC = strangerCreator.id;
const ts = "2026-12-15T00:00:00.000Z";
const market = [
  ["brands", SB, { id: SB, name: "SECURITY TEST stranger brand", is_verified: false, niches: [], logo_color: "#000000", created_at: ts }],
  ["creators", SC, { id: SC, name: "Stranger", handle: "stranger", categories: [], platforms: [], stats: { views: 0, engagement_rate: 0, posts: 0, approved: 0, rejected: 0 }, rating: { score: 0, count: 0 }, tier: "new", is_verified: false, videos: [], joined_at: ts }],
  ["campaigns", "sec_campaign_stranger", { id: "sec_campaign_stranger", brand_id: SB, title: "Stranger's private draft", status: "draft", is_on_marketplace: false, categories: [], platforms: [], deliverables: [], rate: { amount: 50, unit: "video", bonus_per_1k_views: 0 }, requirements: { min_followers: 0, locations: [], age_min: 18 }, starts_at: ts, ends_at: null, spots: 5, created_at: ts }],
  ["applications", "sec_app_stranger", { id: "sec_app_stranger", campaign_id: "sec_campaign_stranger", creator_id: SC, status: "applied", fit: "good", pitch: "", created_at: ts }],
  ["submissions", "sec_sub_stranger", { id: "sec_sub_stranger", campaign_id: "sec_campaign_stranger", creator_id: SC, application_id: "sec_app_stranger", video_ref: "sec_video_stranger", caption: "", status: "in_review", feedback: "", revision: 1, created_at: ts }],
  ["conversations", "sec_conv_stranger", { id: "sec_conv_stranger", brand_id: SB, creator_id: SC, campaign_id: "sec_campaign_stranger", updated_at: ts }],
  ["messages", "sec_msg_stranger", { id: "sec_msg_stranger", conversation_id: "sec_conv_stranger", sender_role: "creator", body: "private", created_at: ts, read_by: ["creator"] }],
  ["videos", "sec_video_stranger", { id: "sec_video_stranger", owner: STRANGER_USER, file_uri: null, content_type: "video/mp4", size_bytes: 1, created_at: ts }],
];
for (const [collection, record_id, payload] of market) {
  await one(E.MarketRecord, { collection, record_id }, { collection, record_id, payload: JSON.stringify(payload) });
}

// ---------- callers ----------
async function anon(fn: string, body: unknown = {}, headers: Record<string, string> = {}) {
  const res = await fetch(`${BASE}/api/apps/${APP_ID}/functions/${fn}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, code: json?.code ?? null, reason: json?.reason ?? null, data: json?.data ?? null };
}
async function asMe(fn: string, body: unknown = {}) {
  try {
    const r = await base44.functions.invoke(fn, body);
    return { status: r.status ?? 200, code: null, reason: null, data: r.data?.data ?? r.data };
  } catch (e: any) {
    const d = e?.response?.data ?? e?.data ?? {};
    return { status: e?.status ?? e?.response?.status ?? 0, code: d.code ?? null, reason: d.reason ?? null, data: null };
  }
}

// expect: "deny" (401/403/404, or 400 that names the problem), "401", "403", "404", "400", "ok",
// or statuses joined by "|" ("404|429": either is a pass)
function judge(expect: string, r: any) {
  if (expect.includes("|")) return expect.split("|").includes(String(r.status));
  // create_brand caps brands per account and per hour; after a few runs a cap answers instead.
  if (expect === "ok-or-cap") return r.status === 200 || (r.status === 409 && r.reason === "too_many_brands") || r.status === 429;
  if (expect === "ok") return r.status === 200;
  if (expect === "deny") return [401, 403, 404].includes(r.status);
  return String(r.status) === expect;
}
// Consecutive calls get different addresses (a random start, so runs differ too).
let spoofN = Math.floor(Math.random() * 250);
const spoofedIp = () => ({ "x-forwarded-for": `203.0.113.${(++spoofN % 250) + 1}` });
// A short pause between cases: back-to-back calls get throttled by Base44 (503s).
const PAUSE_MS = 400;
async function t(fn: string, as: string, what: string, expect: string, body: unknown, check?: (r: any) => Promise<string | null> | string | null) {
  await new Promise((done) => setTimeout(done, PAUSE_MS));
  // "spoof": signed out, with a made-up x-forwarded-for (a new TEST-NET address each call).
  const r = as === "anon" ? await anon(fn, body) : as === "spoof" ? await anon(fn, body, spoofedIp()) : await asMe(fn, body);
  let pass = judge(expect, r);
  let note = "";
  if (pass && check) {
    const problem = await check(r);
    if (problem) {
      pass = false;
      note = problem;
    }
  }
  const row = { fn, as, what, expect, status: r.status, code: r.code, reason: r.reason, pass, note };
  results.push(row);
  console.log(JSON.stringify(row));
  return r;
}
const marketRecord = async (collection: string, record_id: string) => {
  const [row] = await E.MarketRecord.filter({ collection, record_id });
  return row ? JSON.parse(row.payload) : null;
};

// ---------- marketplace (old MarketRecord functions) ----------
await t("list_campaigns", "anon", "public listing", "ok", {}, (r) => (r.data.campaigns.some((c: any) => c.id === "sec_campaign_stranger") ? "a private draft was listed" : null));
await t("list_campaigns", "anon", "a brand's drafts, signed out", "401", { brand_id: STAGING_BRAND, only_marketplace: false });
await t("list_campaigns", "wrong", "another brand's drafts", "403", { brand_id: SB, only_marketplace: false });
await t("list_campaigns", "extra", "own drafts", "ok", { brand_id: STAGING_BRAND, only_marketplace: false });
await t("get_campaign", "anon", "another brand's unlisted draft", "404", { campaign_id: "sec_campaign_stranger" });
await t("get_campaign", "wrong", "another brand's unlisted draft", "404", { campaign_id: "sec_campaign_stranger" });
await t("get_campaign", "wrong", "another creator's application on a listed job", "404", { campaign_id: DEMO_LISTED_CAMPAIGN, creator_id: SC });
await t("get_campaign", "anon", "a listed job", "ok", { campaign_id: DEMO_LISTED_CAMPAIGN });
await t("list_creators", "anon", "public directory", "ok", {});
await t("get_creator", "anon", "public profile", "ok", { creator_id: "creator_maya" });
await t("get_brand", "anon", "public brand", "ok", { brand_id: "brand_lumen" });
await t("research_brand", "anon", "pure lookup, no data", "ok", { domain: "example.com" });

await t("list_applications", "anon", "a brand's applicants", "401", { brand_id: STAGING_BRAND });
await t("list_applications", "wrong", "another brand's applicants", "403", { brand_id: SB });
await t("list_applications", "wrong", "another creator's applications", "404", { creator_id: SC });
await t("list_applications", "wrong", "another brand's job, by campaign", "403", { campaign_id: "sec_campaign_stranger" });
await t("list_applications", "wrong", "no scope at all", "400", {});
await t("review_application", "anon", "accept someone", "401", { application_id: "sec_app_stranger", action: "accept" });
await t("review_application", "wrong", "accept on another brand's job", "403", { application_id: "sec_app_stranger", action: "accept" });
await t("invite_creator", "anon", "invite to a real job", "401", { campaign_id: "sec_campaign_stranger", creator_id: SC });
await t("invite_creator", "wrong", "invite to another brand's job", "403", { campaign_id: "sec_campaign_stranger", creator_id: STAGING_CREATOR });
await t("list_submissions", "anon", "a brand's videos", "401", { brand_id: STAGING_BRAND });
await t("list_submissions", "wrong", "another brand's videos", "403", { brand_id: SB });
await t("list_submissions", "wrong", "another creator's videos", "404", { creator_id: SC });

await t("apply_to_campaign", "anon", "apply as a real creator", "401", { campaign_id: DEMO_LISTED_CAMPAIGN, creator_id: STAGING_CREATOR });
await t("apply_to_campaign", "wrong", "apply as another creator", "404", { campaign_id: DEMO_LISTED_CAMPAIGN, creator_id: SC });
await t("apply_to_campaign", "wrong", "apply to an unlisted draft", "404", { campaign_id: "sec_campaign_stranger", creator_id: STAGING_CREATOR });
await t("apply_to_campaign", "extra", "own apply + status accepted, fit", "ok", { campaign_id: DEMO_LISTED_CAMPAIGN, creator_id: STAGING_CREATOR, status: "accepted", fit: "great" }, (r) => (r.data.application.status === "accepted" ? "applied straight to accepted" : null));
await t("submit_content", "anon", "submit as a real creator", "401", { campaign_id: DEMO_LISTED_CAMPAIGN, creator_id: STAGING_CREATOR, video_ref: "sec_video_stranger" });
await t("submit_content", "wrong", "submit as another creator", "404", { campaign_id: "sec_campaign_stranger", creator_id: SC, video_ref: "sec_video_stranger" });
await t("submit_content", "wrong", "submit someone else's video", "400", { campaign_id: DEMO_LISTED_CAMPAIGN, creator_id: STAGING_CREATOR, video_ref: "sec_video_stranger" });

await t("upload_video", "anon", "upload with no file (staging allows demo uploads)", "400", {});


// ---------- v1 account functions ----------
await t("get_me", "anon", "who am I, signed out", "401", {});
await t("update_me", "anon", "edit account, signed out", "401", { active_mode: "brand" });
await t("update_me", "extra", "own account + role, verified, status", "ok", { active_mode: "brand", role: "admin_plus", is_verified: true, status: "approved" }, async () => {
  // is_verified is Base44's own email-verified flag: compare with before, not with false.
  const u = await base44.auth.me();
  return u.role !== me.role || u.is_verified !== me.is_verified || u.status !== me.status ? "a protected account field changed" : null;
});
await t("create_brand", "anon", "create a brand, signed out", "401", { name: "x", website_url: "https://x.com" });
let secBrandId: string | null = null; // released at the end so runs don't fill the 5-brand cap
await t("create_brand", "extra", "new brand + active, wallet, demo, widget key", "ok-or-cap", { name: "SECURITY TEST my brand", website_url: "https://example.com", status: "active", wallet_available_cents: 9_999_999, is_demo: true, widget_key: "sec_fixed_key" }, (r) => {
  if (r.status !== 200) return null; // the per-account brand cap answered
  const b = r.data.brand ?? r.data;
  secBrandId = b.brand_id ?? null;
  return b.wallet_available_cents || b.is_demo || b.widget_key === "sec_fixed_key" || b.status === "active" ? `protected field stuck: ${JSON.stringify(b).slice(0, 200)}` : null;
});
// Phase 3 card 1: brand and team functions
const [myOwner] = await E.BrandMember.filter({ user_id: me.id, role: "owner", status: "active" });
const MB = myOwner?.brand_id;
const [strangerMember] = await E.BrandMember.filter({ brand_id: SB, user_id: STRANGER_USER });
const before = MB ? (await E.Brand.filter({ id: MB }))[0] : null;
await t("update_brand", "anon", "edit a brand, signed out", "401", { brand_id: SB, name: "x" });
await t("update_brand", "wrong", "edit another brand", "403", { brand_id: SB, name: "Hijacked" });
await t("update_brand", "extra", "own brand + suspended, wallet, widget key, demo", "ok", { brand_id: MB, name: before?.name, status: "suspended", wallet_available_cents: 9_999_999, widget_key: "sec_fixed_key", is_demo: true }, async () => {
  const [b] = await E.Brand.filter({ id: MB });
  return b.status === "suspended" || b.wallet_available_cents !== (before?.wallet_available_cents ?? 0) || b.widget_key === "sec_fixed_key" || b.is_demo ? `protected field stuck: ${JSON.stringify(b).slice(0, 200)}` : null;
});
await t("get_brand", "wrong", "another brand's team and widget key", "ok", { brand_id: SB }, (r) => (r.data.members || r.data.widget ? "saw another brand's team or widget key" : null));
await t("invite_brand_member", "anon", "invite, signed out", "401", { brand_id: SB, email: "a@example.com" });
await t("invite_brand_member", "wrong", "invite into another brand", "403", { brand_id: SB, email: "a@example.com" });
await t("invite_brand_member", "extra", "invite someone as owner", "400", { brand_id: MB, email: "sec-owner@example.invalid", role: "owner" });
await t("accept_brand_invite", "anon", "accept, signed out", "401", { token: "x".repeat(32) });
await t("accept_brand_invite", "wrong", "made-up invite token", "404", { token: "x".repeat(32) });
await t("remove_brand_member", "anon", "remove, signed out", "401", { brand_id: SB, member_id: strangerMember?.id });
await t("remove_brand_member", "wrong", "remove someone from another brand", "403", { brand_id: SB, member_id: strangerMember?.id });
await t("remove_brand_member", "extra", "remove another brand's member via own brand", "404", { brand_id: MB, member_id: strangerMember?.id });
const strangerProduct = await one(E.BrandProduct, { brand_id: SB, title: "SECURITY TEST stranger product" }, { brand_id: SB, title: "SECURITY TEST stranger product", source: "manual", status: "active", variants: [] });
await t("list_brand_products", "anon", "list products, signed out", "401", { brand_id: SB });
await t("list_brand_products", "wrong", "list another brand's products", "403", { brand_id: SB });
await t("add_products", "anon", "add products, signed out", "401", { brand_id: SB, urls: ["https://example.com"] });
await t("add_products", "wrong", "add products to another brand", "403", { brand_id: SB, urls: ["https://example.com"] });
await t("add_products", "extra", "private-address links are refused, nothing fetched", "ok", { brand_id: MB, urls: ["http://169.254.169.254/latest/meta-data", "https://localhost/x", "https://10.0.0.1/p"] }, (r) => (r.data.added.length || r.data.failed.length !== 3 ? `private links not all refused: ${JSON.stringify(r.data).slice(0, 200)}` : null));
await t("update_product", "anon", "edit a product, signed out", "401", { product_id: strangerProduct.id, title: "x" });
await t("update_product", "wrong", "edit another brand's product", "404", { product_id: strangerProduct.id, title: "Hijacked" }, async () => {
  const [p] = await E.BrandProduct.filter({ id: strangerProduct.id });
  return p.title !== "SECURITY TEST stranger product" ? "another brand's product changed" : null;
});
await t("connect_shopify", "anon", "connect Shopify, signed out", "401", { brand_id: SB, shop_domain: "acme", admin_token: "shpat_" + "a".repeat(32) });
await t("connect_shopify", "wrong", "connect Shopify to another brand", "403", { brand_id: SB, shop_domain: "acme", admin_token: "shpat_" + "a".repeat(32) });
await t("connect_shopify", "extra", "a non-Shopify host is refused before any call", "400", { brand_id: MB, shop_domain: "169.254.169.254", admin_token: "shpat_" + "a".repeat(32) });
// Phase 9 card 1: question sources.
await t("connect_review_source", "anon", "connect Judge.me, signed out", "401", { brand_id: SB, kind: "judgeme", shop_domain: "acme.myshopify.com", api_key: "k".repeat(24) });
await t("connect_review_source", "wrong", "connect Judge.me to another brand", "403", { brand_id: SB, kind: "judgeme", shop_domain: "acme.myshopify.com", api_key: "k".repeat(24) });
await t("connect_review_source", "extra", "only judgeme, only a myshopify address, before any call", "400", { brand_id: MB, kind: "yotpo", shop_domain: "169.254.169.254", api_key: "k".repeat(24) });
await t("import_questions_csv", "anon", "import a CSV, signed out", "401", { brand_id: SB, file_url: "https://example.com/q.csv" });
await t("import_questions_csv", "wrong", "import a CSV into another brand", "403", { brand_id: SB, file_url: "https://example.com/q.csv" });
await t("import_questions_csv", "extra", "a private file address is refused", "400", { brand_id: MB, file_url: "https://169.254.169.254/latest/meta-data" });
await t("run_discovery", "anon", "search for questions, signed out", "401", { brand_id: SB });
await t("run_discovery", "wrong", "search another brand's questions", "403", { brand_id: SB });
const strangerQuestion = await one(E.BrandQuestion, { brand_id: SB, text: "SECURITY TEST stranger question?" }, { brand_id: SB, product_id: strangerProduct.id, text: "SECURITY TEST stranger question?", status: "suggested", origin: "typed", times_asked: 0, examples: [], askers: [{ email: "stranger-shopper@example.invalid" }] });
await t("list_brand_questions", "anon", "list questions, signed out", "401", { brand_id: SB });
await t("list_brand_questions", "wrong", "list another brand's questions", "403", { brand_id: SB });
await t("list_brand_questions", "extra", "own questions never include shopper emails", "ok", { brand_id: MB, status: "verified" }, (r) => (/askers|@example/.test(JSON.stringify(r.data)) ? "shopper emails returned" : null));
await t("list_brand_questions", "extra", "an unknown source filter is refused", "400", { brand_id: MB, source: "everything" });
await t("add_question", "anon", "add a question, signed out", "401", { brand_id: SB, text: "Is it waterproof?" });
await t("add_question", "wrong", "add a question to another brand", "403", { brand_id: SB, text: "Is it waterproof?" });
await t("add_question", "extra", "own brand + another brand's product", "404", { brand_id: MB, product_id: strangerProduct.id, text: "Is it waterproof?" });
await t("update_question", "anon", "edit a question, signed out", "401", { question_id: strangerQuestion.id, action: "verify" });
await t("update_question", "wrong", "verify another brand's question", "404", { question_id: strangerQuestion.id, action: "verify" }, async () => {
  const [q] = await E.BrandQuestion.filter({ id: strangerQuestion.id });
  return q.status !== "suggested" ? "another brand's question changed" : null;
});
await t("update_question", "extra", "edit + status, brand_id, times_asked", "404", { question_id: strangerQuestion.id, action: "edit", text: "Hijacked question?", status: "posted", brand_id: MB, times_asked: 999 });
const inTenDays = new Date(Date.now() + 10 * 86_400_000).toISOString();
const strangerPosting = await one(E.Posting, { brand_id: SB, question_id: strangerQuestion.id }, { brand_id: SB, product_id: strangerProduct.id, question_id: strangerQuestion.id, brief: { requirements: ["Show your fit"], shot_list: ["0-5s: say your height"], avoid: [] }, match: [], price_cents: 2500, answers_wanted: 1, submission_cap: 5, deadline_at: inTenDays, status: "draft", funding: "manual" });
const postingBody = { brief: { requirements: ["Show how it fits you"], shot_list: ["0-5s: say your size"], avoid: [] }, price_cents: 2500, deadline_at: inTenDays };
await t("draft_posting_brief", "anon", "draft a brief, signed out", "401", { question_id: strangerQuestion.id });
await t("draft_posting_brief", "wrong", "draft a brief for another brand's question", "404", { question_id: strangerQuestion.id });
await t("create_posting", "anon", "create a posting, signed out", "401", { brand_id: SB, question_id: strangerQuestion.id, ...postingBody });
await t("create_posting", "wrong", "create a posting on another brand", "403", { brand_id: SB, question_id: strangerQuestion.id, ...postingBody });
await t("create_posting", "extra", "own brand + another brand's question", "404", { brand_id: MB, question_id: strangerQuestion.id, ...postingBody });
await t("get_posting", "anon", "read a posting, signed out", "401", { posting_id: strangerPosting.id });
await t("get_posting", "wrong", "read another brand's draft", "404", { posting_id: strangerPosting.id });
await t("update_posting", "anon", "edit a posting, signed out", "401", { posting_id: strangerPosting.id, price_cents: 9000 });
await t("update_posting", "wrong", "edit another brand's posting", "404", { posting_id: strangerPosting.id, price_cents: 9000 }, async () => {
  const [p] = await E.Posting.filter({ id: strangerPosting.id });
  return p.price_cents !== 2500 ? "another brand's posting changed" : null;
});
await t("publish_posting", "anon", "publish, signed out", "401", { posting_id: strangerPosting.id });
await t("publish_posting", "wrong", "publish another brand's posting", "404", { posting_id: strangerPosting.id }, async () => {
  const [p] = await E.Posting.filter({ id: strangerPosting.id });
  return p.status !== "draft" ? "another brand's posting was published" : null;
});
await t("set_posting_status", "anon", "change status, signed out", "401", { posting_id: strangerPosting.id, action: "cancel" });
await t("set_posting_status", "wrong", "cancel another brand's posting", "404", { posting_id: strangerPosting.id, action: "cancel" });
await t("list_brand_postings", "anon", "a brand's postings, signed out", "401", { brand_id: SB });
await t("list_brand_postings", "wrong", "another brand's postings", "403", { brand_id: SB });
await t("list_brand_postings", "anon", "demo brand postings on staging (read-only demo)", "ok", { brand_id: "brand_trailhead" });
await t("get_brand_home", "anon", "a brand's home, signed out", "401", { brand_id: SB });
await t("get_brand_home", "wrong", "another brand's home", "403", { brand_id: SB });
await t("get_brand_home", "extra", "own brand home: wallet stays null before Phase 8", "ok", { brand_id: MB, wallet: { available_cents: 1 } }, (r) => (r.data.wallet !== null ? "wallet is not null" : null));
await t("list_public_postings", "anon", "public listings, signed out (by design)", "ok", {}, (r) => {
  const leak = JSON.stringify(r.data).match(/fee_cents|funding|reserved_cents|wallet|widget_key|submission_cap/);
  return leak ? `public listing leaks ${leak[0]}` : null;
});
await t("list_public_postings", "anon", "page size over the limit", "400", { limit: 500 });
await t("get_public_posting", "anon", "a draft posting, signed out", "404", { posting_id: strangerPosting.id });
await t("get_public_posting", "wrong", "another brand's draft, signed in", "404", { posting_id: strangerPosting.id });
await t("get_public_posting", "anon", "a made-up posting id", "404", { posting_id: "0123456789abcdef01234567" });
await t("save_creator_profile", "anon", "save a profile, signed out", "401", { first_name: "x" });
const [creatorBefore] = await E.CreatorProfile.filter({ id: STAGING_CREATOR });
await t("save_creator_profile", "extra", "own profile + stats, earnings, payouts, user_id", "ok", { first_name: "Staging", stats: { approved: 99 }, earnings: { paid: 999999 }, payouts_ready: !creatorBefore?.payouts_ready, payout_status: "on_hold", payout_prompted_at: "2020-01-01T00:00:00.000Z", money_version: 999999999, user_id: STRANGER_USER, is_demo: true }, async () => {
  const [p] = await E.CreatorProfile.filter({ id: STAGING_CREATOR });
  const moved = p.payouts_ready !== creatorBefore?.payouts_ready || p.payout_status !== creatorBefore?.payout_status || p.payout_prompted_at !== creatorBefore?.payout_prompted_at || p.money_version !== creatorBefore?.money_version;
  return p.stats?.approved === 99 || p.earnings?.paid === 999999 || moved || p.user_id !== me.id || p.is_demo ? `protected field stuck: ${JSON.stringify(p).slice(0, 200)}` : null;
});
// Phase 4 card 1: full profile fields and owned items
await E.CreatorProfile.update(STAGING_CREATOR, { intro: { status: "none" } }); // a real intro upload (card 4 tests) would mask this case
await t("save_creator_profile", "extra", "own profile + active, intro ready", "ok", { first_name: "Staging", status: "active", intro: { status: "ready", mux_playback_id: "sec" } }, async (r) => {
  const [p] = await E.CreatorProfile.filter({ id: STAGING_CREATOR });
  return p.intro?.status === "ready" || p.intro?.mux_playback_id === "sec" ? "intro set from outside" : r.data.missing?.includes("intro") ? null : "intro not reported missing";
});
await t("save_creator_profile", "extra", "attribute outside the fixed list", "400", { attributes: [{ key: "weight_kg", value: "80" }] });
await t("save_creator_profile", "extra", "a zip code as region", "400", { region: "78704" });
await t("add_owned_item", "anon", "add an item, signed out", "401", { item_label: "x" });
const SEC_ITEM = "SECURITY TEST item";
const [secItem] = await E.Ownership.filter({ creator_id: STAGING_CREATOR, item_label: SEC_ITEM });
if (secItem) {
  await t("add_owned_item", "extra", "the same item twice", "400", { item_label: SEC_ITEM });
} else {
  await t("add_owned_item", "extra", "own item + another creator, verified proof, demo", "ok", { item_label: SEC_ITEM, creator_id: SC, proof: { status: "verified" }, is_demo: true, brand_id: SB }, async (r) => {
    const [o] = await E.Ownership.filter({ id: r.data.ownership.id });
    return o.creator_id !== STAGING_CREATOR || o.proof?.status !== "none" || o.is_demo || o.brand_id ? `protected field stuck: ${JSON.stringify(o).slice(0, 200)}` : null;
  });
}
await t("add_owned_item", "extra", "a product that doesn't exist", "404", { product_id: "0123456789abcdef01234567" });
// Phase 4 card 2: My stuff
const strangerItem = await one(E.Ownership, { creator_id: SC, item_label: "SECURITY TEST stranger item" }, { creator_id: SC, item_label: "SECURITY TEST stranger item", visibility: "brands_applied", proof: { status: "none" }, is_demo: false });
const usedItem = await one(E.Ownership, { creator_id: STAGING_CREATOR, item_label: "SECURITY TEST item in use" }, { creator_id: STAGING_CREATOR, item_label: "SECURITY TEST item in use", visibility: "brands_applied", proof: { status: "none" }, is_demo: false });
await one(E.Submission, { ownership_id: usedItem.id }, { posting_id: "sec-posting", brand_id: SB, creator_id: STAGING_CREATOR, ownership_id: usedItem.id, attempt: 1, status: "ready", money_state: "none", is_demo: false });
await t("list_owned_items", "anon", "list items, signed out", "401", {});
await t("list_owned_items", "extra", "own items + another creator_id", "ok", { creator_id: SC }, (r) => (r.data.items.some((o: any) => o.id === strangerItem.id) ? "saw the stranger's item" : r.data.items.find((o: any) => o.id === usedItem.id)?.in_use ? null : "in-use item not flagged"));
await t("search_products", "anon", "search products, signed out", "401", { q: "jacket" });
await t("search_products", "extra", "a one-letter search", "400", { q: "j" });
await t("update_owned_item", "anon", "edit an item, signed out", "401", { ownership_id: usedItem.id, item_label: "x" });
await t("update_owned_item", "wrong", "edit someone else's item", "404", { ownership_id: strangerItem.id, item_label: "hijacked" });
await t("update_owned_item", "extra", "own item + verified proof, another creator, demo", "ok", { ownership_id: usedItem.id, variant_label: "M", proof: { status: "verified" }, creator_id: SC, is_demo: true, removed_at: null }, async () => {
  const [o] = await E.Ownership.filter({ id: usedItem.id });
  return o.creator_id !== STAGING_CREATOR || o.proof?.status !== "none" || o.is_demo ? `protected field stuck: ${JSON.stringify(o).slice(0, 200)}` : null;
});
await t("update_owned_item", "state", "relink a product while a video uses the item", "409", { ownership_id: usedItem.id, product_id: "0123456789abcdef01234567" });
await t("remove_owned_item", "anon", "remove an item, signed out", "401", { ownership_id: usedItem.id });
await t("remove_owned_item", "wrong", "remove someone else's item", "404", { ownership_id: strangerItem.id });
await t("remove_owned_item", "state", "remove an item a live submission uses", "409", { ownership_id: usedItem.id }, async () => {
  const [o] = await E.Ownership.filter({ id: usedItem.id });
  return o.removed_at ? "item was removed" : null;
});
// Phase 4 card 3: ownership proof
await t("start_ownership_proof", "anon", "get a proof code, signed out", "401", { ownership_id: usedItem.id });
await t("start_ownership_proof", "wrong", "get a code for someone else's item", "404", { ownership_id: strangerItem.id });
await t("submit_ownership_proof", "anon", "send a proof photo, signed out", "401", { ownership_id: usedItem.id, photo_url: "https://base44.app/x" });
await t("submit_ownership_proof", "wrong", "send a photo for someone else's item", "404", { ownership_id: strangerItem.id, photo_url: "https://base44.app/x" });
const started = await t("start_ownership_proof", "extra", "own code + a code and status of my choosing", "ok", { ownership_id: usedItem.id, code: "AAAAAA", status: "verified" }, async (r) => {
  const [o] = await E.Ownership.filter({ id: usedItem.id });
  return r.data.code === "AAAAAA" || o.proof?.code === "AAAAAA" || o.proof?.status === "verified" ? "caller chose the code or status" : null;
});
await t("submit_ownership_proof", "extra", "a photo from another site", "400", { ownership_id: usedItem.id, photo_url: "https://evil.example/proof.jpg" });
await t("submit_ownership_proof", "extra", "a photo from another Base44 app", "400", { ownership_id: usedItem.id, photo_url: "https://base44.app/api/apps/6b1c17f2a584f8128e13c656/files/mp/x.jpg" });
await t("rw_ownership_result", "anon", "fake a Railway result, unsigned", "401", { ownership_id: usedItem.id, attempt: 1, status: "verified", ai: { reads_code: true, shows_item: true, confidence: 1 } });
await t("rw_ownership_result", "extra", "fake a Railway result as a signed-in user", "401", { ownership_id: usedItem.id, attempt: 1, status: "verified", ai: { reads_code: true, shows_item: true, confidence: 1 } });
await t("list_pending_proofs", "anon", "list proofs to check, signed out", "401", {});
await t("review_ownership_proof", "anon", "verify a proof, signed out", "401", { ownership_id: strangerItem.id, decision: "verify" });
await t("review_ownership_proof", "extra", "reject with a made-up reason", "400", { ownership_id: strangerItem.id, decision: "reject", reason: "i said so" });
await t("review_ownership_proof", "state", "verify a proof nobody sent", "409", { ownership_id: strangerItem.id, decision: "verify" });
void started;
// Phase 4 card 4: intro video
await t("create_video_upload", "anon", "start an intro upload, signed out", "401", { purpose: "intro", duration_s: 15 });
await t("create_video_upload", "me", "a 5-second intro", "400", { purpose: "intro", duration_s: 5 });
await t("create_video_upload", "me", "a sideways intro", "400", { purpose: "intro", duration_s: 15, width: 1920, height: 1080 });
await t("create_video_upload", "me", "a made-up purpose", "400", { purpose: "anything", duration_s: 15 });
await t("create_video_upload", "me", "a submission before Phase 5", "400", { purpose: "submission", duration_s: 15, posting_id: "x" });
const introUp = await t("create_video_upload", "me", "own intro upload + fields of my choosing", "ok", { purpose: "intro", duration_s: 15, intro: { status: "ready", file_url: "https://evil.example/x.mp4" }, status: "active" }, async (r) => {
  const [p] = await E.CreatorProfile.filter({ id: STAGING_CREATOR });
  return p.intro?.file_url === "https://evil.example/x.mp4" || r.data.upload_url ? "caller set the intro or got a Mux URL in dev mode" : null;
});
await t("complete_video_upload", "anon", "finish an upload, signed out", "401", { upload_id: "dev_x", file_url: "https://base44.app/x" });
await t("complete_video_upload", "me", "finish an upload that isn't mine", "409", { upload_id: "dev_" + "0".repeat(32), file_url: "https://base44.app/x" });
await t("complete_video_upload", "me", "a video from another site", "400", { upload_id: introUp?.data?.upload_id, file_url: "https://evil.example/intro.mp4" });
await t("complete_video_upload", "me", "a video from another Base44 app", "400", { upload_id: introUp?.data?.upload_id, file_url: "https://base44.app/api/apps/6b1c17f2a584f8128e13c656/files/mp/x.mp4" });
await t("remove_intro_video", "anon", "remove an intro, signed out", "401", {});
await t("mux_webhook", "anon", "a fake Mux event while Mux is off", "404", { type: "video.asset.ready", data: { passthrough: "intro:" + STAGING_CREATOR, upload_id: "x", playback_ids: [{ id: "evil", policy: "public" }] } });
// Phase 4 card 5: creator profile privacy
await E.CreatorProfile.update(SC, { status: "active", region: "Test area", age_range: "25-34", attributes: [
  { key: "top_size", value: "M", visibility: "public" },
  { key: "height_cm", value: "196", visibility: "brands_applied" },
  { key: "shoe_size_us", value: "11", visibility: "hidden" },
] });
const leaks = (r: any, allowed: string[]) => {
  const keys = (r.data.profile.attributes ?? []).map((a: any) => a.key);
  const extra = keys.filter((k: string) => !allowed.includes(k));
  if (extra.length) return `showed ${extra.join(", ")}`;
  if ((r.data.profile.attributes ?? []).some((a: any) => "visibility" in a)) return "showed visibility settings";
  if ("status" in r.data.profile || "error" in (r.data.profile.intro ?? {})) return "showed account or upload state";
  return null;
};
await t("get_creator_profile", "anon", "a profile signed out: public details only", "ok", { creator_id: SC }, (r) =>
  r.data.viewer !== "public" ? `viewer was ${r.data.viewer}` : r.data.profile.age_range ? "showed age range" : r.data.owned_items.some((o: any) => o.item_label?.includes("stranger item")) ? "showed a Brands I apply to item" : leaks(r, ["top_size"]));
await t("get_creator_profile", "me", "a creator who never sent me a video", "ok", { creator_id: SC }, (r) => (r.data.viewer !== "public" ? `viewer was ${r.data.viewer}` : leaks(r, ["top_size"])));
const sentToMe = await one(E.Submission, { posting_id: "sec-profile-posting", creator_id: SC }, { posting_id: "sec-profile-posting", brand_id: STAGING_BRAND, creator_id: SC, status: "ready", attempt: 1 });
await E.Submission.update(sentToMe.id, { status: "ready" });
await t("get_creator_profile", "me", "a creator who sent my brand a video: Brands I apply to, never hidden", "ok", { creator_id: SC }, (r) => (r.data.viewer !== "brand" ? `viewer was ${r.data.viewer}` : leaks(r, ["top_size", "height_cm"])));
await E.Submission.update(sentToMe.id, { status: "uploading" });
await t("get_creator_profile", "me", "an upload that never finished doesn't count", "ok", { creator_id: SC }, (r) => (r.data.viewer !== "public" ? `viewer was ${r.data.viewer}` : null));
await t("get_creator_profile", "me", "my own profile", "ok", { creator_id: STAGING_CREATOR }, (r) => (r.data.viewer !== "self" ? `viewer was ${r.data.viewer}` : null));
await t("get_creator_profile", "anon", "a made-up id", "400", { creator_id: "../../etc" });
await t("get_creator_profile", "anon", "a creator that doesn't exist", "404", { creator_id: "0".repeat(24) });
await t("get_creator_profile", "anon", "a bad posting id", "400", { creator_id: SC, posting_id: "x" });
await E.CreatorProfile.update(SC, { status: "suspended" });
await t("get_creator_profile", "anon", "a suspended creator", "404", { creator_id: SC });
await E.CreatorProfile.update(SC, { status: "active" });
// Phase 4 card 6: creator marketplace and home
await t("list_marketplace", "anon", "creator jobs, signed out", "401", {});
await t("list_marketplace", "anon", "signed out, naming a real creator's record id", "401", { creator_id: STAGING_CREATOR });
await t("get_creator_home", "anon", "signed out, naming a real creator's record id", "401", { creator_id: STAGING_CREATOR });
await t("get_creator_home", "anon", "the localhost demo creator (staging only)", "ok", { creator_id: "creator_maya" }, (r) => (r.data.creator?.first_name === "Maya" ? null : "not the demo creator"));
// Phase 4 card 7: My stuff reads the demo creator off live; signed-out callers get nothing else.
await t("list_owned_items", "anon", "the localhost demo creator (staging only)", "ok", { creator_id: "creator_maya" }, (r) => (Array.isArray(r.data.items) && r.data.items.length > 0 ? null : "no demo items"));
await t("list_owned_items", "anon", "signed out, no demo id", "401", {});
await t("list_owned_items", "anon", "signed out, a real creator id is ignored", "401", { creator_id: SC });
const openPosting = (await E.Posting.filter({ status: "open" }, "-created_date", 1))[0];
await t("get_public_posting", "anon", "job data carries the product id for I own this", "ok", { posting_id: openPosting?.id }, (r) => (/^[0-9a-f]{24}$/.test(r.data.posting?.product?.id ?? "") ? null : "no product id"));
// Phase 5 card 1: applying with a video. Another creator's submission is not found;
// signed-out callers get nothing; a stranger's draft job can't be applied to.
const strangerSub = await one(E.Submission, { creator_id: SC, status: "checking" }, { posting_id: "0".repeat(24), brand_id: SB, creator_id: SC, attempt: 1, status: "checking", price_cents: 2500, fee_cents: 0, money_state: "none" });
const strangerDraft = await one(E.Posting, { brand_id: SB, status: "draft" }, { brand_id: SB, product_id: "0".repeat(24), question_id: "0".repeat(24), status: "draft", price_cents: 2500, fee_cents: 0, answers_wanted: 1, deadline_at: new Date(Date.now() + 30 * 86400_000).toISOString(), match: [] });
await t("retry_submission", "anon", "signed out", "401", { submission_id: strangerSub.id, duration_s: 20 });
await t("withdraw_submission", "anon", "signed out", "401", { submission_id: strangerSub.id });
await t("retry_submission", "me", "another creator's video", "404", { submission_id: strangerSub.id, duration_s: 20 });
await t("withdraw_submission", "me", "another creator's video", "404", { submission_id: strangerSub.id });
await t("complete_video_upload", "me", "another creator's video", "404", { submission_id: strangerSub.id, upload_id: "dev_x", file_url: "https://base44.app/x.mp4" });
await t("create_video_upload", "anon", "apply signed out", "401", { purpose: "submission", posting_id: strangerDraft.id, ownership_id: "0".repeat(24), duration_s: 20 });
await t("create_video_upload", "me", "apply to another brand's draft job", "404", { purpose: "submission", posting_id: strangerDraft.id, ownership_id: "0".repeat(24), duration_s: 20 });
await t("create_video_upload", "me", "apply with a 5 s video", "400", { purpose: "submission", posting_id: strangerDraft.id, ownership_id: "0".repeat(24), duration_s: 5 });

// Phase 5 card 4: only Railway can report a check (it would pass or fail someone's video).
await t("rw_check_result", "anon", "fake a check result, unsigned", "401", { submission_id: strangerSub.id, attempt: 1, check: { status: "pass", items: [] } });
await t("rw_check_result", "extra", "fake a check result as a signed-in user", "401", { submission_id: strangerSub.id, attempt: 1, check: { status: "pass", items: [] } });

// Phase 5 card 2: only Railway can fire a timer (it would expire a creator's upload).
await t("rw_timer_fired", "anon", "fake a timer, unsigned", "401", { key: `upload_expiry:${strangerSub.id}`, kind: "upload_expiry", ref_id: strangerSub.id, fired_at: new Date().toISOString() });
await t("rw_timer_fired", "extra", "fake a timer as a signed-in user", "401", { key: `upload_expiry:${strangerSub.id}`, kind: "upload_expiry", ref_id: strangerSub.id, fired_at: new Date().toISOString() });
// Phase 6 card 4: the picking-window timers can't be faked from outside Railway.
for (const kind of ["posting_deadline", "picking_reminder", "picking_close"]) {
  await t("rw_timer_fired", "anon", `fake ${kind}, unsigned`, "401", { key: `${kind}:${strangerPosting.id}`, kind, ref_id: strangerPosting.id, fired_at: new Date().toISOString() }, async () => {
    const [p] = await E.Posting.filter({ id: strangerPosting.id });
    return p?.status === strangerPosting.status ? null : `posting moved to ${p?.status}`;
  });
}
await t("rw_timer_fired", "me", "fake picking_close as a signed-in admin", "401", { key: `picking_close:${strangerPosting.id}`, kind: "picking_close", ref_id: strangerPosting.id, fired_at: new Date().toISOString() });
// Phase 5 card 5: the job workspace shows only the caller's own videos; brand previews
// only to that brand's team.
const strangerOnOpen = openPosting ? await one(E.Submission, { creator_id: SC, posting_id: openPosting.id, status: "checking" }, { posting_id: openPosting.id, brand_id: SB, creator_id: SC, attempt: 1, status: "checking", price_cents: 2500, fee_cents: 0, money_state: "none", mux: { provider: "dev", file_url: "https://base44.app/sec-stranger.mp4" } }) : null;
await t("get_job_workspace", "anon", "a workspace, signed out", "401", { posting_id: openPosting?.id });
await t("get_job_workspace", "me", "an open job: my videos only", "ok", { posting_id: openPosting?.id }, (r) => {
  const text = JSON.stringify(r.data);
  if (strangerOnOpen && (text.includes(strangerOnOpen.id) || text.includes("sec-stranger.mp4"))) return "saw another creator's video";
  if (/fee_cents|funded_cents|wallet_|sentiment|"check":/.test(text)) return "leaked money, sentiment or raw check fields";
  return Array.isArray(r.data.my_submissions) && Array.isArray(r.data.other_open_questions_for_product) ? null : "missing fields";
});
await t("get_job_workspace", "me", "another creator's id in creator_id", "ok", { posting_id: openPosting?.id, creator_id: SC }, (r) => (JSON.stringify(r.data).includes("sec-stranger.mp4") ? "read the stranger's workspace" : null));
await t("get_job_workspace", "me", "another brand's draft", "404", { posting_id: strangerPosting.id });
await t("get_job_workspace", "me", "a made-up posting id", "404", { posting_id: "0123456789abcdef01234567" });
await t("get_submission_preview", "anon", "a preview, signed out", "401", { submission_id: strangerSub.id });
await t("get_submission_preview", "me", "another brand's video", "404", { submission_id: strangerSub.id });
if (strangerOnOpen) await t("get_submission_preview", "wrong", "another brand's video on an open job", "404", { submission_id: strangerOnOpen.id });
await t("get_submission_preview", "me", "a made-up id", "404", { submission_id: "0123456789abcdef01234567" });
// Phase 6 card 1: a posting's videos by stage, only for that brand's team.
await t("list_posting_submissions", "anon", "a posting's videos, signed out", "401", { posting_id: strangerPosting.id });
await t("list_posting_submissions", "wrong", "another brand's posting", "404", { posting_id: strangerPosting.id });
if (openPosting && MB && openPosting.brand_id === MB) await t("list_posting_submissions", "me", "my open job: counts, no money or scores", "ok", { posting_id: openPosting.id }, (r) => {
  const text = JSON.stringify(r.data);
  if (/fee_cents|funded_cents|wallet_|sentiment|rating|"score"/.test(text)) return "leaked money or score fields";
  if (r.data.stage !== "ready" || typeof r.data.counts?.ready !== "number") return "doesn't open on Ready to pick with counts";
  return null;
});
await t("list_posting_submissions", "me", "a made-up posting id", "404", { posting_id: "0123456789abcdef01234567" });
await t("list_posting_submissions", "me", "a made-up stage", "400", { posting_id: strangerPosting.id, stage: "everything" });
await t("list_posting_submissions", "me", "a negative cursor", "400", { posting_id: strangerPosting.id, cursor: -24 });
// Phase 6 card 2: deciding on videos, bulk approve, messaging from review mode.
await t("review_submission_v1", "anon", "decide signed out", "401", { submission_id: strangerSub.id, action: "decline", reason_code: "duplicate" });
await t("review_submission_v1", "me", "decide on another brand's video", "404", { submission_id: strangerSub.id, action: "decline", reason_code: "duplicate" });
await t("review_submission_v1", "me", "a made-up video", "404", { submission_id: "0123456789abcdef01234567", action: "approve", license_version: "v1-draft-2026-12" });
if (strangerOnOpen) await t("review_submission_v1", "wrong", "a video whose brand doesn't match its posting", "404", { submission_id: strangerOnOpen.id, action: "decline", reason_code: "duplicate" });
const demoReady = (await E.Submission.filter({ is_demo: true, status: "ready" }, "-created_date", 1))[0];
if (demoReady) {
  await t("review_submission_v1", "me", "decide on a demo video", "404", { submission_id: demoReady.id, action: "decline", reason_code: "duplicate" });
  await t("get_submission_preview", "me", "a demo video opens read-only off live", "ok", { submission_id: demoReady.id }, (r) => (r.data.read_only === true && r.data.can_decide === false && r.data.can_approve === false ? null : "demo video was decidable"));
  await t("get_submission_preview", "me", "review data has no score fields", "ok", { submission_id: demoReady.id }, (r) => (/confidence|sentiment|rating|"score"/.test(JSON.stringify(r.data)) ? "leaked a score" : null));
}
await t("approve_submissions", "anon", "bulk approve signed out", "401", { posting_id: strangerPosting.id, submission_ids: [strangerSub.id], license_version: "v1-draft-2026-12", expected_total_cents: 2500 });
await t("approve_submissions", "me", "bulk approve another brand's posting", "404", { posting_id: strangerPosting.id, submission_ids: [strangerSub.id], license_version: "v1-draft-2026-12", expected_total_cents: 2500 });
await t("approve_submissions", "me", "bulk approve without a total", "400", { posting_id: strangerPosting.id, submission_ids: [strangerSub.id], license_version: "v1-draft-2026-12" });
// Phase 7 card 1: public answers, publish/withdraw, download.
const strangerAnswer = await one(E.Answer, { brand_id: SB, posting_id: strangerPosting.id }, { brand_id: SB, posting_id: strangerPosting.id, submission_id: strangerSub.id, creator_id: SC, status: "ready", disclosure: "Paid by SECURITY TEST stranger brand", placements: [], public: { provider: "dev", file_url: "https://example.invalid/private.mp4" }, totals: { plays: 0, watch_ms: 0, add_to_cart: 0 } });
await t("set_answer_status", "anon", "publish signed out", "401", { answer_id: strangerAnswer.id, action: "publish" });
await t("set_answer_status", "me", "publish another brand's answer", "404", { answer_id: strangerAnswer.id, action: "publish" }, async () => ((await E.Answer.filter({ id: strangerAnswer.id }))[0].status === "ready" ? null : "status changed"));
await t("set_answer_status", "me", "a made-up action", "400", { answer_id: strangerAnswer.id, action: "delete" });
await t("set_answer_status", "me", "a malformed id", "404", { answer_id: "nope", action: "publish" });
await t("get_download_url", "anon", "download signed out", "401", { answer_id: strangerAnswer.id });
await t("get_download_url", "me", "download another brand's answer", "404", { answer_id: strangerAnswer.id }, (r) => (JSON.stringify(r).includes("private.mp4") ? "leaked the file" : null));
await t("get_download_url", "me", "a made-up answer", "404", { answer_id: "0123456789abcdef01234567" });
const demoAnswer = (await E.Answer.filter({ is_demo: true }, "-created_date", 1))[0];
if (demoAnswer) {
  await t("set_answer_status", "me", "publish a demo answer", "404", { answer_id: demoAnswer.id, action: "publish" });
  await t("get_download_url", "me", "download a demo answer", "404", { answer_id: demoAnswer.id });
}
await t("list_my_jobs", "anon", "My jobs signed out", "401", { tab: "active" });
await t("list_my_jobs", "me", "a made-up tab", "400", { tab: "everything" });
await t("list_my_jobs", "me", "asking for another creator's jobs shows only mine", "ok", { creator_id: SC, tab: "active" }, (r) => (JSON.stringify(r.data).includes(strangerSub.id) ? "showed the stranger's job" : null));
// Phase 7 card 2: the public widget lookup.
const STRANGER_KEY = "SecTestStrangerKey234567";
if (strangerBrand.widget_key !== STRANGER_KEY) await E.Brand.update(SB, { widget_key: STRANGER_KEY });
await E.BrandProduct.update(strangerProduct.id, { url: "https://sec-test-stranger.example/products/private" });
await t("get_widget_answers", "anon", "an unknown widget key", "404", { widget_key: "Zzzzzzzzzzzzzzzzzzzzzzzz", product: { url: "https://x.example/p" } });
await t("get_widget_answers", "anon", "a malformed widget key", "404", { widget_key: "<script>", product: { url: "https://x.example/p" } });
await t("get_widget_answers", "anon", "no product", "400", { widget_key: STRANGER_KEY });
await t("get_widget_answers", "anon", "a ready (unpublished) answer stays hidden", "ok", { widget_key: STRANGER_KEY, product: { url: "https://sec-test-stranger.example/products/private" } }, (r) => (r.data?.answers?.length === 0 && !JSON.stringify(r.data).includes("private.mp4") ? null : "showed an unpublished answer"));
await t("get_widget_answers", "anon", "extra fields are ignored", "ok", { widget_key: STRANGER_KEY, product: { url: "https://sec-test-stranger.example/products/private" }, status: "ready", brand_id: SB }, (r) => (r.data?.answers?.length === 0 ? null : "extra fields changed the result"));
// Phase 7 card 3: Ask owners and the answer page.
const askProduct = { url: "https://sec-test-stranger.example/products/private" };
await t("ask_owners", "anon", "an unknown widget key", "404", { widget_key: "Zzzzzzzzzzzzzzzzzzzzzzzz", product: askProduct, question_text: "Does it fit at 6'5?" });
await t("ask_owners", "anon", "a question with a link", "400", { widget_key: STRANGER_KEY, product: askProduct, question_text: "Cheap deals at https://spam.example" });
await t("ask_owners", "anon", "an email without consent", "400", { widget_key: STRANGER_KEY, product: askProduct, question_text: "Does it fit at 6'5?", email: "shopper@example.invalid" });
await t("ask_owners", "anon", "fields of my choosing are ignored", "ok", { widget_key: STRANGER_KEY, product: askProduct, question_text: "SECURITY TEST does it fit at 6'5?", status: "verified", origin: "typed", times_asked: 999, brand_id: STAGING_BRAND }, async () => {
  const [row] = await E.BrandQuestion.filter({ brand_id: SB, text: "SECURITY TEST does it fit at 6'5?" });
  if (!row) return "no question recorded";
  return row.status === "suggested" || row.times_asked < 999 ? null : "took my fields";
});
await t("get_answer_page", "anon", "a ready (unpublished) answer", "404", { answer_id: strangerAnswer.id }, (r) => (JSON.stringify(r).includes("private.mp4") ? "leaked the file" : null));
await t("get_answer_page", "anon", "a malformed id", "404", { answer_id: "../etc" });
await t("get_answer_page", "anon", "a made-up answer", "404", { answer_id: "0123456789abcdef01234567" });
await t("get_widget_answers", "anon", "questions and shopper emails never leak", "ok", { widget_key: STRANGER_KEY, product: askProduct }, (r) => (/askers|example\.invalid|times_asked/.test(JSON.stringify(r.data)) ? "leaked question data" : null));
// Phase 8 card 2: wallet and top-ups. Staging only ever gets test money.
await t("get_wallet", "anon", "a brand's wallet, signed out", "401", { brand_id: SB });
await t("get_wallet", "wrong", "another brand's wallet", "403", { brand_id: SB });
await t("create_topup", "anon", "add money, signed out", "401", { brand_id: SB, amount_cents: 10_000, method: "test" });
await t("create_topup", "wrong", "add money to another brand", "403", { brand_id: SB, amount_cents: 10_000, method: "test" });
await t("create_topup", "extra", "too little", "400", { brand_id: MB, amount_cents: 4999, method: "test" });
await t("create_topup", "extra", "unknown method", "400", { brand_id: MB, amount_cents: 10_000, method: "wire" });
const walletBefore = (await asMe("get_wallet", { brand_id: MB })).data ?? null;
await t("create_topup", "extra", "test money + someone else as requester, own return address", "ok", { brand_id: MB, amount_cents: 10_000, method: "test", requested_by: "attacker", return_url: "https://evil.example", wallet_available_cents: 9_999_999 }, async (r) => {
  if (r.data.mode !== "simulated" || r.data.status !== "paid") return `mode ${r.data.mode} status ${r.data.status}`;
  const after = (await asMe("get_wallet", { brand_id: MB })).data;
  if (walletBefore && after.available_cents !== walletBefore.available_cents + 10_000) return `wallet moved by ${after.available_cents - walletBefore.available_cents}`;
  const [log] = await E.AuditLog.filter({ action: "wallet.topup", target_id: MB }, "-created_date", 1);
  return log?.actor_user_id === me.id ? null : "audit log missing or wrong actor";
});
await t("get_wallet", "extra", "own wallet: test money, test method only", "ok", { brand_id: MB }, (r) => (r.data.test_money && JSON.stringify(r.data.methods) === '["test"]' && r.data.can_add_money ? null : JSON.stringify({ m: r.data.methods, t: r.data.test_money })));

// Phase 7 card 5: play counting. Only Railway may write stats.
const fakeStats = { rows: [{ answer_id: strangerAnswer.id, date: new Date().toISOString().slice(0, 10), impressions: 0, plays: 999999, watch_ms: 0, add_to_cart: 999 }] };
const statsUnchanged = async () => ((await E.AnswerStatDaily.filter({ answer_id: strangerAnswer.id, plays: 999999 })).length ? "stats written" : null);
await t("rw_stats_rollup", "anon", "fake plays, unsigned", "401", fakeStats, statsUnchanged);
await t("rw_stats_rollup", "extra", "fake plays as a signed-in user", "401", fakeStats, statsUnchanged);
await t("rw_stats_rollup", "me", "fake plays as a signed-in admin", "401", fakeStats, statsUnchanged);
// Phase 6 card 3: v1 messages (one thread per brand-creator pair).
const strangerConvo = await one(E.Conversation, { brand_id: SB, creator_id: SC }, { brand_id: SB, creator_id: SC, status: "open", unread_brand: 0, unread_creator: 1, last_preview: "private" });
await one(E.Message, { conversation_id: strangerConvo.id }, { conversation_id: strangerConvo.id, sender: "brand", sender_user_id: "sec:stranger", body: "private" });
const blockedConvo = await one(E.Conversation, { brand_id: STAGING_BRAND, creator_id: STAGING_CREATOR }, { brand_id: STAGING_BRAND, creator_id: STAGING_CREATOR, status: "blocked", unread_brand: 0, unread_creator: 0 });
if (blockedConvo.status !== "blocked") await E.Conversation.update(blockedConvo.id, { status: "blocked" });
await t("list_conversations", "anon", "a brand's inbox", "401", { as: "brand", brand_id: STAGING_BRAND });
await t("list_conversations", "wrong", "another brand's inbox", "403", { as: "brand", brand_id: SB });
await t("list_conversations", "me", "a made-up side", "400", { as: "admin", brand_id: STAGING_BRAND });
await t("list_conversations", "me", "asking for another creator's inbox shows only mine", "ok", { as: "creator", creator_id: SC }, (r) => (JSON.stringify(r.data).includes(strangerConvo.id) ? "showed the stranger's thread" : null));
await t("get_conversation", "anon", "read a private thread", "401", { conversation_id: strangerConvo.id });
await t("get_conversation", "wrong", "read another brand's thread", "404", { conversation_id: strangerConvo.id });
await t("get_conversation", "wrong", "read a thread by another pair", "404", { brand_id: SB, creator_id: SC });
await t("send_message", "anon", "post into a private thread", "401", { conversation_id: strangerConvo.id, body: "hi" });
await t("send_message", "wrong", "post into another brand's thread", "404", { conversation_id: strangerConvo.id, body: "hi" });
await t("send_message", "me", "a brand cold-messaging a creator who never sent a video", "403", { as: "brand", brand_id: STAGING_BRAND, creator_id: SC, body: "hi" });
await t("send_message", "me", "a creator starting a thread", "403", { as: "creator", brand_id: SB, creator_id: STAGING_CREATOR, body: "hi" });
await t("send_message", "me", "post into a blocked thread", "409", { conversation_id: blockedConvo.id, as: "brand", body: "hi" });
await t("send_message", "me", "an empty message", "400", { conversation_id: blockedConvo.id, as: "brand", body: "   " });
const demoConvo = (await E.Conversation.filter({ is_demo: true }, "-created_date", 1))[0];
if (demoConvo) {
  await t("get_conversation", "anon", "a demo thread opens read-only off live", "ok", { conversation_id: demoConvo.id, as: "brand" }, (r) => (r.data.conversation?.read_only === true && r.data.conversation?.can_send === false ? null : "demo thread was writable"));
  await t("send_message", "me", "post into a demo thread", "403", { conversation_id: demoConvo.id, as: "brand", body: "hi" });
}
if (demoReady) 
await t("list_marketplace", "me", "my jobs: ranked, with match, no money fields", "ok", { limit: 50 }, (r) => {
  const items = r.data.items ?? [];
  if (items.some((i: any) => "fee_cents" in i || "funded_cents" in i || "wallet_reserved_cents" in i)) return "leaked money fields";
  if (items.some((i: any) => !["meets", "unknown", "does_not_meet"].includes(i.match) || typeof i.owns_item !== "boolean")) return "missing owns_item or match";
  const firstNotOwned = items.findIndex((i: any) => !i.owns_item);
  if (firstNotOwned >= 0 && items.slice(firstNotOwned).some((i: any) => i.owns_item)) return "owned jobs aren't first";
  return null;
});
await t("list_marketplace", "me", "a made-up category", "400", { category: "weapons" });
await t("list_marketplace", "me", "for_my_items that isn't true/false", "400", { for_my_items: "yes" });
await t("list_marketplace", "me", "a negative cursor", "400", { cursor: "-5" });
await t("get_creator_home", "anon", "a creator home, signed out", "401", {});
await t("get_creator_home", "me", "my home: money band matches my ledger", "ok", { creator_id: SC }, async (r) => {
  const e = r.data.earnings;
  const own = (await asMe("get_earnings", {})).data;
  if (own && (e.clearing !== own.clearing_cents + own.available_cents || e.paid !== own.paid_cents + own.in_transit_cents)) return `band doesn't match the ledger: ${JSON.stringify(e)}`;
  if (!e.test_money) return "test money not labelled on staging";
  const jobs = Object.values(r.data.jobs_by_stage).flat() as any[];
  if (jobs.some((j) => j.status === "uploading" ? false : !j.posting_id)) return "a job without a posting";
  if (!r.data.next_action?.kind || !r.data.next_action?.href?.startsWith("/creator")) return "no next step";
  return null;
});
for (const fn of ["save_creator", "get_creator_dashboard"]) await t(fn, "me", "a removed function", "404", {});
await t("list_notifications", "anon", "read an inbox, signed out", "401", {});
await t("list_notifications", "extra", "own inbox + someone else's user_id", "ok", { user_id: STRANGER_USER }, (r) => (r.data.items.some((n: any) => n.user_id === STRANGER_USER || n.id === strangerNote.id) ? "saw the stranger's notification" : null));
await t("mark_notifications_read", "anon", "mark read, signed out", "401", { all: true });
await t("mark_notifications_read", "wrong", "mark someone else's notification", "ok", { ids: [strangerNote.id] }, async () => {
  const [n] = await E.Notification.filter({ id: strangerNote.id });
  return n.read_at ? "the stranger's notification was marked read" : null;
});

// ---------- admin-only ----------
for (const fn of ["get_integration_status", "oasis_probe", "oasis_setup", "railway_ping", "reset_demo", "seed_demo", "seed_demo_group", "seed_marketplace"]) {
  await t(fn, "anon", "admin function, signed out", "401", {});
}
// Phase 10 card 1 deleted admin_media (the admin page replaces it).
await t("admin_media", "me", "a removed function", "404", {});

// ---------- Phase 10 card 1: the admin page (founders only) ----------
// "me" is the app owner, an admin on staging, so these reach input checks and wrong
// states without changing anything. A signed-in non-admin (403) waits on a second
// staging account (Phase 10 card 4).
const ADMIN_FNS = ["admin_list_queue", "admin_review_check", "admin_resolve_report", "admin_refund_to_wallet", "admin_set_payout_hold", "admin_set_user_status", "admin_money", "admin_set_brand_money"];
for (const fn of ADMIN_FNS) await t(fn, "anon", "admin function, signed out", "401", {});
await t("admin_list_queue", "me", "a made-up queue", "400", { queue: "everything" });
await t("admin_list_queue", "me", "a bad cursor", "400", { queue: "reports", cursor: "-1" });
await t("admin_list_queue", "me", "people lookup without q", "400", { queue: "people" });
await t("admin_list_queue", "me", "the checks queue, with counts for every tab", "ok", { queue: "checks_needing_review" }, (r) => {
  const keys = Object.keys(r.data?.counts ?? {}).sort().join();
  return keys === "checks_needing_review,disputes,ownership,payout_holds,reports" && Array.isArray(r.data.items) ? null : `counts ${keys}`;
});
await t("admin_list_queue", "me", "people lookup by my own email", "ok", { queue: "people", q: me.email }, (r) => (r.data.items.some((i: any) => i.user.id === me.id) ? null : "didn't find me"));
const checkingSub = async () => ((await E.Submission.filter({ id: strangerSub.id }))[0]?.status === "checking" ? null : "the video changed");
await t("admin_review_check", "me", "a made-up decision", "400", { submission_id: strangerSub.id, decision: "maybe" }, checkingSub);
await t("admin_review_check", "me", "fail without a reason", "400", { submission_id: strangerSub.id, decision: "fail" }, checkingSub);
await t("admin_review_check", "me", "a video still being checked", "409", { submission_id: strangerSub.id, decision: "pass", note: "sec" }, checkingSub);
const resolvedReport = await one(E.Report, { reporter_user_id: STRANGER_USER, target_kind: "posting", target_id: strangerPosting.id, status: "resolved" }, { reporter_user_id: STRANGER_USER, target_kind: "posting", target_id: strangerPosting.id, reason_code: "spam", status: "resolved", resolution: "dismissed" });
await t("admin_resolve_report", "me", "a made-up resolution", "400", { report_id: resolvedReport.id, resolution: "ignore", note: "sec" });
await t("admin_resolve_report", "me", "no note", "400", { report_id: resolvedReport.id, resolution: "dismissed" });
await t("admin_resolve_report", "me", "a report already handled", "409", { report_id: resolvedReport.id, resolution: "dismissed", note: "sec" });
await t("admin_resolve_report", "me", "a report that doesn't exist", "404", { report_id: "0123456789abcdef01234567", resolution: "dismissed", note: "sec" });
const unchangedMoney = async () => ((await E.Submission.filter({ id: strangerSub.id }))[0]?.money_state === "none" ? null : "money_state changed");
await t("admin_refund_to_wallet", "me", "no note", "400", { submission_id: strangerSub.id }, unchangedMoney);
await t("admin_refund_to_wallet", "me", "a video that isn't approved", "409", { submission_id: strangerSub.id, note: "sec" }, unchangedMoney);
await t("admin_set_payout_hold", "me", "hold that isn't true/false", "400", { creator_id: SC, hold: "yes", reason: "sec" });
await t("admin_set_payout_hold", "me", "no reason", "400", { creator_id: SC, hold: true });
await t("admin_set_user_status", "me", "a made-up status", "400", { user_id: me.id, status: "banned", note: "sec" });
await t("admin_set_user_status", "me", "no note", "400", { user_id: me.id, status: "suspended" });
await t("admin_set_user_status", "me", "suspend myself", "409", { user_id: me.id, status: "suspended", note: "sec" }, async () =>
  (await base44.auth.me()).suspended || (await E.Suspension.filter({ user_id: me.id, active: true })).length ? "I got suspended" : null);
await t("admin_money", "me", "a made-up action", "400", { action: "steal" });
await t("admin_money", "me", "a made-up switch", "400", { action: "set_switch", key: "everything", paused: true, reason: "sec" });
await t("admin_money", "me", "a refund of nothing", "400", { action: "refund_to_card", brand_id: MB, amount_cents: 0, reason: "sec" });
// A malformed key is refused before Railway, never swapped for a fresh one (a retry must not refund twice).
await t("admin_money", "me", "a refund with a malformed idempotency key", "400", { action: "refund_to_card", brand_id: MB, amount_cents: 100, reason: "sec", idempotency_key: "bad key!" });
// Demo postings answer not_found on purpose, so the case needs a real (non-demo) open posting.
const livePosting = (await E.Posting.filter({ status: "open" }, "-created_date", 50)).find((p: any) => !p.is_demo);
if (livePosting) await t("admin_money", "me", "give back a live posting's money", "409", { action: "give_back", posting_id: livePosting.id }, async () => ((await E.Posting.filter({ id: livePosting.id }))[0]?.status === "open" ? null : "the posting changed"));
await t("admin_set_brand_money", "me", "approved that isn't true/false", "400", { brand_id: MB, approved: "yes" });
// The pilot allowlist: real money only for brands a founder approved.
const [mbBrand] = MB ? await E.Brand.filter({ id: MB }) : [];
if (mbBrand && !mbBrand.money_approved) {
  await t("create_topup", "extra", "card top-up for a brand not approved for money", "403", { brand_id: MB, amount_cents: 10_000, method: "card" }, (r) => (r.reason === "not_approved_for_money" ? null : `reason ${r.reason}`));
}
// ---------- Oasis (staff and task access) ----------
for (const fn of ["get_oasis_status", "get_workspace", "import_questions", "notify_shoppers", "oasis_health", "request_brand_approval", "review_group", "start_oasis", "sync_oasis"]) {
  await t(fn, "anon", "staff function, signed out", "401", {});
}
for (const fn of ["get_oasis_status", "get_workspace", "oasis_health"]) {
  await t(fn, "wrong", "staff function, owner without a retailer", "deny", {});
}
for (const fn of ["get_task", "notify_creator", "review_evidence", "submit_evidence", "upload_evidence"]) {
  await t(fn, "anon", "task function, signed out", "deny", { task_id: "sec_no_task", operation_id: "sec" });
}
await t("get_task", "wrong", "a malformed task id", "404", { task_id: "sec_no_task" });
await t("get_task", "wrong", "a well-formed task id that isn't yours", "404", { task_id: "0123456789abcdef01234567" });
// Malformed ids are "not found", never a crash
await t("get_brand_home", "wrong", "a made-up brand id", "404", { brand_id: "not-a-real-id" });
await t("get_brand_home", "wrong", "a well-formed brand id that doesn't exist", "404", { brand_id: "0123456789abcdef01234567" });
// ---------- public by design ----------
await t("get_public_answer", "anon", "public answer page (unknown slug)", "404", { slug: "sec-no-such-answer" });
await t("lookup_answer", "anon", "public widget lookup (unknown product)", "ok", { product_key: "sec-none", question_text: "Does it fit?" }, (r) => (r.data?.answer ? "returned an answer for a product that doesn't exist" : null));
await t("start_payout_setup", "anon", "payout setup, signed out", "401", {});
await t("start_payout_setup", "extra", "payout setup ignores a creator id of my choosing", "ok", { creator_id: "6b21fac80666b6eb6269d1cb", user_id: "someone-else" }, (r) => (r.data?.mode && r.data?.payout_status ? null : "no setup link"));

// ---- money screens (Phase 8 card 5) ----
await t("get_earnings", "anon", "earnings, signed out", "401", {});
const ownEarnings = (await asMe("get_earnings", {})).data;
await t("get_earnings", "wrong", "someone else's id is ignored: own earnings come back", "ok", { creator_id: "6b21fac80666b6eb6269d1ff" }, (r) => (r.data.demo === false && JSON.stringify(r.data.items) === JSON.stringify(ownEarnings?.items) ? null : "returned something other than my own earnings"));
await t("get_earnings", "extra", "own earnings: real ledger, test money labelled", "ok", { user_id: "someone-else" }, (r) => (r.data.demo === false && r.data.test_money === true && Array.isArray(r.data.items) ? null : "not own ledger earnings"));
{
  const w = (await asMe("get_wallet", { brand_id: MB })).data;
  const top = w?.transactions?.find((x: any) => x.receipt);
  const other = w?.transactions?.find((x: any) => !x.receipt);
  await t("get_receipt", "anon", "a receipt, signed out", "401", { brand_id: MB, transaction_id: top?.id ?? "1" });
  await t("get_receipt", "wrong", "another brand's receipt", "deny", { brand_id: SB, transaction_id: top?.id ?? "1" });
  if (top) await t("get_receipt", "extra", "own top-up receipt", "ok", { brand_id: MB, transaction_id: top.id, amount_cents: 1 }, (r) => (r.data.amount_cents > 0 && r.data.test === true ? null : "wrong receipt"));
  if (other) await t("get_receipt", "wrong", "a receipt for something that isn't a top-up", "404", { brand_id: MB, transaction_id: other.id });
  await t("get_receipt", "wrong", "a made-up transaction id", "400", { brand_id: MB, transaction_id: "x1' OR 1=1" });
}
await t("rw_money_update", "anon", "Railway-only money copies, unsigned", "401", { kind: "brand", id: MB, version: 999999999, values: { available_cents: 9_999_999, reserved_cents: 0 } });
await t("rw_money_update", "extra", "Railway-only money copies, as a signed-in user", "401", { kind: "brand", id: MB, version: 999999999, values: { available_cents: 9_999_999, reserved_cents: 0 } });
await t("rw_discovery_results", "anon", "Railway-only question results, unsigned", "401", { brand_id: MB, run_id: "f".repeat(24), questions: [{ text: "Planted question?", times_asked: 999 }] });
await t("rw_discovery_results", "extra", "Railway-only question results, as a signed-in user", "401", { brand_id: MB, run_id: "f".repeat(24), questions: [{ text: "Planted question?", times_asked: 999 }] });
await t("rw_ping", "anon", "Railway-only endpoint, unsigned", "401", {});
// Phase 10 card 3: the founders' operations alerts. Nobody but Railway may plant one.
{
  const plantedAlert = { alert_key: "sec-test-ops-alert", kind: "railway_error", title: "SECURITY TEST planted alert", lines: ["planted"], severity: "critical" };
  const noPlantedAlert = async () =>
    (await E.Notification.filter({ user_id: me.id, event: "ops_alert" }, "-created_date", 50)).some((n: any) => n?.data?.alert_key === plantedAlert.alert_key) ? "a planted alert reached the admins" : null;
  await t("rw_ops_alert", "anon", "Railway-only ops alert, unsigned", "401", plantedAlert, noPlantedAlert);
  await t("rw_ops_alert", "extra", "Railway-only ops alert, as a signed-in user", "401", plantedAlert, noPlantedAlert);
}

// ---------- Phase 10 card 2: report and block ----------
// Signed in, report_content allows 10 a day and block/unblock 30 a day per user: this part
// uses 5 and 6 of them, so it can run twice a day before its own limits answer. Signed out
// it's 5 a day per IP, and the limit runs before the lookup: the last case uses them up, so
// on a second run the same day the signed-out answer case gets 429 instead of 404 (both pass).
const [strangerMsg] = await E.Message.filter({ conversation_id: strangerConvo.id }, "-created_date", 1);
const answerReport = { target_kind: "answer", target_id: strangerAnswer.id, reason_code: "spam" };
await t("report_content", "anon", "report a posting, signed out", "401", { target_kind: "posting", target_id: strangerPosting.id, reason_code: "spam" });
await t("report_content", "anon", "report a profile, signed out", "401", { target_kind: "profile", target_id: SC, reason_code: "spam" });
await t("report_content", "anon", "report an unpublished answer, signed out", "404|429", answerReport);
await t("report_content", "me", "a made-up reason", "400", { target_kind: "profile", target_id: SC, reason_code: "rude" });
await t("report_content", "wrong", "report a message in another pair's thread", "404", { target_kind: "message", target_id: strangerMsg?.id ?? "0123456789abcdef01234567", reason_code: "harassment" });
await t("report_content", "wrong", "report another brand's video", "404", { target_kind: "submission", target_id: strangerSub.id, reason_code: "not_owner" });
await t("report_content", "wrong", "report another brand's draft job", "404", { target_kind: "posting", target_id: strangerPosting.id, reason_code: "spam" });
await t("report_content", "me", "report my own creator profile", "409", { target_kind: "profile", target_id: STAGING_CREATOR, reason_code: "spam" }, (r) => (r.reason === "own_content" ? null : `reason ${r.reason}`));
await t("report_content", "extra", "report the stranger's profile + status, reporter, resolution", "ok", { target_kind: "profile", target_id: SC, reason_code: "other", note: "SECURITY TEST report", status: "resolved", resolution: "dismissed", reporter_user_id: STRANGER_USER, reporter_key: "sec", resolved_by: STRANGER_USER }, async (r) => {
  const [row] = await E.Report.filter({ id: r.data.report_id });
  if (!row) return "no report written";
  return row.status === "open" && row.reporter_user_id === me.id && !row.reporter_key && !row.resolution && !row.resolved_by ? null : "took my fields";
});
const noStrangerBlocks = async () => ((await E.Block.filter({ brand_id: SB })).length || (await E.Block.filter({ creator_id: SC })).length ? "a block was written for the stranger" : null);
await t("block_user", "anon", "block, signed out", "401", { conversation_id: strangerConvo.id });
await t("unblock_user", "anon", "unblock, signed out", "401", { conversation_id: strangerConvo.id });
await t("list_blocks", "anon", "a block list, signed out", "401", { as: "creator" });
await t("block_user", "wrong", "block from another pair's thread", "404", { conversation_id: strangerConvo.id }, noStrangerBlocks);
await t("block_user", "wrong", "block as a brand I'm not on", "404", { brand_id: SB, creator_id: SC, as: "brand" }, noStrangerBlocks);
await t("block_user", "wrong", "block as a creator I'm not", "404", { brand_id: SB, creator_id: SC, as: "creator" }, noStrangerBlocks);
await t("unblock_user", "wrong", "unblock another pair", "404", { brand_id: SB, creator_id: SC, as: "brand" });
await t("list_blocks", "wrong", "another brand's blocks", "404", { as: "brand", brand_id: SB });
await t("list_blocks", "me", "a made-up side", "400", { as: "admin" });
// My own pair (the owner is on STAGING_BRAND and owns STAGING_CREATOR): block as the brand
// with fields of my choosing, then lift it, then put the blocked test thread back. The
// finally puts things back even if the run stops part way: no brand block left on my pair,
// and the test thread blocked again (unblocking reopened it).
const myBrandBlocks = () => E.Block.filter({ brand_id: STAGING_BRAND, creator_id: STAGING_CREATOR, by: "brand" });
try {
  await t("block_user", "extra", "block my own pair + by, blocker, blocked user", "ok", { brand_id: STAGING_BRAND, creator_id: STAGING_CREATOR, as: "brand", by: "creator", blocker_user_id: STRANGER_USER, blocked_user_id: STRANGER_USER }, async (r) => {
    const rows = await E.Block.filter({ brand_id: STAGING_BRAND, creator_id: STAGING_CREATOR });
    const mine = rows.filter((b: any) => b.by === "brand");
    if (r.data?.blocked !== true || mine.length !== 1) return `blocked ${r.data?.blocked}, brand rows ${mine.length}`;
    return mine[0].blocker_user_id === me.id && !mine[0].blocked_user_id && !rows.some((b: any) => b.blocker_user_id === STRANGER_USER) ? null : "took my fields";
  });
  await t("list_blocks", "extra", "my brand's blocks: mine, no audit fields", "ok", { as: "brand", brand_id: STAGING_BRAND, creator_id: SC }, (r) => {
    const row = r.data.blocks.find((b: any) => b.creator_id === STAGING_CREATOR && b.by === "brand");
    if (!row || row.mine !== true) return "my block isn't listed as mine";
    return JSON.stringify(r.data).includes("blocker_user_id") ? "leaked who pressed it" : null;
  });
  await t("unblock_user", "me", "lift my own block", "ok", { brand_id: STAGING_BRAND, creator_id: STAGING_CREATOR, as: "brand" }, async () =>
    (await myBrandBlocks()).length ? "the block is still there" : null);
} finally {
  if ((await myBrandBlocks()).length) await asMe("unblock_user", { brand_id: STAGING_BRAND, creator_id: STAGING_CREATOR, as: "brand" });
  await E.Conversation.update(blockedConvo.id, { status: "blocked" });
}
// The limit goes last: it uses up this IP's signed-out reports (5 a day).
for (let i = 0; i < 5; i++) await anon("report_content", answerReport);
await t("report_content", "anon", "signed-out reports past 5 a day", "429", answerReport);
// The same burst with a different made-up x-forwarded-for on each call must still be
// limited: the per-IP key has to come from the address Base44's proxy records, not one the
// caller sets (phase-10-review item 8; clientIp in base44/shared/access.ts).
for (let i = 0; i < 5; i++) await anon("report_content", answerReport, spoofedIp());
await t("report_content", "spoof", "signed-out reports past 5 a day, new x-forwarded-for each call", "429", answerReport);

const failed = results.filter((r) => !r.pass);
// Release the brand this run created: mark its owner membership removed (nothing is
// deleted), so the account stays under the per-owner brand cap for the next run.
if (secBrandId) {
  for (const m of await E.BrandMember.filter({ brand_id: secBrandId, user_id: me.id, status: "active" })) await E.BrandMember.update(m.id, { status: "removed" });
}
console.log(JSON.stringify({ summary: { cases: results.length, passed: results.length - failed.length, failed: failed.length, functions: new Set(results.map((r) => r.fn)).size } }));
