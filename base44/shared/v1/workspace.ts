// The creator's job workspace (Phase 5 card 5): the brief, the shot list, every attempt
// they sent with its status (failing items in plain words, their own video to watch),
// and other open questions about the same product. get_job_workspace.
import { getById, isRecordId } from "../access.ts";
import { ApiError } from "../response.ts";
import { problemsFor } from "./check-results.ts";
import { creatorJob, liveItems } from "./marketplace.ts";
import { CREATOR_CAN_WATCH, submissionPlayback } from "./previews.ts";
import { isListed, publicPostingOut, spotsLeft } from "./public-postings.ts";

// A creator's own submissions that keep a job in their workspace.
export const MINE = ["uploading", "processing", "checking", "ready", "changes_requested", "approved", "declined", "failed_check", "not_picked"];

export async function jobWorkspace({ db, creator, posting_id, provider, isLive = true, now = new Date() }) {
  const notFound = () => new ApiError("not_found", "This job isn't open.");
  if (!isRecordId(posting_id)) throw notFound();
  const posting = await getById(db.Posting, posting_id);
  if (!posting || posting.status === "draft" || (posting.is_demo && isLive)) throw notFound();
  const [brand, product, subs, items] = await Promise.all([
    getById(db.Brand, posting.brand_id),
    getById(db.BrandProduct, posting.product_id),
    db.Submission.filter({ posting_id: posting.id, creator_id: creator.id }, "-created_date", 20),
    db.Ownership.filter({ creator_id: creator.id }, "-created_date", 200),
  ]);
  // Newest first: by date when both have one, else by attempt (a retry is a later attempt).
  const newer = (a, b) => (a.created_date && b.created_date && a.created_date !== b.created_date ? String(b.created_date).localeCompare(String(a.created_date)) : (b.attempt ?? 1) - (a.attempt ?? 1));
  const newestFirst = [...subs].sort(newer);
  const mine = newestFirst.filter((s) => MINE.includes(s.status));
  // Open to everyone while listed; once full or closed, only to creators with a video on it.
  if (!isListed(posting, brand, now.getTime()) && !(mine.length && brand?.status === "active")) throw notFound();

  const attempts = await Promise.all(
    newestFirst.map(async (s, i) => ({
      id: s.id,
      take: subs.length - i, // 1 = the first video they sent for this job
      attempt: s.attempt ?? 1,
      status: s.status,
      sent_at: s.sent_at ?? null,
      created_date: s.created_date ?? null,
      ...(s.status === "failed_check" ? { problems: problemsFor(s.check) } : {}),
      ...(s.status === "changes_requested" && s.changes?.note ? { change_note: String(s.changes.note).slice(0, 500) } : {}),
      playback: CREATOR_CAN_WATCH.has(s.status) ? await submissionPlayback(provider, s, { forBrand: false, now }).catch(() => null) : null,
    })),
  );

  const job = creatorJob({ posting, brand, product }, { items: liveItems(items), attributes: creator.attributes ?? [], submissions: [] });
  const current = mine[0];
  const viewer = {
    signed_in: true,
    owns_item: job.owns_item,
    ownership_id: job.ownership_id,
    proof: job.proof,
    match: job.match,
    match_rules: job.match_rules,
    my_submission: current ? { id: current.id, status: current.status, attempt: current.attempt ?? 1, ...(current.status === "failed_check" ? { problems: problemsFor(current.check) } : {}) } : null,
  };

  // Other open questions about the same product (not this one), newest first.
  const siblings = posting.product_id
    ? (await db.Posting.filter({ product_id: posting.product_id, status: "open" }, "-created_date", 50))
        .filter((p) => p.id !== posting.id && !(isLive && p.is_demo) && isListed(p, brand, now.getTime()))
        .slice(0, 10)
        .map((p) => ({ id: p.id, question_text: p.question_text ?? p.title ?? "", price_cents: p.price_cents ?? 0, spots_left: spotsLeft(p), deadline_at: p.deadline_at ?? null }))
    : [];

  const out = publicPostingOut(posting, { brand, product });
  return {
    posting: out,
    brand: out.brand,
    product: product ? { title: product.title, image_url: product.image_url ?? null, url: product.url ?? null } : null,
    brief: out.brief,
    spots_left: out.spots_left,
    my_submissions: attempts,
    viewer,
    other_open_questions_for_product: siblings,
  };
}
