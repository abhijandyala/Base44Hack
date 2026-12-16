import { allowFields, getUser } from "../../shared/access.ts";
import { handle } from "../../shared/response.ts";
import { postingContext, postingForMember } from "../../shared/v1/posting-access.ts";
import { postingOut } from "../../shared/v1/postings.ts";

// One posting for the brand's builder screen, with its question and product.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["posting_id"]);
  const { db, posting, member } = await postingForMember(caller, data.posting_id);
  const { question, product } = await postingContext(db, posting);
  return {
    posting: postingOut(posting, { product, question }),
    question: question ? { id: question.id, text: question.text, status: question.status } : null,
    can_publish: member.role !== "member",
  };
});
