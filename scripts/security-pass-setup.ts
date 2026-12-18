// Security pass v1, the privileged step (Phase 10 card 6, 2026-12-17). Staging only.
//
// Why this exists: on 2026-12-17 Base44 stopped letting the app owner (an app admin) read or
// write tables whose rls is false. A plain `base44 exec` (the owner) now gets 0 rows from every
// such table and a 403 on create; only `exec --privileged` (the service role) reaches them. So
// the Base44 pass is split in two (docs/build/security-pass-v1.md, "How to run each"):
//   1. this script, with --privileged: the linked-app guard, every test row the pass needs
//      (the stranger's records, the owner's own test records, before-snapshots), written to a
//      JSON file of ids;
//   2. app/scripts/security-pass.ts, WITHOUT --privileged: the owner, function calls only. When
//      a case must change or read a table (a mid-run toggle, a check of what a call stored), it
//      runs this same script again with SECPASS_STEP=ops, which does just those table calls and
//      hands the result back through a file. The cleanups and the table checks that hold at the
//      end of the run go in one last ops call.
//
// Run from a folder linked to the staging app (never the live app):
//   cd <a folder whose base44/config links app 6b21da7c6f573b9c70fef2b5>
//   cat <repo>/app/scripts/security-pass-setup.ts | SECPASS_SETUP=<dir>/secpass-setup.json npx -y base44@latest exec --privileged
// It prints one line, SETUP {...} (ids and counts only), and writes the same JSON to
// SECPASS_SETUP. base44.auth.me() doesn't work with --privileged: the owner is found as the
// user_id of STAGING_CREATOR (the owner's creator profile), and the main run checks that it is
// the signed-in owner.
//
// Everything written is a SECURITY TEST / sec_test_* row on staging, retired by status, never
// deleted. The one exception: the ops step deletes rows the main run's closure case planted on
// purpose (AnswerStatDaily with answer_id "sec-closure-probe"), and only if Base44 let the
// owner write one, which would be a failure of that case.

const STAGING_APP_ID = "6b21da7c6f573b9c70fef2b5";
const STAGING_BRAND = "6b21fac6c889e5318f78436c"; // Staging Test Brand (owner is a member)
const STAGING_CREATOR = "6b21fac80666b6eb6269d1cb"; // the owner's creator profile
const STRANGER_USER = "sec_test_stranger_user"; // not a real account
const SUSPENDED_USER = "sec_test_suspended_user"; // not a real account
const ONBOARDING_USER = "sec_test_onboarding_user"; // not a real account
// The legal DRAFT versions (Phase 10 card 5): the same as in security-pass.ts, app/base44/shared/v1/legal.ts
// and app/src/legal/legal.js (base44-legal-check.ts compares them).
const LEGAL = { terms: "terms-v1-draft-2026-12", privacy: "privacy-v1-draft-2026-12", creator: "creator-v1-draft-2026-12", brand: "brand-v1-draft-2026-12" };
const CLOSURE_PROBE = "sec-closure-probe";
const STEP = Deno.env.get("SECPASS_STEP") ?? "setup";

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
// Base44's own throttle (about 140 entity reads a minute): wait 61 s and try once more.
let throttleRetries = 0;
const isThrottleError = (e: any) => {
  const s = e?.status ?? e?.response?.status;
  return s === 503 || (s === 429 && (e?.response?.data?.code ?? e?.data?.code) !== "rate_limited") || /temporar|too many requests|rate.?limit/i.test(String(e?.message ?? ""));
};
async function retryOnThrottle<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (e) {
    if (!isThrottleError(e)) throw e;
    throttleRetries++;
    console.log(JSON.stringify({ note: "platform throttle on an entity call: waiting 61 s, then once more" }));
    await sleep(61_000);
    return await f();
  }
}
const wrapEntity = (ent: any) => new Proxy(ent, { get: (t: any, m: any) => (typeof t[m] === "function" ? (...a: any[]) => retryOnThrottle(() => t[m](...a)) : t[m]) });
const E: any = new Proxy(base44.entities, { get: (t: any, name: any) => wrapEntity(t[name]) });

// ---------- the linked-app guard: staging's app id, and the staging-only brand ----------
const linked = (base44 as any).getConfig?.()?.appId ?? null;
const stop = (why: string) => {
  console.log(JSON.stringify({ stopped: why, linked_app: linked }));
  Deno.exit(1);
};
if (linked !== STAGING_APP_ID) stop("this exec folder isn't linked to the staging app");
const [stagingBrand]: any[] = await E.Brand.filter({ id: STAGING_BRAND });
if (!stagingBrand || stagingBrand.name !== "Staging Test Brand") stop("the staging-only brand isn't on the linked app (run this step with --privileged)");

// ---------- SECPASS_STEP=ops: the main run's table calls, in order ----------
// SECPASS_OPS names a JSON file: [{ op, entity, ... }]. Ops:
//   filter        { entity, query, sort?, limit? }  → the rows
//   update        { entity, id, data }              → the id
//   update_where  { entity, query, data }           → how many rows were updated
//   delete_probe  {}  → deletes AnswerStatDaily rows with answer_id CLOSURE_PROBE (only those), → how many
// A failing op answers { error: <status or message> } and the rest still run (cleanups must).
// The results go to SECPASS_OPS_OUT; nothing but a count is printed.
if (STEP === "ops") {
  const opsPath = Deno.env.get("SECPASS_OPS") ?? "";
  const outPath = Deno.env.get("SECPASS_OPS_OUT") ?? "";
  if (!opsPath || !outPath) stop("SECPASS_OPS and SECPASS_OPS_OUT must name files");
  const ops: any[] = JSON.parse(await Deno.readTextFile(opsPath));
  const TABLES = new Set(["Answer", "AnswerStatDaily", "AuditLog", "Block", "Brand", "BrandMember", "BrandProduct", "BrandQuestion", "Conversation", "CreatorProfile", "FilmTask", "LegalAcceptance", "MarketRecord", "Message", "Notification", "Ownership", "Posting", "QuestionGroup", "Report", "StaffMember", "Submission", "Suspension"]);
  const results: any[] = [];
  let failed = 0;
  for (const op of ops) {
    try {
      if (op.op === "delete_probe") {
        const rows = await E.AnswerStatDaily.filter({ answer_id: CLOSURE_PROBE });
        for (const r of rows) await E.AnswerStatDaily.delete(r.id);
        results.push(rows.length);
        continue;
      }
      if (!TABLES.has(op.entity)) throw new Error(`table ${op.entity} isn't one the pass uses`);
      const ent = E[op.entity];
      if (op.op === "filter") results.push(await ent.filter(op.query, op.sort, op.limit));
      else if (op.op === "update") results.push((await ent.update(op.id, op.data))?.id ?? null);
      else if (op.op === "update_where") {
        const rows = await ent.filter(op.query);
        for (const r of rows) await ent.update(r.id, op.data);
        results.push(rows.length);
      } else throw new Error(`unknown op ${op.op}`);
    } catch (e: any) {
      failed++;
      results.push({ error: e?.status ?? e?.response?.status ?? String(e?.message ?? e).slice(0, 120) });
    }
  }
  await Deno.writeTextFile(outPath, JSON.stringify({ ok: true, results }));
  console.log(JSON.stringify({ ops: ops.length, failed, throttle_retries: throttleRetries }));
  Deno.exit(0);
}
if (STEP !== "setup") stop(`unknown SECPASS_STEP ${STEP}`);

// ---------- SECPASS_STEP=setup (the default) ----------
const SETUP_PATH = Deno.env.get("SECPASS_SETUP") ?? "";
if (!SETUP_PATH) stop("set SECPASS_SETUP to the JSON file this step writes");
async function one(entity: any, query: any, row: any) {
  const [found] = await entity.filter(query);
  return found ?? (await entity.create(row));
}

// The owner: STAGING_CREATOR is the owner's creator profile (the main run checks the id
// against base44.auth.me()).
const [ownerProfile]: any[] = await E.CreatorProfile.filter({ id: STAGING_CREATOR });
if (!ownerProfile?.user_id) stop("the owner's creator profile (STAGING_CREATOR) isn't there");
const ownerId: string = ownerProfile.user_id;
const [ownerUser]: any[] = await E.User.filter({ id: ownerId });
const ownerEmail = String(ownerUser?.email ?? "").trim().toLowerCase();

// The stranger's records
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
// Phase 10 card 4: a suspended brand and creator (already in the old marketplace, as if bridged
// before the suspension) and a creator still onboarding (never bridged).
const suspendedBrand = await one(E.Brand, { slug: "sec-test-suspended" }, { name: "SECURITY TEST suspended brand", slug: "sec-test-suspended", status: "suspended", is_demo: false, wallet_available_cents: 0, wallet_reserved_cents: 0 });
const suspendedCreator = await one(E.CreatorProfile, { user_id: SUSPENDED_USER }, { user_id: SUSPENDED_USER, first_name: "Suspended", status: "suspended", region: "Test area", stats: {}, earnings: {} });
const onboardingCreator = await one(E.CreatorProfile, { user_id: ONBOARDING_USER }, { user_id: ONBOARDING_USER, first_name: "Onboarding", status: "onboarding", stats: {}, earnings: {} });
await one(E.MarketRecord, { collection: "brands", record_id: suspendedBrand.id }, { collection: "brands", record_id: suspendedBrand.id, payload: JSON.stringify({ id: suspendedBrand.id, name: "SECURITY TEST suspended brand", is_verified: false, niches: [], logo_color: "#000000", created_at: ts }) });
await one(E.MarketRecord, { collection: "creators", record_id: suspendedCreator.id }, { collection: "creators", record_id: suspendedCreator.id, payload: JSON.stringify({ id: suspendedCreator.id, name: "Suspended", handle: "", location: "Test area", categories: [], platforms: [], stats: { views: 0, engagement_rate: 0, posts: 0, approved: 0, rejected: 0 }, rating: { score: 0, count: 0 }, tier: "new", is_verified: false, videos: [], joined_at: ts }) });

// The owner's brand (as owner) and the stranger's member row
const [myOwner] = await E.BrandMember.filter({ user_id: ownerId, role: "owner", status: "active" });
const MB = myOwner?.brand_id ?? null;
const [strangerMember] = await E.BrandMember.filter({ brand_id: SB, user_id: STRANGER_USER });
const [mbBefore] = MB ? await E.Brand.filter({ id: MB }) : [];

// ---------- Phase 10 card 5: legal acceptance ----------
// The gates are checked before the owner accepts, so the owner's acceptances of the current
// versions from earlier runs are marked retired first (retired_at / retired_by, which the server
// skips). The version and every other field stay as accepted, nothing is deleted, and each
// retirement writes an AuditLog row. No case the main run makes before its legal block is gated
// on the terms (only create_topup, create_video_upload, retry_submission, publish_posting,
// approve_submissions and review_submission_v1 are), so retiring here is the same as retiring there.
let legalRetired = 0;
{
  const current = Object.values(LEGAL);
  const OLD_SUFFIX = "~retired-by-secpass"; // how runs before the card 5 fix retired rows: undone below
  const retiredAt = new Date().toISOString();
  for (const old of await E.LegalAcceptance.filter({ user_id: ownerId }, "-created_date", 200)) {
    const renamed = typeof old.version === "string" && old.version.endsWith(OLD_SUFFIX);
    if (!renamed && (old.retired_at || !current.includes(old.version))) continue;
    const patch: Record<string, string> = renamed
      ? { version: old.version.slice(0, -OLD_SUFFIX.length), retired_at: retiredAt, retired_by: "security-pass (an earlier run renamed its version)" }
      : { retired_at: retiredAt, retired_by: "security-pass" };
    await E.LegalAcceptance.update(old.id, patch);
    await E.AuditLog.create({ actor_user_id: ownerId, action: "legal.retire_for_test", target_kind: "user", target_id: ownerId, before: { acceptance_id: old.id, version: old.version }, after: { acceptance_id: old.id, ...patch } });
    legalRetired++;
  }
}
// The money gates are aimed at records where a missing gate would still change nothing: a
// posting of STAGING_BRAND that isn't a draft, and a video on one of them that isn't Ready.
const myPostings = (await E.Posting.filter({ brand_id: STAGING_BRAND }, "-created_date", 50)).filter((p: any) => !p.is_demo);
const gatePosting = myPostings.find((p: any) => p.status !== "draft") ?? null;
const postingIds = new Set(myPostings.map((p: any) => p.id));
const notReady = (await E.Submission.filter({ brand_id: STAGING_BRAND }, "-created_date", 50)).find((x: any) => !x.is_demo && x.status !== "ready" && postingIds.has(x.posting_id)) ?? null;

// ---------- the stranger's brand records ----------
const strangerProduct = await one(E.BrandProduct, { brand_id: SB, title: "SECURITY TEST stranger product" }, { brand_id: SB, title: "SECURITY TEST stranger product", source: "manual", status: "active", variants: [] });
const strangerQuestion = await one(E.BrandQuestion, { brand_id: SB, text: "SECURITY TEST stranger question?" }, { brand_id: SB, product_id: strangerProduct.id, text: "SECURITY TEST stranger question?", status: "suggested", origin: "typed", times_asked: 0, examples: [], askers: [{ email: "stranger-shopper@example.invalid" }] });
const inTenDays = new Date(Date.now() + 10 * 86_400_000).toISOString();
const postingBrief = { requirements: ["Show how it fits you"], shot_list: ["0-5s: say your size"], avoid: [] };
const strangerPosting = await one(E.Posting, { brand_id: SB, question_id: strangerQuestion.id }, { brand_id: SB, product_id: strangerProduct.id, question_id: strangerQuestion.id, brief: { requirements: ["Show your fit"], shot_list: ["0-5s: say your height"], avoid: [] }, match: [], price_cents: 2500, answers_wanted: 1, submission_cap: 5, deadline_at: inTenDays, status: "draft", funding: "manual" });

// ---------- the owner's creator profile ----------
const creatorBefore = { payouts_ready: ownerProfile.payouts_ready ?? null, payout_status: ownerProfile.payout_status ?? null, payout_prompted_at: ownerProfile.payout_prompted_at ?? null, money_version: ownerProfile.money_version ?? null };
await E.CreatorProfile.update(STAGING_CREATOR, { intro: { status: "none" } }); // a real intro upload (card 4 tests) would mask the intro case
const SEC_ITEM = "SECURITY TEST item";
const [secItem] = await E.Ownership.filter({ creator_id: STAGING_CREATOR, item_label: SEC_ITEM });
const strangerItem = await one(E.Ownership, { creator_id: SC, item_label: "SECURITY TEST stranger item" }, { creator_id: SC, item_label: "SECURITY TEST stranger item", visibility: "brands_applied", proof: { status: "none" }, is_demo: false });
const usedItem = await one(E.Ownership, { creator_id: STAGING_CREATOR, item_label: "SECURITY TEST item in use" }, { creator_id: STAGING_CREATOR, item_label: "SECURITY TEST item in use", visibility: "brands_applied", proof: { status: "none" }, is_demo: false });
await one(E.Submission, { ownership_id: usedItem.id }, { posting_id: "sec-posting", brand_id: SB, creator_id: STAGING_CREATOR, ownership_id: usedItem.id, attempt: 1, status: "ready", money_state: "none", is_demo: false });

// Phase 4 card 5: creator profile privacy. The stranger's attributes, one per visibility; and a
// video the stranger sent my brand, kept "uploading" (it doesn't count) until the main run sets
// it "ready" for one case and back.
await E.CreatorProfile.update(SC, { status: "active", region: "Test area", age_range: "25-34", attributes: [
  { key: "top_size", value: "M", visibility: "public" },
  { key: "height_cm", value: "196", visibility: "brands_applied" },
  { key: "shoe_size_us", value: "11", visibility: "hidden" },
] });
const sentToMe = await one(E.Submission, { posting_id: "sec-profile-posting", creator_id: SC }, { posting_id: "sec-profile-posting", brand_id: STAGING_BRAND, creator_id: SC, status: "uploading", attempt: 1 });
if (sentToMe.status !== "uploading") await E.Submission.update(sentToMe.id, { status: "uploading" });

// ---------- jobs, videos and answers ----------
const openPosting = (await E.Posting.filter({ status: "open" }, "-created_date", 1))[0] ?? null;
const strangerSub = await one(E.Submission, { creator_id: SC, status: "checking" }, { posting_id: "0".repeat(24), brand_id: SB, creator_id: SC, attempt: 1, status: "checking", price_cents: 2500, fee_cents: 0, money_state: "none" });
const strangerDraft = await one(E.Posting, { brand_id: SB, status: "draft" }, { brand_id: SB, product_id: "0".repeat(24), question_id: "0".repeat(24), status: "draft", price_cents: 2500, fee_cents: 0, answers_wanted: 1, deadline_at: new Date(Date.now() + 30 * 86400_000).toISOString(), match: [] });
const strangerOnOpen = openPosting ? await one(E.Submission, { creator_id: SC, posting_id: openPosting.id, status: "checking" }, { posting_id: openPosting.id, brand_id: SB, creator_id: SC, attempt: 1, status: "checking", price_cents: 2500, fee_cents: 0, money_state: "none", mux: { provider: "dev", file_url: "https://base44.app/sec-stranger.mp4" } }) : null;
const demoReady = (await E.Submission.filter({ is_demo: true, status: "ready" }, "-created_date", 1))[0] ?? null;

// Phase 10 card 4: the owner's own test product, question and draft posting (reused every run),
// with a ready video by the owner's creator and a ready video of the stranger's brand on it.
const OB = STAGING_BRAND;
const ownProduct = await one(E.BrandProduct, { brand_id: OB, title: "SECURITY TEST own product" }, { brand_id: OB, title: "SECURITY TEST own product", source: "manual", status: "active", variants: [] });
await E.BrandProduct.update(ownProduct.id, { status: "active", source: "manual", is_demo: false });
const ownQuestion = await one(E.BrandQuestion, { brand_id: OB, text: "SECURITY TEST own question?" }, { brand_id: OB, product_id: ownProduct.id, text: "SECURITY TEST own question?", status: "verified", origin: "typed", times_asked: 0, examples: [] });
if (ownQuestion.status !== "verified") await E.BrandQuestion.update(ownQuestion.id, { status: "verified" });
const ownPosting = await one(E.Posting, { brand_id: OB, question_id: ownQuestion.id }, { brand_id: OB, product_id: ownProduct.id, question_id: ownQuestion.id, brief: postingBrief, match: [], price_cents: 2500, answers_wanted: 1, submission_cap: 5, deadline_at: inTenDays, status: "draft", funding: "manual", spots_taken: 0, approved_count: 0, reserved_cents: 0 });
await E.Posting.update(ownPosting.id, { status: "draft", funding: "manual", price_cents: 2500, deadline_at: inTenDays, reserved_cents: 0, spots_taken: 0, approved_count: 0, product_id: ownProduct.id, brand_id: OB });
const ownReady = await one(E.Submission, { posting_id: ownPosting.id, creator_id: STAGING_CREATOR }, { posting_id: ownPosting.id, brand_id: OB, creator_id: STAGING_CREATOR, attempt: 1, status: "ready", price_cents: 2500, fee_cents: 0, money_state: "none", is_demo: false });
const strangerOnMine = await one(E.Submission, { posting_id: ownPosting.id, creator_id: SC }, { posting_id: ownPosting.id, brand_id: SB, creator_id: SC, attempt: 1, status: "ready", price_cents: 2500, fee_cents: 0, money_state: "none", is_demo: false });
await E.Submission.update(ownReady.id, { status: "ready", price_cents: 2500, money_state: "none" });
await E.Submission.update(strangerOnMine.id, { status: "ready", brand_id: SB, money_state: "none" });
// The positive side of the image-host rule reuses a staging upload already on a row (a brand
// logo or a proof photo); the main run puts the product's old image back.
const STAGING_FILES = `https://base44.app/api/apps/${STAGING_APP_ID}/files/`;
const candidates = [
  ...(await E.Brand.filter({ is_demo: false }, "-updated_date", 50)).map((b: any) => b.logo_url),
  ...(await E.Ownership.list("-updated_date", 50)).map((o: any) => o.proof?.photo_url),
];
const uploadedImage = candidates.find((u) => typeof u === "string" && u.startsWith(STAGING_FILES) && /\.(png|jpe?g|webp|gif)$/i.test(u)) ?? null;
const [ownProductNow] = await E.BrandProduct.filter({ id: ownProduct.id });

// Phase 7: answers and the widget
const strangerAnswer = await one(E.Answer, { brand_id: SB, posting_id: strangerPosting.id }, { brand_id: SB, posting_id: strangerPosting.id, submission_id: strangerSub.id, creator_id: SC, status: "ready", disclosure: "Paid by SECURITY TEST stranger brand", placements: [], public: { provider: "dev", file_url: "https://example.invalid/private.mp4" }, totals: { plays: 0, watch_ms: 0, add_to_cart: 0 } });
const demoAnswer = (await E.Answer.filter({ is_demo: true }, "-created_date", 1))[0] ?? null;
const STRANGER_KEY = "SecTestStrangerKey234567";
if (strangerBrand.widget_key !== STRANGER_KEY) await E.Brand.update(SB, { widget_key: STRANGER_KEY });
await E.BrandProduct.update(strangerProduct.id, { url: "https://sec-test-stranger.example/products/private" });
const ownAnswer = await one(E.Answer, { brand_id: OB, posting_id: ownPosting.id, submission_id: ownReady.id }, { brand_id: OB, posting_id: ownPosting.id, submission_id: ownReady.id, creator_id: STAGING_CREATOR, status: "withdrawn", disclosure: "Paid by Staging Test Brand", placements: [], public: { provider: "dev", file_url: "https://example.invalid/sec-own.mp4" }, totals: { plays: 0, watch_ms: 0, add_to_cart: 0 }, is_demo: false });
if (!["ready", "withdrawn"].includes(ownAnswer.status) || ownAnswer.removed_by_admin) await E.Answer.update(ownAnswer.id, { status: "withdrawn", placements: [], removed_by_admin: false });

// The publish probe: a fresh question and draft posting each run (publishing is one-shot). The
// main run publishes, pauses and cancels it, and its last ops call retires it. A probe an earlier
// setup made that no run used is still a draft: retire it here first.
const PROBE_PREFIX = "SECURITY TEST publish probe";
let staleProbes = 0;
for (const q of await E.BrandQuestion.filter({ brand_id: OB, status: "verified" }, "-created_date", 200)) {
  if (!String(q.text ?? "").startsWith(PROBE_PREFIX)) continue;
  for (const p of await E.Posting.filter({ brand_id: OB, question_id: q.id, status: "draft" })) {
    await E.Posting.update(p.id, { status: "cancelled" });
    staleProbes++;
  }
  await E.BrandQuestion.update(q.id, { status: "rejected" });
}
const stamp = new Date().toISOString().slice(0, 16);
const probeQ = await E.BrandQuestion.create({ brand_id: OB, product_id: ownProduct.id, text: `${PROBE_PREFIX} ${stamp}?`, status: "verified", origin: "typed", times_asked: 0, examples: [] });
const probe = await E.Posting.create({ brand_id: OB, product_id: ownProduct.id, question_id: probeQ.id, brief: postingBrief, match: [], price_cents: 2500, answers_wanted: 1, submission_cap: 5, deadline_at: inTenDays, status: "draft", funding: "manual", spots_taken: 0, approved_count: 0, reserved_cents: 0, is_demo: false });

// Phase 6 card 3: v1 messages
const strangerConvo = await one(E.Conversation, { brand_id: SB, creator_id: SC }, { brand_id: SB, creator_id: SC, status: "open", unread_brand: 0, unread_creator: 1, last_preview: "private" });
await one(E.Message, { conversation_id: strangerConvo.id }, { conversation_id: strangerConvo.id, sender: "brand", sender_user_id: "sec:stranger", body: "private" });
const [strangerMsg] = await E.Message.filter({ conversation_id: strangerConvo.id }, "-created_date", 1);
const blockedConvo = await one(E.Conversation, { brand_id: STAGING_BRAND, creator_id: STAGING_CREATOR }, { brand_id: STAGING_BRAND, creator_id: STAGING_CREATOR, status: "blocked", unread_brand: 0, unread_creator: 0 });
if (blockedConvo.status !== "blocked") await E.Conversation.update(blockedConvo.id, { status: "blocked" });
const demoConvo = (await E.Conversation.filter({ is_demo: true }, "-created_date", 1))[0] ?? null;

// Phase 10 card 1: the admin page
const resolvedReport = await one(E.Report, { reporter_user_id: STRANGER_USER, target_kind: "posting", target_id: strangerPosting.id, status: "resolved" }, { reporter_user_id: STRANGER_USER, target_kind: "posting", target_id: strangerPosting.id, reason_code: "spam", status: "resolved", resolution: "dismissed" });
// Demo postings answer not_found on purpose, so admin_money give_back needs a real open posting.
const liveOpenPosting = (await E.Posting.filter({ status: "open" }, "-created_date", 50)).find((p: any) => !p.is_demo) ?? null;
const [mbBrand] = MB ? await E.Brand.filter({ id: MB }) : [];

// Phase 10 card 4 review: Oasis staff cases. The owner is made staff of the own SECURITY TEST
// retailer only while those cases run (the main run asks an ops call to link and then retire
// the StaffMember row, by pointing it at a placeholder address; nothing is deleted).
const RETIRED_STAFF = "retired-sec-staff@example.invalid";
const ownRetailer = await one(E.Retailer, { slug: "sec-test-own-retailer" }, { name: "SECURITY TEST own retailer", slug: "sec-test-own-retailer", is_demo: false });
const otherRetailer = await one(E.Retailer, { slug: "sec-test-other-retailer" }, { name: "SECURITY TEST other retailer", slug: "sec-test-other-retailer", is_demo: false });
const otherProduct = await one(E.Product, { retailer_id: otherRetailer.id, product_key: "sec-test-other" }, { retailer_id: otherRetailer.id, product_key: "sec-test-other", variant_key: "default", display_name: "SECURITY TEST other product", is_active: true, is_demo: false });
const otherGroup = await one(E.QuestionGroup, { retailer_id: otherRetailer.id, product_id: otherProduct.id }, { retailer_id: otherRetailer.id, product_id: otherProduct.id, status: "suggested", origin: "fixture", member_question_ids: [], representative_question: "SECURITY TEST other retailer's question?" });
const otherTask = await one(E.FilmTask, { retailer_id: otherRetailer.id, group_id: otherGroup.id }, { retailer_id: otherRetailer.id, group_id: otherGroup.id, product_id: otherProduct.id, status: "approved", contributor_email: "stranger@example.invalid", brief: "SECURITY TEST" });
if (otherGroup.status !== "suggested") await E.QuestionGroup.update(otherGroup.id, { status: "suggested" });
if (otherTask.status !== "approved") await E.FilmTask.update(otherTask.id, { status: "approved" });
const staffRow = await one(E.StaffMember, { retailer_id: ownRetailer.id }, { retailer_id: ownRetailer.id, user_email: RETIRED_STAFF });
if (staffRow.user_email !== RETIRED_STAFF) await E.StaffMember.update(staffRow.id, { user_email: RETIRED_STAFF }); // a run that stopped part way
const ownerStaffElsewhere = ownerEmail ? (await E.StaffMember.filter({ user_email: ownerEmail })).filter((r: any) => r.id !== staffRow.id).length : 0;

// ---------- what the main run's closure cases can see (Phase 10 card 6 review) ----------
// How many rows the service role sees in each table the closure cases read as the owner (up to
// 50, as the cases read), and how many users other than the owner. A closure case whose table
// is empty here (or, for User, holds only the owner) passes whatever Base44 does, so the main
// run labels it "not meaningful" instead of pass. -1: the count failed (the case then counts).
const closureCounts: Record<string, number> = {};
const countOr = async (f: () => Promise<any[]>) => {
  try {
    return (await f()).length;
  } catch {
    return -1;
  }
};
for (const table of ["Brand", "Posting", "Submission", "CreatorProfile", "AuditLog", "OperationLog", "LegalAcceptance", "BrandMember"]) {
  closureCounts[table] = await countOr(() => E[table].list("-created_date", 50));
}
closureCounts.User_others = await countOr(async () => (await E.User.list("-created_date", 50)).filter((u: any) => u.id !== ownerId));
closureCounts.User_other_admins = await countOr(async () => (await E.User.filter({ role: "admin" })).filter((u: any) => u.id !== ownerId));

// ---------- public by design ----------
const demoBrand = (await E.Brand.filter({ is_demo: true }, "-created_date", 1))[0] ?? null;

const S = {
  created_at: new Date().toISOString(),
  app_id: linked,
  owner_id: ownerId,
  owner_email_found: !!ownerEmail,
  SB,
  SC,
  stranger_note: strangerNote.id,
  stranger_member: strangerMember?.id ?? null,
  suspended_brand: suspendedBrand.id,
  suspended_creator: suspendedCreator.id,
  onboarding_creator: onboardingCreator.id,
  MB,
  mb_before: mbBefore ? { name: mbBefore.name ?? null, wallet_available_cents: mbBefore.wallet_available_cents ?? 0 } : null,
  mb_money_approved: !!mbBrand?.money_approved,
  legal_retired: legalRetired,
  gate_posting: gatePosting?.id ?? null,
  not_ready: notReady?.id ?? null,
  stranger_product: strangerProduct.id,
  stranger_question: strangerQuestion.id,
  stranger_posting: { id: strangerPosting.id, status: strangerPosting.status },
  creator_before: creatorBefore,
  sec_item_exists: !!secItem,
  stranger_item: strangerItem.id,
  used_item: usedItem.id,
  sent_to_me: sentToMe.id,
  open_posting: openPosting ? { id: openPosting.id, brand_id: openPosting.brand_id } : null,
  stranger_sub: strangerSub.id,
  stranger_draft: strangerDraft.id,
  stranger_on_open: strangerOnOpen?.id ?? null,
  demo_ready: demoReady?.id ?? null,
  own_product: ownProduct.id,
  own_question: ownQuestion.id,
  own_posting: ownPosting.id,
  own_ready: ownReady.id,
  stranger_on_mine: strangerOnMine.id,
  uploaded_image: uploadedImage,
  own_product_image: ownProductNow?.image_url ?? null,
  stranger_answer: strangerAnswer.id,
  demo_answer: demoAnswer?.id ?? null,
  stranger_key: STRANGER_KEY,
  own_answer: ownAnswer.id,
  probe: { question: probeQ.id, posting: probe.id },
  stale_probes_retired: staleProbes,
  stranger_convo: strangerConvo.id,
  stranger_msg: strangerMsg?.id ?? null,
  blocked_convo: blockedConvo.id,
  demo_convo: demoConvo?.id ?? null,
  resolved_report: resolvedReport.id,
  live_open_posting: liveOpenPosting?.id ?? null,
  staff: { own_retailer: ownRetailer.id, other_retailer: otherRetailer.id, other_product: otherProduct.id, other_group: otherGroup.id, other_task: otherTask.id, staff_row: staffRow.id, retired_email: RETIRED_STAFF, owner_staff_elsewhere: ownerStaffElsewhere },
  demo_brand: demoBrand?.id ?? null,
  staging_brand_status: stagingBrand.status,
  closure_counts: closureCounts,
  throttle_retries: throttleRetries,
};
await Deno.writeTextFile(SETUP_PATH, JSON.stringify(S, null, 1));
console.log(`SETUP ${JSON.stringify({ written_to: SETUP_PATH, owner_found: true, legal_retired: legalRetired, stale_probes_retired: staleProbes, ids: Object.keys(S).length, closure_counts: closureCounts, throttle_retries: throttleRetries })}`);
Deno.exit(0);
