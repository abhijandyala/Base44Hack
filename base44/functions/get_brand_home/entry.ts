import { allowFields, getUser } from "../../shared/access.ts";
import { handle } from "../../shared/response.ts";
import { brandForRead } from "../../shared/v1/brand-read.ts";
import { emptyCounts, HOME_REVIEW, homeCounts, nextAction, plays7d, postingOrder, videoCounts } from "../../shared/v1/brand-home.ts";
import { postingOut } from "../../shared/v1/postings.ts";

const DAY = 86_400_000;

// The brand Home in one call: the next action, postings with videos to review,
// counts, wallet (null until Phase 8 moves real money) and plays for 7 days
// (null until an answer has gone live). Nothing is estimated.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["brand_id"]);
  const { brand } = await brandForRead(caller, req, data.brand_id);
  const db = caller.base44.asServiceRole.entities;
  const q = { brand_id: brand.id };
  const [products, questions, postings, submissions, answers] = await Promise.all([
    db.BrandProduct.filter(q, "-created_date", 5000),
    db.BrandQuestion.filter(q, "-created_date", 2000),
    db.Posting.filter(q, "-created_date", 1000),
    db.Submission.filter(q, "-created_date", 5000),
    db.Answer.filter(q, "-created_date", 5000),
  ]);
  const since = new Date(Date.now() - 7 * DAY).toISOString().slice(0, 10);
  const stats = answers.length ? (await db.AnswerStatDaily.filter(q, "-date", 500)).filter((s) => s.date >= since) : [];

  const counts = homeCounts({ products, questions, postings, submissions, answers });
  const readyBy = videoCounts(submissions);
  const productBy = new Map(products.map((p) => [p.id, p]));
  const review = postings
    .filter((p) => (readyBy.get(p.id)?.ready ?? 0) > 0)
    .sort((a, b) => readyBy.get(b.id).ready - readyBy.get(a.id).ready || postingOrder(a, b))
    .slice(0, HOME_REVIEW)
    .map((p) => ({ ...postingOut(p, { product: productBy.get(p.product_id) }), counts: readyBy.get(p.id) ?? emptyCounts() }));

  return {
    brand: { id: brand.id, name: brand.name, status: brand.status },
    next_action: nextAction({ brand, counts, postings, questions, readyBy }),
    postings_needing_review: review,
    counts,
    wallet: null,
    plays_7d: plays7d(stats, answers),
  };
});
