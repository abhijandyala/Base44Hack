// Question discovery runs (Phase 9 card 3). Railway searches; Base44 starts the runs and
// keeps the results as BrandQuestion rows.
//
//   run_discovery         a brand admin's "Find questions now": at most once an hour (Railway
//                         enforces it under the brand's lock; the answer says when to try again).
//   nightly               a Railway timer "discovery:<brand_id>" fires once a night at the
//                         brand's own slot between 07:00 and 11:00 UTC (2–6 am New York), spread
//                         by brand id; each firing starts the run and moves the timer a day on.
//                         Brands with nothing to search (no website, Shopify or review app) are
//                         skipped and the timer stops; connecting one sets it again.
//   rw_discovery_results  Railway → Base44 when a run is grouped. Safe to repeat: each question
//                         remembers the runs that counted it. New questions come in as
//                         "suggested"; known ones get their counts and quotes added. Verified,
//                         rejected, posted and answered questions only ever get counts and quotes.
//                         The team hears "discovery_ready" when new questions arrived, at most
//                         once a day.
import { getById } from "../access.ts";
import { ApiError } from "../response.ts";
import { RailwayCallError } from "../railway.ts";
import { MAX_PER_BRAND, QUESTION_MAX, QUESTION_MIN, sameQuestionKey, SOURCES } from "./questions.ts";

export const NIGHT_START_UTC = 7;
export const NIGHT_MINUTES = 4 * 60;
export const KEEP_RUNS = 20;
export const MAX_EXAMPLES = 10;
export const NOTIFY_EVERY_MS = 24 * 3600 * 1000;
export const MAX_RESULTS = 500;
export const MAX_PRODUCTS = 500;
const EXAMPLE_KINDS = new Set(["faq", "review", "paa", "widget", "csv", "support"]);
const ORIGINS = new Set(["discovery", "predicted", "csv"]);
const ID = /^[0-9a-f]{24}$/i;
const SHOP = /^[a-z0-9][a-z0-9-]{0,60}\.myshopify\.com$/;

/** Something Railway can search: a website, a Shopify store or a review app. */
export const hasSource = (brand) => !!(brand?.website_url || brand?.shopify_shop_domain || brand?.review_source?.kind);

/** The brand's next nightly slot: a fixed minute in the 4-hour window, at least an hour from now. */
export function nightlyAt(brand_id, now = new Date()) {
  // FNV-1a, so similar ids still land at different minutes.
  let h = 0x811c9dc5;
  for (const ch of String(brand_id)) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  const slot = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), NIGHT_START_UTC, h % NIGHT_MINUTES));
  while (slot.getTime() <= now.getTime() + 3600 * 1000) slot.setUTCDate(slot.getUTCDate() + 1);
  return slot.toISOString();
}

/** Sets (or moves) the brand's nightly timer. Best effort: a missed set is redone by the next run or connection. */
export async function armNightly(railway, brand, now = new Date()) {
  if (!brand?.id || brand.is_demo || brand.status !== "active" || !hasSource(brand)) return null;
  const key = `discovery:${brand.id}`;
  try {
    await railway(`/v1/timers/${encodeURIComponent(key)}`, { kind: "discovery", ref_id: brand.id, fire_at: nightlyAt(brand.id, now) }, { method: "PUT" });
    return key;
  } catch (err) {
    console.warn("discovery timer not set", brand.id, err?.message);
    return null;
  }
}

const https = (url) => (typeof url === "string" && /^https:\/\//.test(url) && url.length <= 1000 ? url : null);

/** What Railway needs to search: the brand's site, store and active products with their variants. */
export async function discoveryInput(db, brand, trigger) {
  const rows = await db.BrandProduct.filter({ brand_id: brand.id, status: "active" }, "-created_date", MAX_PRODUCTS);
  const products = rows
    .filter((p) => ID.test(p.id ?? "") && typeof p.title === "string" && p.title.trim())
    .map((p) => ({
      id: p.id,
      title: p.title.trim().slice(0, 200),
      ...(https(p.url) ? { url: p.url } : {}),
      ...(p.external_ids?.shopify_product_id ? { external_id: String(p.external_ids.shopify_product_id).slice(0, 100) } : {}),
      ...(typeof p.product_type === "string" && p.product_type ? { product_type: p.product_type.slice(0, 100) } : {}),
      ...(Array.isArray(p.variants) && p.variants.length
        ? { variants: p.variants.slice(0, 100).map((v) => ({ ...(v?.id ? { id: String(v.id) } : {}), ...(v?.label ? { label: String(v.label).slice(0, 100) } : {}), options: { ...(v?.options?.size ? { size: String(v.options.size).slice(0, 50) } : {}), ...(v?.options?.color ? { color: String(v.options.color).slice(0, 50) } : {}) } })) }
        : {}),
    }));
  const shop = brand.shopify_shop_domain || brand.review_source?.shop_domain || null;
  return {
    brand_id: brand.id,
    trigger,
    ...(typeof brand.name === "string" && brand.name.trim() ? { brand_name: brand.name.trim().slice(0, 120) } : {}),
    ...(https(brand.website_url) && brand.website_url.length <= 500 ? { website_url: brand.website_url } : {}),
    ...(shop && SHOP.test(shop) ? { shop_domain: shop } : {}),
    products,
  };
}

const WAIT = { run_in_progress: "A search is already running. Check back in a few minutes.", hourly_limit: "Questions can be searched once an hour.", already_ran_tonight: "Tonight's search already ran." };

/** Starts a run on Railway and remembers it on the brand. Throws rate_limited (with retry_after_seconds) when Railway says wait. */
export async function startDiscovery({ db, railway, brand, trigger, now = new Date() }) {
  const input = await discoveryInput(db, brand, trigger);
  let answer;
  try {
    answer = await railway("/v1/discovery/runs", input, { timeoutMs: 30_000 });
  } catch (error) {
    if (error instanceof RailwayCallError && error.code === "rate_limited") {
      let retry = null;
      try {
        retry = JSON.parse(error.body)?.retry_after_seconds ?? null;
      } catch {
        retry = null;
      }
      throw new ApiError("rate_limited", WAIT[error.reason] ?? "Try again later.", { reason: error.reason ?? "hourly_limit", ...(retry ? { retry_after_seconds: retry } : {}) });
    }
    throw error;
  }
  const run_id = answer?.data?.run_id ?? null;
  await db.Brand.update(brand.id, { discovery: { ...(brand.discovery ?? {}), last_run_id: run_id, last_trigger: trigger, last_started_at: now.toISOString() } });
  return { run_id, status: answer?.data?.status ?? "running", products: input.products.length };
}

/** rw_timer_fired for kind "discovery": tonight's search, then the timer moves to tomorrow. */
export async function nightlyFired({ db, railway, ref_id, now = new Date() }) {
  const brand = await getById(db.Brand, ref_id);
  if (!brand) return { ok: true, ignored: "gone" };
  if (brand.is_demo || brand.status !== "active") return { ok: true, ignored: brand.is_demo ? "demo" : brand.status };
  if (!hasSource(brand)) return { ok: true, ignored: "nothing_connected" };
  const next = { key: `discovery:${brand.id}`, fire_at: nightlyAt(brand.id, now) };
  try {
    const run = await startDiscovery({ db, railway, brand, trigger: "nightly", now });
    return { ok: true, run_id: run.run_id, next };
  } catch (error) {
    // Already ran (a retried timer) or a search is going: nothing to do tonight.
    if (error instanceof ApiError && error.code === "rate_limited") return { ok: true, ignored: error.extras?.reason ?? "rate_limited", next };
    throw error;
  }
}

/** Checks rw_discovery_results' body; returns a problem or null. */
export function checkResults(body) {
  if (!body || typeof body !== "object") return "body must be an object";
  if (!ID.test(String(body.brand_id ?? ""))) return "brand_id is not valid";
  if (!ID.test(String(body.run_id ?? ""))) return "run_id is not valid";
  if (!Array.isArray(body.questions) || body.questions.length > MAX_RESULTS) return `questions must be a list of at most ${MAX_RESULTS}`;
  for (const q of body.questions) {
    if (!q || typeof q.text !== "string") return "each question needs text";
    if (!Number.isFinite(q.times_asked) || q.times_asked < 0) return "times_asked must be a number";
  }
  return null;
}

const clean = (t) => String(t ?? "").replace(/\s+/g, " ").trim().slice(0, QUESTION_MAX);
const iso = (v) => (typeof v === "string" && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : null);
const later = (a, b) => [a, b].filter(Boolean).sort().at(-1) ?? null;

function cleanExamples(list) {
  return (Array.isArray(list) ? list : [])
    .filter((e) => e && EXAMPLE_KINDS.has(e.kind) && typeof e.quote === "string" && e.quote.trim())
    .slice(0, MAX_EXAMPLES)
    .map((e) => ({ kind: e.kind, quote: e.quote.replace(/\s+/g, " ").trim().slice(0, 300), url: https(e.url), ...(iso(e.seen_at) ? { seen_at: iso(e.seen_at) } : {}) }));
}

/** Newest first, no repeated quotes, at most 10. */
export function mergeExamples(old, fresh) {
  const seen = new Set();
  return [...fresh, ...(old ?? [])]
    .filter((e) => {
      const k = String(e?.quote ?? "").toLowerCase();
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => String(b.seen_at ?? "").localeCompare(String(a.seen_at ?? "")))
    .slice(0, MAX_EXAMPLES);
}

async function tellTeam(db, notify, brand_id, input) {
  const team = (await db.BrandMember.filter({ brand_id, status: "active" }, "-created_date", 50)).filter((m) => m.user_id && (m.role === "owner" || m.role === "admin"));
  let sent = 0;
  for (const m of team) {
    try {
      await notify({ user_id: m.user_id, ...input });
      sent += 1;
    } catch (err) {
      console.warn("discovery notify failed", err?.message);
    }
  }
  return sent;
}

/** Saves a run's questions. Safe to repeat for the same run. */
export async function applyResults(db, body, { notify = async () => {}, now = new Date() } = {}) {
  const brand = await getById(db.Brand, body.brand_id);
  if (!brand) return { ok: true, ignored: "gone", upserted: 0 };
  const state = brand.discovery ?? {};
  if ((state.delivered_runs ?? []).includes(body.run_id)) return { ok: true, duplicate: true, upserted: 0 };

  const products = new Map((await db.BrandProduct.filter({ brand_id: brand.id }, "-created_date", MAX_PRODUCTS)).map((p) => [p.id, p]));
  const existing = await db.BrandQuestion.filter({ brand_id: brand.id }, "-created_date", MAX_PER_BRAND);
  const index = new Map(existing.map((q) => [`${q.product_id || ""}|${sameQuestionKey(q.text ?? "")}`, q]));
  let total = existing.length;
  const counts = { created: 0, updated: 0, skipped: 0, capped: 0 };

  for (const q of body.questions) {
    const text = clean(q.text);
    if (text.length < QUESTION_MIN) {
      counts.skipped += 1;
      continue;
    }
    const product = products.get(q.product_id) ?? null;
    const product_id = product?.id ?? "";
    const variant_id = product && q.variant_id && (product.variants ?? []).some((v) => v?.id === q.variant_id) ? q.variant_id : "";
    const examples = cleanExamples(q.examples);
    const times = Math.max(0, Math.floor(q.times_asked));
    const last = iso(q.last_asked_at);
    const score = Number.isFinite(q.score) ? Math.max(0, Math.min(100, q.score)) : null;
    const origin = ORIGINS.has(q.origin) ? q.origin : q.predicted ? "predicted" : "discovery";
    const sources = (Array.isArray(q.sources) ? q.sources : []).filter((s) => SOURCES.includes(s));
    const key = `${product_id}|${sameQuestionKey(text)}`;
    const match = index.get(key);

    if (match) {
      const runs = match.run_ids ?? [];
      if (runs.includes(body.run_id)) {
        counts.skipped += 1;
        continue;
      }
      // Counts and quotes for everyone; the rest only while it's still a suggestion.
      const patch = {
        times_asked: (match.times_asked ?? 0) + times,
        last_asked_at: later(match.last_asked_at ?? null, last),
        examples: mergeExamples(match.examples, examples),
        run_ids: [...runs, body.run_id].slice(-KEEP_RUNS),
        sources: SOURCES.filter((s) => (match.sources ?? []).includes(s) || sources.includes(s)),
      };
      if (match.status === "suggested") {
        if (score !== null) patch.score = score;
        if (!match.variant_id && variant_id) patch.variant_id = variant_id;
        // A predicted question that shoppers now really ask isn't a prediction any more.
        if (match.origin === "predicted" && origin !== "predicted") patch.origin = origin;
      }
      await db.BrandQuestion.update(match.id, patch);
      index.set(key, { ...match, ...patch });
      counts.updated += 1;
      continue;
    }
    if (total >= MAX_PER_BRAND) {
      counts.capped += 1;
      continue;
    }
    const row = await db.BrandQuestion.create({
      brand_id: brand.id,
      ...(product_id ? { product_id } : {}),
      ...(variant_id ? { variant_id } : {}),
      text,
      status: "suggested",
      origin,
      times_asked: times,
      ...(last ? { last_asked_at: last } : {}),
      examples,
      sources: SOURCES.filter((s) => sources.includes(s)),
      ...(score !== null ? { score } : {}),
      run_ids: [body.run_id],
      ...(brand.is_demo ? { is_demo: true } : {}),
    });
    index.set(key, row);
    total += 1;
    counts.created += 1;
  }

  // Tell the team about new questions, at most once a day.
  const lastTold = Date.parse(state.last_notified_at ?? "");
  const due = counts.created > 0 && !brand.is_demo && (!Number.isFinite(lastTold) || now.getTime() - lastTold >= NOTIFY_EVERY_MS);
  const notified = due ? await tellTeam(db, notify, brand.id, { event: "discovery_ready", data: { count: counts.created, brand_name: brand.name ?? "" } }) : 0;
  await db.Brand.update(brand.id, {
    discovery: {
      ...state,
      last_run_id: body.run_id,
      last_delivered_at: now.toISOString(),
      delivered_runs: [...(state.delivered_runs ?? []), body.run_id].slice(-KEEP_RUNS),
      ...(due ? { last_notified_at: now.toISOString() } : {}),
    },
  });
  return { ok: true, upserted: counts.created + counts.updated, ...counts, notified };
}

const SEARCH_EVERY_MS = 3_600_000;
const STUCK_MS = 30 * 60_000;

/**
 * What the Questions page shows about searching: when it last ran, whether it's still
 * going, and when "Find questions now" works again (once an hour; nightly runs count).
 */
export function searchState(brand, now = new Date()) {
  const d = brand?.discovery ?? {};
  const started = Date.parse(d.last_started_at ?? "");
  const delivered = Date.parse(d.last_delivered_at ?? "");
  const has = Number.isFinite(started);
  const running = has && (!Number.isFinite(delivered) || delivered < started) && now.getTime() - started < STUCK_MS;
  const next = has ? started + SEARCH_EVERY_MS : NaN;
  return {
    last_started_at: has ? new Date(started).toISOString() : null,
    last_finished_at: Number.isFinite(delivered) ? new Date(delivered).toISOString() : null,
    last_trigger: d.last_trigger ?? null,
    running,
    next_search_at: Number.isFinite(next) && next > now.getTime() ? new Date(next).toISOString() : null,
    connected: hasSource(brand ?? {}),
  };
}
