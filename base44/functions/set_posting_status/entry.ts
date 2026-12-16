import { allowFields, getUser } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { handle } from "../../shared/response.ts";
import { postingForMember } from "../../shared/v1/posting-access.ts";
import { postingOut } from "../../shared/v1/postings.ts";
import { movePosting } from "../../shared/v1/posting-status.ts";
import { callRailway } from "../../shared/railway.ts";

// pause / resume / close / cancel (admin). close moves to picking when videos are
// ready, otherwise to closed. cancel only before any video came in. When a posting
// stops being live, its question goes back to verified so it can be posted again.
// The move itself is shared with admin_resolve_report (shared/v1/posting-status.ts).
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["posting_id", "action"]);
  const { db, posting } = await postingForMember(caller, data.posting_id, "admin");
  await rateLimit(caller, { name: "set_posting_status", limit: 60, windowSeconds: 3600 });
  const moved = await movePosting(db, callRailway, { posting, action: data.action, actor: caller.user_id });
  return { posting: postingOut(moved.posting, { product: moved.product, question: moved.question }) };
});
