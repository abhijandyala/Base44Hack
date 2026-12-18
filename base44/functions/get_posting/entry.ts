import { allowFields, getById, getUser, isRecordId } from "../../shared/access.ts";
import { marketContext } from "../../shared/market/guard.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { postingContext, postingForMember } from "../../shared/v1/posting-access.ts";
import { postingOut } from "../../shared/v1/postings.ts";

// One posting for the brand's builder screen, with its question and product.
// Seeded demo postings open read-only on localhost and staging (never on live).
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["posting_id"]);
  if (isRecordId(data.posting_id)) {
    const db = caller.base44.asServiceRole.entities;
    const demo = await getById(db.Posting, data.posting_id);
    if (demo?.is_demo) {
      if (marketContext(caller, req).isLive) throw new ApiError("not_found", "That posting doesn't exist.");
      const { question, product } = await postingContext(db, demo);
      return { posting: postingOut(demo, { product, question }), question: question ? { id: question.id, text: question.text, status: question.status } : null, can_publish: false, read_only: true };
    }
  }
  const { db, posting, member } = await postingForMember(caller, data.posting_id);
  const { question, product } = await postingContext(db, posting);
  return {
    posting: postingOut(posting, { product, question }),
    question: question ? { id: question.id, text: question.text, status: question.status } : null,
    can_publish: member.role !== "member",
    read_only: false,
  };
});
