import { allowFields, getUser } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { appUrlFrom, notify } from "../../shared/v1/notify.ts";
import { syncPostingTimers } from "../../shared/v1/posting-timers.ts";
import { callRailway } from "../../shared/railway.ts";
import { postingContext, postingForMember } from "../../shared/v1/posting-access.ts";
import { checkDeadline, checkPrice, feeCents, MAX_NOTIFY, postingOut } from "../../shared/v1/postings.ts";
import { reserveFor } from "../../shared/v1/money.ts";
import { postingMatchCreatorIds } from "../../shared/v1/block-guards.ts";
import { NEEDS, requireAccepted } from "../../shared/v1/legal.ts";

// A brand admin opens a draft for submissions. The brand's wallet sets aside
// answers_wanted × (price + fee) first (Phase 8; funding "wallet"); not enough money
// fails with insufficient_funds and nothing changes. Fixes fee_cents, copies the
// question text, marks the question posted, and tells creators who listed the product.
// Publishing sets the brand's money aside, so the caller must have accepted the current terms
// and this brand's brand agreement (Phase 10 card 5): otherwise invalid_input:terms_outdated.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["posting_id"]);
  const { db, posting, brand } = await postingForMember(caller, data.posting_id, "admin");
  await requireAccepted(db, caller, NEEDS.spend, { brand_id: brand.id });
  if (posting.status !== "draft") throw new ApiError("invalid_state", "This posting is already published.", { reason: "posting_not_draft" });
  if (brand.status !== "active") throw new ApiError("invalid_state", "Finish setting up your brand first.", { reason: "brand_not_active" });
  await rateLimit(caller, { name: "publish_posting", limit: 30, windowSeconds: 3600 });

  const { question, product } = await postingContext(db, posting);
  if (!question || question.status !== "verified") {
    throw new ApiError("invalid_state", "This question isn't verified any more.", { reason: "question_not_verified" });
  }
  if (!product || product.status !== "active") throw new ApiError("invalid_state", "Restore this product first.", { reason: "product_archived" });
  checkPrice(posting.price_cents);
  checkDeadline(posting.deadline_at);
  if (!posting.brief?.requirements?.length || !posting.brief?.shot_list?.length) {
    throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "brief", message: "the brief needs requirements and a shot list" }] });
  }
  // Another live posting on the same question (two tabs, or a race) wins first.
  const live = (await db.Posting.filter({ question_id: question.id })).filter((p) => p.id !== posting.id && ["open", "full", "picking", "paused"].includes(p.status));
  if (live.length) throw new ApiError("invalid_state", "A posting already uses this question.", { reason: "question_in_use" });

  const now = new Date().toISOString();
  const patch = {
    status: "open",
    funding: "wallet",
    fee_cents: feeCents(posting.price_cents),
    question_text: question.text,
    submission_cap: posting.submission_cap ?? (posting.answers_wanted ?? 1) * 5,
    spots_taken: 0,
    approved_count: 0,
    published_at: now,
  };
  // The deadline timer first: a posting nobody would ever close mustn't go live.
  try {
    await syncPostingTimers(callRailway, { ...posting, ...patch });
  } catch (err) {
    console.error("posting_deadline timer", posting.id, err?.message);
    throw new ApiError("temporary_failure", "Couldn't schedule this posting's deadline. Try again.");
  }
  // Then the money (a retry reuses the same reservation). A deadline timer left on a
  // posting that stays a draft is ignored when it fires.
  const reserved = await reserveFor(callRailway, { ...posting, ...patch });
  await db.Posting.update(posting.id, patch);
  await db.BrandQuestion.update(question.id, { status: "posted" });
  await db.AuditLog.create({ actor_user_id: caller.user_id, action: "posting.publish", target_kind: "posting", target_id: posting.id, after: { price_cents: posting.price_cents, fee_cents: patch.fee_cents, funding: "wallet", reserved_cents: reserved?.reserved_cents ?? null } });

  // Creators who listed this product (Ownership rows arrive in Phase 4), except those in a
  // block with the brand, either side (Phase 10).
  let notified = 0;
  const app_url = appUrlFrom(req);
  for (const creator_id of await postingMatchCreatorIds(db, { brand_id: brand.id, product_id: product.id, max: MAX_NOTIFY })) {
    try {
      const [creator] = await db.CreatorProfile.filter({ id: creator_id });
      if (!creator?.user_id || creator.status !== "active") continue;
      await notify(caller, {
        user_id: creator.user_id,
        event: "posting_match",
        data: { brand_name: brand.name, product_title: product.title, question_text: question.text, price_cents: posting.price_cents, posting_id: posting.id },
        app_url,
      });
      notified += 1;
    } catch (error) {
      console.warn("publish_posting: notify failed", error?.message);
    }
  }
  return { posting: postingOut({ ...posting, ...patch }, { product, question }), notified };
});
