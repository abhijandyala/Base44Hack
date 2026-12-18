import { allowFields, getById, getUser, isRecordId, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { setAnswerStatus } from "../../shared/v1/answers.ts";
import { emailAskers } from "../../shared/v1/ask.ts";
import { appUrlFrom, notify } from "../../shared/v1/notify.ts";
import { postingForMember } from "../../shared/v1/posting-access.ts";

const MESSAGES = {
  not_ready: "This answer is still being made.",
  already_published: "This answer is already live.",
  already_withdrawn: "This answer is already off your pages.",
  removed_by_creatory: "Creatory took this answer down, so it can't go back up.",
};

// A brand admin or owner publishes a ready answer (it goes on the widget and its
// answer page) or withdraws it. Another brand's answer, a demo one or a bad id
// answers not_found.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  requireSignedIn(caller);
  const data = allowFields(input, ["answer_id", "action"]);
  if (!["publish", "withdraw"].includes(data.action)) {
    throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "action", message: "action must be publish or withdraw" }] });
  }
  const notFound = () => new ApiError("not_found", "That answer doesn't exist.");
  if (!isRecordId(data.answer_id)) throw notFound();
  await rateLimit(caller, { name: "set_answer_status", limit: 60, windowSeconds: 60 });
  const db = caller.base44.asServiceRole.entities;
  const answer = await getById(db.Answer, data.answer_id);
  if (!answer || answer.is_demo) throw notFound();
  const { posting } = await postingForMember(caller, answer.posting_id, "admin");
  if (posting.brand_id !== answer.brand_id) throw notFound();
  const app_url = appUrlFrom(req);
  const out = await setAnswerStatus(db, { answer, action: data.action, actor: caller.user_id }, {
    // Publishing sends one email to each shopper who asked for it (then forgets the address).
    onPublished: async (published, question) => {
      const [brand, product] = await Promise.all([getById(db.Brand, published.brand_id), published.product_id ? getById(db.BrandProduct, published.product_id) : null]);
      await emailAskers(db, {
        question_id: question.id,
        send: (email) => notify(caller, { email, event: "question_answered", app_url, data: { answer_id: published.id, question: question.text, brand_name: brand?.name ?? null, product_title: product?.title ?? null } }),
      });
    },
  });
  if (out.error) throw new ApiError("invalid_state", MESSAGES[out.error] ?? "That can't change now.", { reason: out.error });
  return out;
});
