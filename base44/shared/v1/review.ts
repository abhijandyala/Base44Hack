// Picking (Phase 6 card 2): a brand approves, declines or asks for one change on a video
// that is Ready to pick. review_submission_v1 and approve_submissions call these.
//
// Honest-answers guardrail: there is no "negative answer" decline reason, and every
// decline and not-picked is written to AuditLog (with its reason) so a brand that keeps
// skipping honest "no"s can be found later. Nothing scores sentiment.
//
// What approve does now: writes the license (the DRAFT version), sets approved, creates
// the Answer (processing), and completes the posting once approved_count reaches
// answers_wanted (leftover Ready videos become not_picked). The public copy with
// "Paid by" is Phase 7. On a "wallet" posting, Railway moves price + fee out of the
// reservation before anything here changes (Phase 8); "manual" postings skip it.
//
// Everything takes `db` (asServiceRole.entities) and `deps` ({ notify, railway, now })
// so tests pass their own.
import { getById } from "../access.ts";
import { ApiError } from "../response.ts";
import { syncPostingTimers } from "./posting-timers.ts";
import { LICENSE_VERSION } from "./license.ts";
import { brandAnswerView } from "./answers.ts";
import { feeCents } from "./postings.ts";
import { releaseSpot } from "./submissions.ts";
import { awaitsCreatoryCheck, problemsFor } from "./check-results.ts";
import { fitOut, visibleItems } from "./creator-view.ts";
import { liveItems } from "./marketplace.ts";
import { approvalFor, isWallet, releaseFor } from "./money.ts";

export const DECLINE_REASONS = {
  does_not_follow_brief: "It doesn't follow the brief",
  product_not_shown: "The product isn't shown",
  question_not_answered: "The question isn't answered",
  poor_audio_or_video: "The sound or picture is too poor to use",
  not_the_right_item: "It's not the right item",
  duplicate: "It repeats a video we already have",
  inappropriate: "It's inappropriate",
};
export const ACTIONS = ["approve", "decline", "request_changes"];
const STILL_CHECKING = new Set(["uploading", "processing", "checking"]);
const PICKABLE_POSTING = new Set(["open", "full", "picking", "paused"]);
export const NOTE_MAX = 500;

const state = (reason, message) => new ApiError("invalid_state", message, { reason });
const bad = (field, message, reason) => new ApiError("invalid_input", message, { reason, field_errors: [{ field, message }] });

export const briefItems = (posting) => [...(posting.brief?.requirements ?? []), ...(posting.brief?.shot_list ?? [])].filter((s) => typeof s === "string" && s.trim());
export const videoTotal = (sub, posting) => {
  const price = sub.price_cents ?? posting.price_cents ?? 0;
  return price + (sub.fee_cents ?? posting.fee_cents ?? feeCents(price));
};

// Whether the creator already used their one change on this chain of videos.
export async function revisionUsed(db, sub) {
  let cur = sub;
  for (let i = 0; cur && i < 20; i++) {
    if (cur.changes?.note || cur.status === "changes_requested") return true;
    cur = cur.replaces_id ? await getById(db.Submission, cur.replaces_id) : null;
  }
  return false;
}

async function audit(db, { actor, action, sub, before, after, note }) {
  try {
    await db.AuditLog.create({ actor_user_id: actor, action, target_kind: "Submission", target_id: sub.id, before, after, ...(note ? { note } : {}) });
  } catch (err) {
    console.error("audit write failed", action, sub.id, err?.message);
  }
}

// What every creator email about a posting needs.
const about = (posting, brand) => ({ posting_id: posting.id, question: posting.question_text ?? "this job", brand_name: brand?.name ?? "The brand" });

async function tell(deps, creator, input) {
  if (!creator?.user_id || !deps.notify) return;
  try {
    await deps.notify({ user_id: creator.user_id, ...input });
  } catch (err) {
    console.warn("review notify failed", input.event, err?.message);
  }
}

function assertPickable(sub, posting) {
  if (STILL_CHECKING.has(sub.status)) throw state("not_your_turn", "This video is still being checked.");
  if (sub.status !== "ready") throw state("already_decided", "Someone already decided on this video.");
  if (!PICKABLE_POSTING.has(posting.status)) throw state("posting_closed", "This posting isn't taking picks anymore.");
}

// Moderation flagged something unsafe and no founder has looked yet: it can't go live.
function assertNoCreatoryCheck(sub) {
  if (awaitsCreatoryCheck(sub)) throw state("needs_creatory_check", "Creatory is checking this video first. You can approve it once that's done.");
}

// Ready videos left once a posting has all its answers become not_picked.
// Videos still waiting when a posting finishes become not_picked: each is logged, its
// creator told, and its spot released. `because` is posting_complete or picking_closed.
export async function retireLeftovers(db, posting, { statuses = ["ready"], because, now, deps }) {
  const leftovers = (await db.Submission.filter({ posting_id: posting.id }, "-created_date", 1000)).filter((s) => statuses.includes(s.status));
  const brand = leftovers.length ? await getById(db.Brand, posting.brand_id) : null;
  for (const s of leftovers) {
    await db.Submission.update(s.id, { status: "not_picked", decided_at: now.toISOString() });
    await audit(db, { actor: "system", action: "submission.not_picked", sub: s, before: { status: s.status }, after: { status: "not_picked", because } });
    const creator = await getById(db.CreatorProfile, s.creator_id);
    await tell(deps, creator, { event: "submission_not_picked", data: { ...about(posting, brand), submission_id: s.id, because } });
    if (deps.railway) await releaseSpot(db, deps.railway, posting, s.creator_id);
  }
  return leftovers.length;
}

async function completePosting(db, posting, { now, deps }) {
  await db.Posting.update(posting.id, { status: "completed", closed_at: now.toISOString() });
  // Released spots must not flip a completed posting back to open (syncSpots only moves open <-> full).
  posting = { ...posting, status: "completed" };
  if (deps.railway) await syncPostingTimers(deps.railway, posting, now.getTime()).catch((e) => console.warn("posting timers", posting.id, e?.message));
  // All answers in: anything still set aside (normally $0) goes back. The approval
  // already happened, so a failure here is only logged; picking close can't run again.
  if (deps.railway && isWallet(posting)) await releaseFor(deps.railway, posting).catch((e) => console.warn("release on complete", posting.id, e?.message));
  return retireLeftovers(db, posting, { statuses: ["ready"], because: "posting_complete", now, deps });
}

async function approve(db, { sub, posting, actor, license_version, deps, now }) {
  if (license_version !== LICENSE_VERSION) throw bad("license_version", "Accept the current usage license to approve.", "license_outdated");
  const approved = await db.Submission.filter({ posting_id: posting.id, status: "approved" }, "-created_date", 500);
  const wanted = posting.answers_wanted ?? 1;
  if (approved.length >= wanted) throw state("posting_complete", "This posting already has all the answers it asked for.");

  // The money first: not enough reserved, or Railway unreachable, and nothing changes.
  await approvalFor(deps.railway, sub, posting);
  const at = now.toISOString();
  await db.Submission.update(sub.id, { status: "approved", decided_by: actor, decided_at: at, license: { version: license_version, accepted_by: actor, accepted_at: at } });
  const creator = await getById(db.CreatorProfile, sub.creator_id);
  const brand = await getById(db.Brand, posting.brand_id);
  const [existing] = await db.Answer.filter({ submission_id: sub.id }, "-created_date", 1);
  let answer = existing;
  if (!existing) {
    answer = await db.Answer.create({
      submission_id: sub.id,
      posting_id: posting.id,
      brand_id: posting.brand_id,
      product_id: posting.product_id,
      question_id: posting.question_id,
      creator_id: sub.creator_id,
      disclosure: `Paid by ${brand?.name ?? "the brand"}`,
      creator_card: { first_name: creator?.first_name ?? creator?.display_name ?? "A creator", photo_url: creator?.photo_url ?? null },
      status: "processing",
      placements: [],
      totals: { plays: 0, watch_ms: 0, add_to_cart: 0 },
    });
  }
  // The public copy (Phase 7): ready at once in dev mode, after Mux's event otherwise.
  if (answer && answer.status === "processing" && deps.publicAnswer) await deps.publicAnswer(answer, { ...sub, status: "approved" });
  const count = approved.length + 1;
  const patch = { approved_count: count };
  await db.Posting.update(posting.id, patch);
  await tell(deps, creator, { event: "submission_approved", data: { ...about(posting, brand), submission_id: sub.id, price_cents: posting.price_cents ?? 0 } });
  // First paid approval and payouts aren't set up: ask once (Phase 8 card 4).
  if (isWallet(posting) && creator && !creator.payouts_ready && !creator.payout_prompted_at) {
    try {
      await db.CreatorProfile.update(creator.id, { payout_prompted_at: at });
      await tell(deps, creator, { event: "payout_setup_needed", data: { price_cents: posting.price_cents ?? 0, first: true } });
    } catch (err) {
      console.warn("payout prompt failed", err?.message);
    }
  }
  let notPicked = 0;
  if (count >= wanted) notPicked = await completePosting(db, { ...posting, ...patch }, { actor, now, deps });
  return { approved_count: count, status: count >= wanted ? "completed" : posting.status, not_picked: notPicked };
}

async function decline(db, { sub, posting, actor, reason_code, note, deps, now }) {
  if (!Object.hasOwn(DECLINE_REASONS, reason_code ?? "")) throw bad("reason_code", "Pick a reason from the list.", "reason_required");
  await db.Submission.update(sub.id, { status: "declined", decline: { reason_code, ...(note ? { note } : {}) }, decided_by: actor, decided_at: now.toISOString() });
  await audit(db, { actor, action: "submission.declined", sub, before: { status: sub.status }, after: { status: "declined", reason_code }, note });
  const creator = await getById(db.CreatorProfile, sub.creator_id);
  await tell(deps, creator, { event: "submission_declined", data: { ...about(posting, await getById(db.Brand, posting.brand_id)), submission_id: sub.id, reason_code, reason: DECLINE_REASONS[reason_code], ...(note ? { note } : {}) } });
  if (deps.railway) await releaseSpot(db, deps.railway, posting, sub.creator_id);
  return { approved_count: posting.approved_count ?? 0, status: posting.status };
}

async function requestChanges(db, { sub, posting, actor, brief_item, note, deps, now }) {
  const items = briefItems(posting);
  if (!Number.isInteger(brief_item) || brief_item < 0 || brief_item >= items.length) throw bad("brief_item", "Pick the part of the brief to fix.", "brief_item_required");
  if (!note || note.trim().length < 3) throw bad("note", "Say what to change.", "note_required");
  if (await revisionUsed(db, sub)) throw state("revision_used", "You already asked for a change on this video.");
  await db.Submission.update(sub.id, { status: "changes_requested", changes: { brief_item: items[brief_item], note: note.trim(), at: now.toISOString() }, decided_by: actor, decided_at: now.toISOString() });
  const creator = await getById(db.CreatorProfile, sub.creator_id);
  await tell(deps, creator, { event: "changes_requested", data: { ...about(posting, await getById(db.Brand, posting.brand_id)), submission_id: sub.id, brief_item: items[brief_item], note: note.trim() } });
  return { approved_count: posting.approved_count ?? 0, status: posting.status };
}

export function cleanNote(note) {
  if (note === undefined || note === null || note === "") return undefined;
  if (typeof note !== "string") throw bad("note", "The note must be text.");
  const t = note.trim();
  if (t.length > NOTE_MAX) throw bad("note", `Keep it under ${NOTE_MAX} characters.`);
  return t || undefined;
}

/** One decision on one video. `sub` and `posting` are already checked to be this brand's. */
export async function reviewOne(db, { sub, posting, actor, action, reason_code, note, brief_item, license_version }, deps = {}) {
  const now = deps.now ?? new Date();
  if (!ACTIONS.includes(action)) throw bad("action", "action must be approve, decline or request_changes");
  assertPickable(sub, posting);
  if (action === "approve") assertNoCreatoryCheck(sub);
  const args = { sub, posting, actor, reason_code, note: cleanNote(note), brief_item, license_version, deps, now };
  const out = action === "approve" ? await approve(db, args) : action === "decline" ? await decline(db, args) : await requestChanges(db, args);
  const fresh = await getById(db.Submission, sub.id);
  return { submission: { id: sub.id, status: fresh?.status ?? sub.status }, posting: { approved_count: out.approved_count, status: out.status } };
}

/** Bulk approve. Refused unless the brand saw the exact total it pays. */
export async function approveMany(db, { posting, ids, actor, license_version, expected_total_cents }, deps = {}) {
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 50) throw bad("submission_ids", "Pick between 1 and 50 videos.");
  if (license_version !== LICENSE_VERSION) throw bad("license_version", "Accept the current usage license to approve.", "license_outdated");
  const unique = [...new Set(ids)];
  const subs = await Promise.all(unique.map((id) => getById(db.Submission, id)));
  // The video's brand must match the posting's, as for a single approve (review_submission_v1).
  const mine = subs.filter((s) => s && s.posting_id === posting.id && s.brand_id === posting.brand_id && !s.is_demo);
  const failed = unique.filter((id) => !mine.some((s) => s.id === id)).map((id) => ({ id, code: "not_found", reason: null }));
  const total = mine.reduce((sum, s) => sum + videoTotal(s, posting), 0);
  if (total !== expected_total_cents) throw bad("expected_total_cents", "The total changed. Check it and confirm again.", "total_changed");
  const left = (posting.answers_wanted ?? 1) - (await db.Submission.filter({ posting_id: posting.id, status: "approved" }, "-created_date", 500)).length;
  if (mine.length > left) throw state("too_many", left > 0 ? `You can pick ${left} more.` : "This posting already has all its answers.");
  const approved = [];
  let current = posting;
  for (const sub of mine) {
    try {
      const out = await reviewOne(db, { sub, posting: current, actor, action: "approve", license_version }, deps);
      approved.push(sub.id);
      current = { ...current, approved_count: out.posting.approved_count, status: out.posting.status };
    } catch (err) {
      failed.push({ id: sub.id, code: err?.code ?? "internal_error", reason: err?.extras?.reason ?? null });
    }
  }
  return { approved, failed, total_cents: total };
}

// ---------- What the review screen shows for one video ----------

export const CRITERIA = {
  file: "The file plays",
  length: "10 to 60 seconds long",
  orientation: "Filmed upright",
  audio: "You can hear them",
  duplicate: "A new video, not a copy",
  product_visible: "The product is in the video",
  question_answered: "It answers the question",
  not_ai_generated: "Filmed by a person, not AI",
  safe_content: "Nothing unsafe",
};
// With the AI keys blank, the AI items come back needs_review with confidence 0.
export const checklistOf = (check) =>
  (Array.isArray(check?.items) ? check.items : []).map((i) => ({
    criterion: i.criterion ?? i.key ?? "check",
    label: CRITERIA[i.criterion ?? i.key] ?? String(i.criterion ?? i.key ?? "Check").replace(/_/g, " "),
    status: i.status === "pass" || i.status === "fail" ? i.status : "needs_review",
    person_checks: i.status === "needs_review",
    evidence: { ...(typeof i.evidence?.t_ms === "number" ? { t_ms: i.evidence.t_ms } : {}), ...(typeof i.evidence?.quote === "string" ? { quote: i.evidence.quote.slice(0, 200) } : {}) },
  }));

export async function reviewView(db, { sub, posting, playback, role, readOnly, now = new Date() }) {
  const [creator, product, brand, items] = await Promise.all([
    getById(db.CreatorProfile, sub.creator_id),
    getById(db.BrandProduct, posting.product_id),
    getById(db.Brand, posting.brand_id),
    db.Ownership.filter({ creator_id: sub.creator_id }, "-created_date", 200),
  ]);
  const fit = creator ? fitOut({ posting, product, brand, items: visibleItems(liveItems(items), "brand"), attributes: creator.attributes ?? [], level: "brand", now }) : null;
  const used = await revisionUsed(db, sub);
  const [answer] = sub.status === "approved" ? await db.Answer.filter({ submission_id: sub.id }, "-created_date", 1) : [];
  return {
    submission_id: sub.id,
    status: sub.status,
    attempt: sub.attempt ?? 1,
    sent_at: sub.sent_at ?? null,
    duration_s: sub.mux?.duration_s ?? null,
    human_needed: !!sub.check?.human_needed,
    creatory_checking: sub.status === "ready" && awaitsCreatoryCheck(sub),
    checklist: checklistOf(sub.check),
    ...(sub.status === "failed_check" ? { problems: problemsFor(sub.check) } : {}),
    decision: sub.status === "declined" ? { kind: "declined", reason_code: sub.decline?.reason_code ?? null, note: sub.decline?.note ?? null }
      : sub.status === "changes_requested" ? { kind: "changes_requested", brief_item: sub.changes?.brief_item ?? null, note: sub.changes?.note ?? null }
      : sub.status === "approved" ? { kind: "approved", license_version: sub.license?.version ?? null, answer: answer && !readOnly ? brandAnswerView(answer) : null }
      : sub.status === "not_picked" ? { kind: "not_picked" } : null,
    revision_used: used,
    posting: {
      id: posting.id,
      brand_id: posting.brand_id,
      question_text: posting.question_text ?? "",
      brief: posting.brief ?? { requirements: [], shot_list: [], avoid: [] },
      answers_wanted: posting.answers_wanted ?? 1,
      approved_count: posting.approved_count ?? 0,
      status: posting.status,
      total_cents: videoTotal(sub, posting),
      product: product ? { id: product.id, title: product.title, image_url: product.image_url ?? null } : null,
    },
    creator: creator
      ? { id: creator.id, first_name: creator.first_name ?? creator.display_name ?? "A creator", photo_url: creator.photo_url ?? null, fit: fit && { owns: fit.owns, item: fit.item, proof: fit.proof, rules: fit.rules } }
      : { id: sub.creator_id, first_name: "A creator", photo_url: null, fit: null },
    playback,
    can_approve: !readOnly && role !== "member" && !awaitsCreatoryCheck(sub),
    can_decide: !readOnly,
    read_only: !!readOnly,
    license_version: LICENSE_VERSION,
  };
}
