// The v1 demo world: the same 6 brands, 10 jobs and 12 creators as the marketplace
// fixtures, written into the v1 tables. Every row has is_demo: true (AnswerStatDaily
// has no such field; its rows hang off demo answers). Demo people are not Base44
// users, so their user_id is "demo:<fixture id>" and can never match a real account.
//
//   seedDemoWorld(db)   fills the tables; refuses if demo rows already exist
//   resetDemo(db)       deletes every demo row (and the stats of demo answers)
//   assertNotLive(req)  throws on the live app; both functions call it first
import { ApiError } from "../response.ts";
import * as fx from "../market/fixtures.ts";

// What a video that passed looks like while the AI keys are blank: the fixed gates pass
// and a person checks the AI items.
const DEMO_PASSED_CHECK = {
  status: "needs_review",
  human_needed: true,
  model: "none",
  items: [
    { criterion: "length", status: "pass", confidence: 1, evidence: { quote: "24.0 s" }, reason_code: "too_short" },
    { criterion: "orientation", status: "pass", confidence: 1, evidence: { quote: "1080x1920" }, reason_code: "not_vertical" },
    { criterion: "audio", status: "pass", confidence: 1, evidence: {}, reason_code: "no_audio" },
    { criterion: "duplicate", status: "pass", confidence: 1, evidence: {}, reason_code: "duplicate" },
    { criterion: "product_visible", status: "needs_review", confidence: 0, evidence: {}, reason_code: "product_not_visible" },
    { criterion: "question_answered", status: "needs_review", confidence: 0, evidence: {}, reason_code: "question_not_answered" },
  ],
};

export const LIVE_APP_ID = "6b1c17f2a584f8128e13c656";
const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 11);
const ago = (days) => new Date(NOW - days * DAY).toISOString();
const ahead = (days) => new Date(NOW + days * DAY).toISOString();

// Refuses on the live app, and when the app can't be told (no header).
export function assertNotLive(req) {
  const appId = req?.headers?.get("Base44-App-Id") ?? null;
  if (!appId || appId === LIVE_APP_ID) {
    throw new ApiError("forbidden", "Demo data can't be written to or cleared from the live app.", { reason: "live_app" });
  }
  return appId;
}

// The tables holding demo rows, in the order they're created (reset deletes in reverse).
export const DEMO_TABLES = ["Brand", "BrandMember", "BrandProduct", "BrandQuestion", "Posting", "CreatorProfile", "Ownership", "Submission", "Answer", "Conversation", "Message", "Notification"];

// What each fixture job is about: the product and the question shoppers ask.
const JOBS = {
  campaign_northwind_morning: { product: "Ethiopia Yirgacheffe beans, 12 oz", question: "Is it too bitter to drink black?", asked: 31 },
  campaign_lumen_routine: { product: "Calm Night Serum", question: "Does it sting on sensitive skin?", asked: 48 },
  campaign_trailhead_fit: { product: "Trailhead Camera Bag 22L", question: "Does a full-frame camera with a 24-70 fit?", asked: 40 },
  campaign_pixelpaws_feeder: { product: "Pixel Paws Smart Feeder", question: "Can a determined cat break into it?", asked: 22 },
  campaign_fable_30day: { product: "Fable 30-Day Program", question: "Can a total beginner keep up?", asked: 18 },
  campaign_coinlane_save: { product: "Coinlane auto-save", question: "Does auto-save work with a credit union account?", asked: 12 },
  campaign_northwind_gift: { product: "Holiday Gift Box", question: "What's actually inside the box?", asked: 27 },
  campaign_lumen_spf: { product: "Daily Mineral SPF 40", question: "Does it pill under makeup?", asked: 36 },
  campaign_trailhead_trip: { product: "Trailhead Weekender 35L", question: "Does it fit as an airline personal item?", asked: 44 },
  campaign_eli_gaming: { product: "Pixel Paws Pet Cam", question: "Is the night view clear enough to see your pet?", asked: 15 },
};

// Questions found for brands but not yet verified (the "verify on your page" step).
// Each has where it was found, a score and real-looking quotes; one is a prediction.
const SUGGESTED = [
  {
    brand: "brand_trailhead", job: "campaign_trailhead_fit", text: "Is it waterproof in heavy rain?", asked: 19, score: 71, sources: ["review", "paa"],
    quotes: [["review", "Got caught in a downpour and my laptop stayed dry. Not sure it would survive a full day though?"], ["paa", "Is the Trailhead camera bag waterproof?"], ["review", "Is the zipper sealed or just the fabric?"]],
  },
  {
    brand: "brand_trailhead", job: "campaign_trailhead_trip", text: "Does a 16-inch laptop fit in the sleeve?", asked: 26, score: 83, sources: ["faq", "review", "csv", "widget"],
    quotes: [["widget", "Will my 16 inch MacBook Pro fit in the laptop sleeve?"], ["csv", "Does the sleeve fit a 16in laptop with a case on?"], ["review", "Wish I'd known before buying whether a 16 inch fits."], ["faq", "What size laptop fits in the Weekender?"], ["review", "Fits my 15 inch fine, would a 16 fit?"]],
  },
  {
    brand: "brand_lumen", job: "campaign_lumen_spf", text: "Does it leave a white cast on darker skin?", asked: 33, score: 88, sources: ["review", "paa", "widget"],
    quotes: [["review", "Does this leave a white cast on deep skin tones? Most SPFs do on me."], ["paa", "Does Lumen SPF leave a white cast?"]],
  },
  { brand: "brand_trailhead", job: "campaign_trailhead_trip", text: "Can it be carried as a backpack?", asked: 0, score: 22, sources: ["predicted"], predicted: true, quotes: [] },
];

// Submissions: the fixture videos (approved / in review / changes requested) plus one
// per fixture applicant, spread so every v1 stage appears at least once.
const SUBS = [
  { key: "sub_2", job: "campaign_northwind_morning", creator: "creator_priya", status: "approved", days: 3 },
  { key: "sub_4", job: "campaign_trailhead_trip", creator: "creator_hana", status: "approved", days: 12 },
  { key: "sub_5", job: "campaign_trailhead_trip", creator: "creator_hana", status: "approved", days: 10, attempt: 2 },
  { key: "sub_1", job: "campaign_lumen_routine", creator: "creator_maya", status: "ready", days: 0.4 },
  { key: "sub_6", job: "campaign_trailhead_trip", creator: "creator_omar", status: "ready", days: 1 },
  { key: "sub_3", job: "campaign_pixelpaws_feeder", creator: "creator_nina", status: "changes_requested", days: 4, changes: "Can you show Biscuit actually eating from it?" },
  { key: "app_1", job: "campaign_trailhead_fit", creator: "creator_leo", status: "ready", days: 1 },
  { key: "app_2", job: "campaign_trailhead_fit", creator: "creator_jordan", status: "checking", days: 0.1 },
  { key: "app_3", job: "campaign_trailhead_fit", creator: "creator_omar", status: "failed_check", days: 2, check: "no_audio" },
  { key: "app_5", job: "campaign_lumen_routine", creator: "creator_zoe", status: "processing", days: 0.05 },
  { key: "app_7", job: "campaign_northwind_morning", creator: "creator_marco", status: "declined", days: 2, decline: "off_topic" },
  { key: "app_11", job: "campaign_trailhead_trip", creator: "creator_ava", status: "uploading", days: 0.02 },
  { key: "x_1", job: "campaign_northwind_morning", creator: "creator_eli", status: "not_picked", days: 5 },
  { key: "x_2", job: "campaign_fable_30day", creator: "creator_sam", status: "withdrawn", days: 6 },
  { key: "x_3", job: "campaign_lumen_spf", creator: "creator_zoe", status: "upload_expired", days: 3 },
  { key: "x_4", job: "campaign_coinlane_save", creator: "creator_sam", status: "ready", days: 0.7 },
];

const CATEGORY = (niches) =>
  niches.includes("Beauty") ? "beauty" : niches.includes("Fashion") ? "apparel" : niches.some((n) => n === "Outdoors" || n === "Travel") ? "bags_travel" : niches.includes("Home") ? "home_decor" : "other";
const AGE = (age) => (age < 25 ? "18-24" : age < 35 ? "25-34" : age < 45 ? "35-44" : age < 55 ? "45-54" : "55+");
const slugOf = (brandId) => brandId.replace(/^brand_/, "");
const firstName = (name) => name.split(" ")[0];

// Price per answer from the fixture rate: per-video rates as is, monthly rates split
// over the job's videos. Floor of $20 (the v1 minimum).
function priceCents(job) {
  const videos = job.deliverables.reduce((n, d) => n + d.count, 0) || 1;
  const dollars = job.rate.unit === "month" ? job.rate.amount / videos : job.rate.amount;
  return Math.max(2000, Math.round(dollars) * 100);
}
const feeCents = (price) => Math.round(price * 0.05) + 100;

// Creates rows in bulk and maps each to its new id by a unique key.
async function createAll(entity, rows, keyOf) {
  if (rows.length === 0) return new Map();
  const created = await entity.bulkCreate(rows);
  if (!Array.isArray(created) || created.length !== rows.length) throw new Error("demo seed: bulkCreate returned an unexpected result");
  const ids = new Map();
  for (const row of created) {
    const key = keyOf(row);
    if (ids.has(key)) throw new Error(`demo seed: duplicate key ${key}`);
    ids.set(key, row.id);
  }
  return ids;
}

// A posting brief in the v1 shape (requirements, shot list, avoid) built from the
// fixture's description and question, so demo job pages read like real ones.
export function demoBrief(description, question) {
  return {
    requirements: [String(description ?? "").trim(), "Show the item clearly and say how long you've owned it.", `Answer the question directly: "${question}"`].filter(Boolean),
    shot_list: ["0-5s: show the item and say the question out loud", "5-15s: show the answer on camera", "15-20s: your honest verdict in one line"],
    avoid: ["Reading from a script", "Other brands' logos in the shot"],
  };
}

export async function countDemoRows(db) {
  let total = 0;
  for (const table of DEMO_TABLES) total += (await db[table].filter({ is_demo: true }, "created_date", 1)).length;
  return total;
}

export async function seedDemoWorld(db, { randomKey = () => crypto.randomUUID().replaceAll("-", "").slice(0, 24) } = {}) {
  if ((await countDemoRows(db)) > 0) {
    throw new ApiError("invalid_state", "Demo data is already there. Clear it with reset_demo first, or seed with reset: true.", { reason: "already_seeded" });
  }
  const jobs = fx.campaigns;
  const jobById = new Map(jobs.map((j) => [j.id, j]));
  const creatorById = new Map(fx.creators.map((c) => [c.id, c]));
  const brandFx = new Map(fx.brands.map((b) => [b.id, b]));
  const counts = {};

  // Brands and their owners
  const brandIds = await createAll(
    db.Brand,
    fx.brands.map((b) => ({
      name: b.name,
      slug: `demo-${slugOf(b.id)}`,
      website_url: `https://${b.domain}`,
      colors: { primary: b.logo_color },
      category: CATEGORY(b.niches),
      status: "active",
      widget_key: randomKey(),
      wallet_available_cents: 0,
      wallet_reserved_cents: 0,
      is_demo: true,
    })),
    (r) => r.slug,
  );
  const brandId = (fxId) => brandIds.get(`demo-${slugOf(fxId)}`);
  await createAll(
    db.BrandMember,
    fx.brands.map((b) => ({
      brand_id: brandId(b.id),
      user_id: b.id === "brand_trailhead" ? "demo:user_demo_brand" : `demo:owner_${slugOf(b.id)}`,
      email: b.id === "brand_trailhead" ? "demo-brand@creatory.app" : `demo+${slugOf(b.id)}@creatory.app`,
      role: "owner",
      status: "active",
      is_demo: true,
    })),
    (r) => r.brand_id,
  );
  counts.brands = brandIds.size;

  // One product and one posted question per job, plus a few suggested questions
  const productIds = await createAll(
    db.BrandProduct,
    jobs.map((j) => ({ brand_id: brandId(j.brand_id), title: JOBS[j.id].product, url: `https://${brandFx.get(j.brand_id).domain}/products/${j.id.replace(/^campaign_/, "")}`, image_url: j.cover_url, variants: [], source: "link", status: "active", is_demo: true })),
    (r) => r.title,
  );
  const productOf = (jobId) => productIds.get(JOBS[jobId].product);
  const answeredJobs = new Set(SUBS.filter((s) => s.status === "approved").map((s) => s.job));
  const questionIds = await createAll(
    db.BrandQuestion,
    [
      ...jobs.map((j, i) => ({
        brand_id: brandId(j.brand_id),
        product_id: productOf(j.id),
        text: JOBS[j.id].question,
        status: answeredJobs.has(j.id) ? "answered" : "posted",
        origin: i % 3 === 0 ? "typed" : "discovery",
        sources: i % 3 === 0 ? ["typed"] : ["review", "faq"],
        times_asked: JOBS[j.id].asked,
        score: Math.max(30, 90 - i * 6),
        last_asked_at: ago(1 + (i % 4)),
        examples: [],
        is_demo: true,
      })),
      ...SUGGESTED.map((q) => ({
        brand_id: brandId(q.brand),
        product_id: productOf(q.job),
        text: q.text,
        status: "suggested",
        origin: q.predicted ? "predicted" : "discovery",
        sources: q.sources,
        times_asked: q.asked,
        score: q.score,
        ...(q.predicted ? {} : { last_asked_at: ago(2) }),
        examples: q.quotes.map(([kind, quote], k) => ({ kind, quote, seen_at: ago(2 + k) })),
        is_demo: true,
      })),
    ],
    (r) => r.text,
  );
  counts.products = productIds.size;
  counts.questions = questionIds.size;

  // Postings
  const subsByJob = (jobId) => SUBS.filter((s) => s.job === jobId);
  const takenStatuses = new Set(["uploading", "processing", "checking", "ready", "changes_requested", "approved"]);
  const postingIds = await createAll(
    db.Posting,
    jobs.map((j) => {
      const price = priceCents(j);
      const wanted = Math.min(5, j.deliverables.reduce((n, d) => n + d.count, 0) || 1);
      const subs = subsByJob(j.id);
      return {
        brand_id: brandId(j.brand_id),
        product_id: productOf(j.id),
        question_id: questionIds.get(JOBS[j.id].question),
        question_text: JOBS[j.id].question,
        brief: demoBrief(j.description, JOBS[j.id].question),
        match: [],
        requires_proof: true,
        price_cents: price,
        fee_cents: feeCents(price),
        answers_wanted: wanted,
        submission_cap: wanted * 5,
        spots_taken: subs.filter((s) => takenStatuses.has(s.status)).length,
        approved_count: subs.filter((s) => s.status === "approved").length,
        deadline_at: j.ends_at ?? ahead(30),
        picking_closes_at: j.ends_at ? new Date(Date.parse(j.ends_at) + 7 * DAY).toISOString() : ahead(37),
        status: "open",
        funding: "manual",
        reserved_cents: 0,
        published_at: j.starts_at,
        is_demo: true,
      };
    }),
    (r) => r.question_id,
  );
  const postingOf = (jobId) => postingIds.get(questionIds.get(JOBS[jobId].question));
  counts.postings = postingIds.size;

  // A few details per demo creator so demo profiles show every section. Height is
  // public for some and "Brands I apply to" for others, like real profiles.
  const demoAttributes = (i) => [
    { key: "height_cm", value: String(157 + ((i * 7) % 39)), visibility: i % 2 ? "brands_applied" : "public" },
    { key: "top_size", value: ["S", "M", "L", "XS", "M", "XL"][i % 6], visibility: "public" },
    { key: "shoe_size_us", value: String(6 + ((i * 3) % 13) / 2), visibility: "brands_applied" },
    { key: "use_case", value: ["Daily commute", "Weekend hikes", "Home cook", "Dog walks", "Travel light", "Gym and errands"][i % 6], visibility: "public" },
  ];
  // Creators: profile, money from their approved / in-review videos
  const creatorIds = await createAll(
    db.CreatorProfile,
    fx.creators.map((c, i) => {
      const mine = SUBS.filter((s) => s.creator === c.id);
      const sum = (status) => mine.filter((s) => s.status === status).reduce((n, s) => n + priceCents(jobById.get(s.job)), 0);
      return {
        user_id: `demo:${c.id}`,
        first_name: firstName(c.name),
        photo_url: c.cover_url,
        region: c.location,
        age_range: AGE(c.age),
        attributes: demoAttributes(i),
        status: "active",
        stats: { approved: mine.filter((s) => s.status === "approved").length },
        payouts_ready: false,
        earnings: { expected: sum("ready"), clearing: 0, available: 0, paid: sum("approved") },
        is_demo: true,
      };
    }),
    (r) => r.user_id,
  );
  const creatorId = (fxId) => creatorIds.get(`demo:${fxId}`);
  counts.creators = creatorIds.size;

  // Ownerships: everyone who submitted owns that job's product; half are proven
  const owned = new Map();
  for (const s of SUBS) owned.set(`${s.creator}|${s.job}`, s);
  const ownershipIds = await createAll(
    db.Ownership,
    [...owned.values()].map((s, i) => ({
      creator_id: creatorId(s.creator),
      product_id: productOf(s.job),
      brand_id: brandId(jobById.get(s.job).brand_id),
      item_label: JOBS[s.job].product,
      owned_since: ago(60 + i * 7),
      visibility: "public",
      proof: i % 2 === 0 ? { status: "verified", checked_at: ago(s.days + 1) } : { status: "pending" },
      is_demo: true,
    })),
    (r) => `${r.creator_id}|${r.product_id}`,
  );
  counts.ownerships = ownershipIds.size;

  // Submissions in every stage
  const subRows = SUBS.map((s) => {
    const job = jobById.get(s.job);
    const price = priceCents(job);
    const decided = ["approved", "declined", "changes_requested", "not_picked"].includes(s.status);
    return {
      posting_id: postingOf(s.job),
      brand_id: brandId(job.brand_id),
      creator_id: creatorId(s.creator),
      ownership_id: ownershipIds.get(`${creatorId(s.creator)}|${productOf(s.job)}`),
      attempt: s.attempt ?? 1,
      status: s.status,
      ...(s.status === "uploading" ? { upload_expires_at: ahead(1) } : {}),
      ...(s.status === "upload_expired" ? { upload_expires_at: ago(s.days - 1) } : {}),
      check: ["ready", "approved", "changes_requested", "declined", "not_picked"].includes(s.status)
        ? DEMO_PASSED_CHECK
        : s.status === "failed_check"
          ? { status: "fail", items: [{ key: s.check, status: "fail", reason_code: s.check }] }
          : { status: s.status === "checking" ? "running" : "waiting" },
      ...(s.decline ? { decline: { reason: s.decline } } : {}),
      ...(s.changes ? { changes: { note: s.changes, requested_at: ago(s.days) } } : {}),
      ...(decided ? { decided_by: "demo:user_demo_brand", decided_at: ago(Math.max(0, s.days - 0.5)) } : {}),
      ...(s.status === "approved" ? { license: { scope: "organic", granted_at: ago(s.days - 0.5) } } : {}),
      price_cents: price,
      fee_cents: feeCents(price),
      money_state: s.status === "approved" ? "paid" : "none",
      is_demo: true,
    };
  });
  const subIds = await createAll(db.Submission, subRows, (r) => `${r.creator_id}|${r.posting_id}|${r.attempt}|${r.status}`);
  const subIdOf = (s) => subIds.get(`${creatorId(s.creator)}|${postingOf(s.job)}|${s.attempt ?? 1}|${s.status}`);
  counts.submissions = subIds.size;

  // Answers for approved videos (the newest one is still processing), with daily stats
  const approved = SUBS.filter((s) => s.status === "approved");
  const answerIds = await createAll(
    db.Answer,
    approved.map((s, i) => {
      const job = jobById.get(s.job);
      const c = creatorById.get(s.creator);
      const plays = 140 + i * 95;
      return {
        submission_id: subIdOf(s),
        posting_id: postingOf(s.job),
        brand_id: brandId(job.brand_id),
        product_id: productOf(s.job),
        question_id: questionIds.get(JOBS[s.job].question),
        creator_id: creatorId(s.creator),
        public: { poster_url: c.cover_url, duration_s: 28 + i * 6 },
        disclosure: `Paid by ${brandFx.get(job.brand_id).name}`,
        creator_card: { first_name: firstName(c.name), photo_url: c.cover_url, fit_note: `Owns the ${JOBS[s.job].product}` },
        status: i === approved.length - 1 ? "ready" : "published",
        placements: [],
        totals: { plays: i === approved.length - 1 ? 0 : plays * 14, impressions: i === approved.length - 1 ? 0 : plays * 14 * 4 },
        is_demo: true,
      };
    }),
    (r) => r.submission_id,
  );
  counts.answers = answerIds.size;
  const stats = [];
  approved.forEach((s, i) => {
    if (i === approved.length - 1) return; // not published yet
    const answer_id = answerIds.get(subIdOf(s));
    for (let d = 13; d >= 0; d--) {
      const plays = 140 + i * 95 + ((13 - d) * 7) % 40;
      stats.push({ answer_id, brand_id: brandId(jobById.get(s.job).brand_id), date: ago(d).slice(0, 10), impressions: plays * 4, plays, watch_ms: plays * 21_000, add_to_cart: Math.round(plays / 18) });
    }
  });
  if (stats.length) await db.AnswerStatDaily.bulkCreate(stats);
  counts.answer_stats = stats.length;

  // Conversations and messages
  const convIds = await createAll(
    db.Conversation,
    fx.conversations.map((c) => {
      const msgs = fx.messages.filter((m) => m.conversation_id === c.id);
      const last = msgs.at(-1);
      return {
        brand_id: brandId(c.brand_id),
        creator_id: creatorId(c.creator_id),
        posting_id: postingOf(c.campaign_id),
        last_message_at: c.updated_at,
        last_preview: last?.body ?? "",
        unread_brand: msgs.filter((m) => !m.read_by.includes("brand")).length,
        unread_creator: msgs.filter((m) => !m.read_by.includes("creator")).length,
        status: "open",
        is_demo: true,
      };
    }),
    (r) => `${r.brand_id}|${r.creator_id}`,
  );
  const convOf = (c) => convIds.get(`${brandId(c.brand_id)}|${creatorId(c.creator_id)}`);
  const msgRows = fx.messages.map((m) => {
    const c = fx.conversations.find((x) => x.id === m.conversation_id);
    return {
      conversation_id: convOf(c),
      sender: m.sender_role,
      sender_user_id: m.sender_role === "brand" ? (c.brand_id === "brand_trailhead" ? "demo:user_demo_brand" : `demo:owner_${slugOf(c.brand_id)}`) : `demo:${c.creator_id}`,
      body: m.body,
      posting_id: postingOf(c.campaign_id),
      is_demo: true,
    };
  });
  await db.Message.bulkCreate(msgRows);
  counts.conversations = convIds.size;
  counts.messages = msgRows.length;

  // Notifications for the two demo accounts
  const notes = [
    { user_id: "demo:user_demo_brand", event: "submission_ready", title: 'Leo answered "Does a full-frame camera with a 24-70 fit?"', body: "His video passed the checks and is ready for you to pick.", link: "/brand/postings", read_at: null },
    { user_id: "demo:user_demo_brand", event: "submission_ready", title: "Omar sent a video for the Weekender", body: "It passed the checks and is ready for you to pick.", link: "/brand/postings", read_at: null },
    { user_id: "demo:user_demo_brand", event: "new_message", title: "New message from Leo", body: "I can show the 24-70 fitting with the dividers moved.", link: "/brand/messages", read_at: null },
    { user_id: "demo:user_demo_brand", event: "submission_failed_check", title: "A video for the Camera Bag didn't pass", body: "There's no sound.", link: "/brand/postings", read_at: ago(1) },
    { user_id: "demo:creator_maya", event: "submission_received", title: "Lumen Skin got your video", body: "It passed the checks. The brand picks within 7 days.", link: "/creator/jobs", read_at: null },
    { user_id: "demo:creator_maya", event: "new_message", title: "New message from Lumen Skin", body: "Excited to have you on the routine campaign.", link: "/creator/messages", read_at: ago(1.5) },
    { user_id: "demo:creator_priya", event: "submission_approved", title: "Northwind Coffee approved your video", body: "It's live on their product page.", link: "/creator/jobs", read_at: null },
    { user_id: "demo:creator_nina", event: "changes_requested", title: "Pixel Paws asked for one change", body: "Can you show Biscuit actually eating from it?", link: "/creator/jobs", read_at: null },
  ].map((n) => ({ ...n, data: {}, email: { status: "none" }, is_demo: true }));
  await db.Notification.bulkCreate(notes);
  counts.notifications = notes.length;
  return counts;
}

// Deletes every demo row. Stats first (they point at demo answers), then the tables
// in reverse order. Pages through 500 at a time.
export async function resetDemo(db) {
  const deleted = {};
  const demoAnswers = await all(db.Answer, { is_demo: true });
  let stats = 0;
  for (const answer of demoAnswers) {
    for (const row of await all(db.AnswerStatDaily, { answer_id: answer.id })) {
      await db.AnswerStatDaily.delete(row.id);
      stats++;
    }
  }
  deleted.AnswerStatDaily = stats;
  for (const table of [...DEMO_TABLES].reverse()) {
    let n = 0;
    for (const row of await all(db[table], { is_demo: true })) {
      if (row.is_demo !== true) continue; // never trust the filter alone
      await db[table].delete(row.id);
      n++;
    }
    deleted[table] = n;
  }
  return deleted;
}

async function all(entity, query) {
  const out = [];
  for (let skip = 0; ; skip += 500) {
    const page = await entity.filter(query, "created_date", 500, skip);
    out.push(...page);
    if (page.length < 500) return out;
  }
}
