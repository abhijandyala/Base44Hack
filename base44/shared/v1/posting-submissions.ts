// A posting's videos for its brand, by stage (Phase 6 card 1): list_posting_submissions.
//
// Stages (the tabs, in order): Pending (being checked, or the creator is making a
// requested change), Ready to pick, Approved, Didn't pass, Not picked (declined or not
// picked). Only the newest video of each retry chain shows; uploads that never arrived,
// withdrawn and expired videos don't. Each card: the watermarked preview, whether a person
// must check what the AI couldn't, why it didn't pass, and the creator's fit for this
// question (what a brand may see of their details). Nothing scores sentiment.
import { brandAnswerView } from "./answers.ts";
import { isRecordId } from "../access.ts";
import { awaitsCreatoryCheck, problemsFor } from "./check-results.ts";
import { fitOut, visibleItems } from "./creator-view.ts";
import { liveItems } from "./marketplace.ts";
import { BRAND_CAN_WATCH, submissionPlayback } from "./previews.ts";
import { feeCents } from "./postings.ts";

export const STAGES = {
  checking: ["processing", "checking", "changes_requested"],
  ready: ["ready"],
  approved: ["approved"],
  failed_check: ["failed_check"],
  not_picked: ["not_picked", "declined"],
};
export const STAGE_ORDER = Object.keys(STAGES);
const STAGE_OF = Object.fromEntries(Object.entries(STAGES).flatMap(([stage, list]) => list.map((st) => [st, stage])));
export const PAGE = 24;


// The newest video of each chain: a video another visible one replaces doesn't show.
export function visibleSubmissions(rows) {
  const shown = rows.filter((s) => STAGE_OF[s.status]);
  const replaced = new Set(shown.map((s) => s.replaces_id).filter(Boolean));
  return shown.filter((s) => !replaced.has(s.id));
}

export async function postingSubmissions({ db, posting, product, brand, stage = "ready", cursor = 0, provider, now = new Date() }) {
  const all = visibleSubmissions(await db.Submission.filter({ posting_id: posting.id }, "-created_date", 1000));
  const counts = Object.fromEntries(STAGE_ORDER.map((st) => [st, 0]));
  for (const s of all) counts[STAGE_OF[s.status]]++;
  // Ready to pick: oldest first (the order they arrived); every other tab newest first.
  const inStage = all.filter((s) => STAGE_OF[s.status] === stage);
  const when = (s) => String(s.sent_at ?? s.created_date ?? "");
  inStage.sort(stage === "ready" ? (a, b) => when(a).localeCompare(when(b)) : (a, b) => String(b.created_date ?? "").localeCompare(String(a.created_date ?? "")));
  const page = inStage.slice(cursor, cursor + PAGE);

  const creatorIds = [...new Set(page.map((s) => s.creator_id))].filter(isRecordId);
  const [creators, items] = await Promise.all([
    creatorIds.length ? db.CreatorProfile.filter({ id: { $in: creatorIds } }, undefined, 200) : [],
    creatorIds.length ? db.Ownership.filter({ creator_id: { $in: creatorIds } }, "-created_date", 1000) : [],
  ]);
  const creatorBy = new Map(creators.map((c) => [c.id, c]));
  // Approved videos carry their public answer (Phase 7): status, publish and download.
  const approvedIds = page.filter((s) => s.status === "approved").map((s) => s.id);
  const answers = approvedIds.length ? await db.Answer.filter({ submission_id: { $in: approvedIds } }, "-created_date", 200) : [];
  const answerBy = new Map(answers.map((a) => [a.submission_id, a]));

  const out = await Promise.all(page.map(async (s) => {
    const c = creatorBy.get(s.creator_id);
    const theirItems = visibleItems(liveItems(items.filter((o) => o.creator_id === s.creator_id)), "brand");
    const fit = c ? fitOut({ posting, product, brand, items: theirItems, attributes: c.attributes ?? [], level: "brand", now }) : null;
    return {
      id: s.id,
      status: s.status,
      attempt: s.attempt ?? 1,
      sent_at: s.sent_at ?? null,
      created_date: s.created_date ?? null,
      duration_s: s.duration_s ?? s.check?.duration_s ?? null,
      human_needed: !!s.check?.human_needed,
      // Flagged unsafe and waiting for a founder: the brand can't approve it yet.
      creatory_checking: s.status === "ready" && awaitsCreatoryCheck(s),
      // What approving this one costs the brand: its price plus Creatory's fee.
      total_cents: (s.price_cents ?? posting.price_cents ?? 0) + (s.fee_cents ?? posting.fee_cents ?? feeCents(s.price_cents ?? posting.price_cents ?? 0)),
      ...(s.status === "failed_check" ? { problems: problemsFor(s.check) } : {}),
      ...(s.status === "changes_requested" ? { waiting_on: "creator" } : {}),
      ...(s.status === "approved" ? { answer: posting.is_demo ? null : brandAnswerView(answerBy.get(s.id)) } : {}),
      playback: BRAND_CAN_WATCH.has(s.status) ? await submissionPlayback(provider, s, { forBrand: true, now }).catch(() => null) : null,
      creator: c
        ? { id: c.id, first_name: c.first_name ?? c.display_name ?? "A creator", photo_url: c.photo_url ?? null, fit: fit && { owns: fit.owns, item: fit.item, proof: fit.proof, rules: fit.rules } }
        : { id: s.creator_id, first_name: "A creator", photo_url: null, fit: null },
    };
  }));

  return {
    posting: { id: posting.id, question_text: posting.question_text ?? null, status: posting.status, answers_wanted: posting.answers_wanted ?? 1, approved_count: posting.approved_count ?? 0, deadline_at: posting.deadline_at ?? null, picking_closes_at: posting.picking_closes_at ?? null },
    stage,
    counts,
    items: out,
    next_cursor: inStage.length > cursor + PAGE ? String(cursor + PAGE) : null,
  };
}
