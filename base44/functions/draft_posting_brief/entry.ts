import { allowFields, getById, getUser, isRecordId, requireBrandMember, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { BRIEF_SCHEMA, briefPrompt, shapeBrief, templateBrief } from "../../shared/v1/postings.ts";

// Base44's built-in AI drafts a brief for one question: requirements, a 20-second shot
// list, things to avoid, who can answer, and a suggested price. Nothing is saved.
// "Here's how it fits me" answers, never a forced yes/no: shapeBrief enforces it.
// If the AI fails, a plain template brief comes back (source: "template").
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getUser(req));
  const data = allowFields(input, ["question_id"]);
  if (!isRecordId(data.question_id)) {
    throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "question_id", message: "question_id is required" }] });
  }
  const db = caller.base44.asServiceRole.entities;
  const question = await getById(db.BrandQuestion, data.question_id);
  if (!question || question.is_demo) throw new ApiError("not_found", "That question doesn't exist.");
  let brand;
  try {
    ({ brand } = await requireBrandMember(caller, question.brand_id));
  } catch (error) {
    if (error?.code === "forbidden" && !error.extras?.reason) throw new ApiError("not_found", "That question doesn't exist.");
    throw error;
  }
  if (question.status === "rejected") throw new ApiError("invalid_state", "Restore this question first.", { reason: "question_rejected" });
  await rateLimit(caller, { name: "draft_posting_brief", limit: 30, windowSeconds: 3600 });
  const product = question.product_id ? await getById(db.BrandProduct, question.product_id) : null;

  let ai = null;
  try {
    ai = await Promise.race([
      caller.base44.asServiceRole.integrations.Core.InvokeLLM({ prompt: briefPrompt({ question, product, brand }), response_json_schema: BRIEF_SCHEMA }),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 25_000)),
    ]);
  } catch (error) {
    console.warn("draft_posting_brief: AI unavailable", error?.message);
  }
  if (!ai || typeof ai !== "object") return { ...templateBrief({ question, product }), source: "template" };
  return { ...shapeBrief(ai, { question, product }), source: "ai" };
});
