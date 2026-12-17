import { createClientFromRequest } from "npm:@base44/sdk";
import { clientIp } from "../../shared/access.ts";
import { decide, tokens } from "../../shared/match.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { PUBLIC_URL_SECONDS } from "../../shared/media.ts";
import { ApiError, handle, isString, maxLength, required, validate } from "../../shared/response.ts";
import { publicAnswerView } from "../../shared/views.ts";

// PUBLIC (no sign-in). "Has this exact setup been tested for my question?"
//   { product_key, variant_key?, question_text, setup_details?, retailer_slug? }
//   -> { status: "matched", answer }                         the tested clip for this exact variant
//    | { status: "needs_details", reason, message, missing?, variant_options? }
//    | { status: "untested", reason, message }
// Only "matched" ever carries an answer or a video. Never infers from a similar
// product or another variant: only published answers of the exact variant count.
const MESSAGES = {
  variant_required: "Which version do you have? Pick the exact variant so we only show what was tested.",
  retailer_required: "Several shops sell this product. Tell us which shop.",
  question_too_vague: "Tell us a bit more: what do you want to fit or do with this product?",
  unknown_product: "We haven't tested this product.",
  unknown_variant: "We haven't tested this version of the product.",
  variant_not_tested: "We haven't tested this setup yet.",
  question_not_tested: "We haven't tested this question for this product yet.",
  setup_not_tested: "We haven't tested this exact setup. The clip we have shows different gear.",
};

const reply = (status, reason, extra = {}) => ({ status, reason, message: MESSAGES[reason], ...extra });

// Up to about 100 reads a call, so 30 a minute per IP.
export default handle(async ({ req, input }) => {
  await rateLimit({ ip: clientIp(req) }, { name: "lookup_answer", limit: 30, windowSeconds: 60, by: "ip" });
  validate(input, {
    product_key: [required(), isString(), maxLength(100)],
    variant_key: [isString(), maxLength(100)],
    question_text: [required(), isString(), maxLength(500)],
    setup_details: [isString(), maxLength(500)],
    retailer_slug: [isString(), maxLength(100)],
  });

  const db = createClientFromRequest(req).asServiceRole.entities;
  const base44 = createClientFromRequest(req);
  let products = await db.Product.filter({ product_key: input.product_key.trim(), is_active: true }, "variant_key", 200);

  if (input.retailer_slug) {
    const [retailer] = await db.Retailer.filter({ slug: input.retailer_slug.trim() });
    products = retailer ? products.filter((p) => p.retailer_id === retailer.id) : [];
  }
  if (products.length === 0) return reply("untested", "unknown_product");
  if (new Set(products.map((p) => p.retailer_id)).size > 1) return reply("needs_details", "retailer_required", { missing: ["retailer_slug"] });

  let product;
  if (input.variant_key && input.variant_key.trim() !== "") {
    product = products.find((p) => p.variant_key === input.variant_key.trim());
    if (!product) return reply("untested", "unknown_variant");
  } else if (products.length === 1) {
    product = products[0];
  } else {
    return reply("needs_details", "variant_required", {
      missing: ["variant_key"],
      variant_options: products.map((p) => ({ variant_key: p.variant_key, display_name: p.display_name })),
    });
  }

  // Candidates: published answers for this exact variant, each with its group's vocabulary.
  const answers = await db.PublishedAnswer.filter({ product_id: product.id, status: "published" }, "-published_at", 50);
  const candidates = [];
  for (const answer of answers) {
    const [group] = await db.QuestionGroup.filter({ id: answer.group_id });
    if (!group || group.status !== "task_approved") continue;
    const members = group.member_question_ids?.length
      ? await db.Question.filter({ id: group.member_question_ids }, "created_date", 500)
      : [];
    const texts = [group.representative_question, group.setup, product.display_name, product.setup_notes, ...members.map((m) => m.question_text)];
    candidates.push({ answer, vocabulary: new Set(texts.flatMap(tokens)) });
  }

  const result = decide(input.question_text, input.setup_details, candidates);
  if (result.status !== "matched") {
    return reply(result.status, result.reason);
  }

  let video_url = null;
  try {
    const signed = await base44.asServiceRole.integrations.Core.CreateFileSignedUrl({
      file_uri: result.answer.public_video_ref,
      expires_in: PUBLIC_URL_SECONDS,
    });
    video_url = signed?.signed_url ?? null;
  } catch (error) {
    console.error("public signed url failed", error?.message);
  }
  if (video_url === null) {
    throw new ApiError("temporary_failure", "The answer's video is unavailable right now. Try again.");
  }
  return { status: "matched", answer: { ...publicAnswerView(result.answer), video_url } };
});
