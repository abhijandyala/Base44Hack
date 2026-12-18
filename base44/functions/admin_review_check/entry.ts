import { allowFields, getById, getUser, requireAdmin } from "../../shared/access.ts";
import { handle } from "../../shared/response.ts";
import { reviewCheck } from "../../shared/v1/admin.ts";
import { appUrlFrom, notify } from "../../shared/v1/notify.ts";

// Founders only (Phase 10): pass or fail a video the checks flagged (unsafe, or maybe
// AI-made). Pass clears "needs your eye"; fail moves it to failed_check and tells the
// creator why (reason_code unsafe_content or likely_ai_generated). Approved videos go
// through admin_refund_to_wallet instead.
export default handle(async ({ req, input }) => {
  const caller = requireAdmin(await getUser(req));
  const data = allowFields(input, ["submission_id", "decision", "reason_code", "note"]);
  const db = caller.base44.asServiceRole.entities;
  const sub = await getById(db.Submission, data.submission_id);
  const app_url = appUrlFrom(req);
  return reviewCheck(db, { sub, decision: data.decision, reason_code: data.reason_code, note: data.note, actor: caller.user_id }, {
    notify: (n) => notify(caller, { ...n, app_url }),
  });
});
