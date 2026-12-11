import { getCaller, requireAdmin } from "../../shared/auth.ts";
import { recordEvent } from "../../shared/events.ts";
import { computeGroupCounts } from "../../shared/groups.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { groupView } from "../../shared/views.ts";

// Admin-only and idempotent. Stands in for Oasis until it is connected: builds
// one group (origin "fixture") from the sample questions about the filmed 22L
// setup. A second run returns the same group. Card 6 replaces it with a real
// Oasis group. Needs seed_demo and a sample import first.
const FILMED = { product_key: "atlas-field-camera-backpack", variant_key: "22l-standard-insert" };

export default handle(async ({ req }) => {
  const caller = requireAdmin(await getCaller(req));
  const db = caller.base44.asServiceRole.entities;

  const [retailer] = await db.Retailer.filter({ slug: "demo-gear-co" });
  const [product] = retailer ? await db.Product.filter({ retailer_id: retailer.id, ...FILMED }) : [];
  if (!retailer || !product) {
    throw new ApiError("invalid_state", "Run seed_demo first: the demo retailer or product is missing.");
  }

  const [existing] = await db.QuestionGroup.filter(
    { retailer_id: retailer.id, product_id: product.id, origin: "fixture" },
    "created_date",
    1,
  );
  if (existing) {
    return { group: groupView(existing), created: false };
  }

  const questions = (
    await db.Question.filter({ retailer_id: retailer.id, product_id: product.id, source: "demo_fixture" }, "asked_at", 50)
  ).sort((a, b) => String(a.asked_at).localeCompare(String(b.asked_at)));
  if (questions.length === 0) {
    throw new ApiError("invalid_state", "Import the sample questions first (import_questions with mode sample).");
  }

  const group = await db.QuestionGroup.create({
    retailer_id: retailer.id,
    product_id: product.id,
    batch_id: questions[0].batch_id,
    status: "suggested",
    origin: "fixture",
    representative_question: questions[0].question_text,
    member_question_ids: questions.map((q) => q.id),
    ...computeGroupCounts(questions),
    brief:
      "Show, in one continuous take, that a full-frame mirrorless body with a 24-70mm f/2.8 attached fits the 22L centre bay lens-down with the top divider folded up, and that the bag zips closed.",
    shot_outline:
      "0-3s: the bag's model label and the 22L standard insert. 3-9s: fold the top divider up. 9-15s: lower the camera with the 24-70 attached, lens down, into the centre bay. 15-20s: zip the bag fully closed.",
    setup: product.setup_notes,
    review_reason:
      "Fixture group standing in for Oasis: five differently worded questions all ask whether the body fits with the 24-70 attached, which one short clip can settle.",
  });
  await recordEvent(caller, { retailer_id: retailer.id, entity: "QuestionGroup", entity_id: group.id, to_status: "suggested", note: "fixture group created" });

  return { group: groupView(group), created: true };
});
