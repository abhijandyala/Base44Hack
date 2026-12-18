import { allowFields, getById, getUser, isRecordId } from "../../shared/access.ts";
import { marketContext } from "../../shared/market/guard.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { answerPage, ownsAnswer } from "../../shared/v1/answer-page.ts";

// Public: the shareable page for one published answer. Anything not published on the
// answer page (processing, ready, withdrawn) answers not_found, as do demo answers on
// live. 120 a minute per IP. answer.mine (Phase 10) is true for its creator and its
// brand's team, who get no Report button.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  await rateLimit(caller, { name: "get_answer_page", limit: 120, windowSeconds: 60, by: "ip" });
  const data = allowFields(input, ["answer_id"]);
  const notFound = () => new ApiError("not_found", "This answer isn't available.");
  if (!isRecordId(data.answer_id)) throw notFound();
  const db = caller.base44.asServiceRole.entities;
  const answer = await getById(db.Answer, data.answer_id);
  if (!answer || (answer.is_demo && marketContext(caller, req).isLive)) throw notFound();
  const page = await answerPage(db, answer);
  if (!page) throw notFound();
  const mine = caller.is_signed_in ? await ownsAnswer(db, caller.user_id, answer) : false;
  return { ...page, answer: { ...page.answer, mine } };
});
