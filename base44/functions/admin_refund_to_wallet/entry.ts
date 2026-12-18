import { allowFields, getById, getUser, requireAdmin } from "../../shared/access.ts";
import { callRailway } from "../../shared/railway.ts";
import { handle } from "../../shared/response.ts";
import { refundToWallet } from "../../shared/v1/admin.ts";
import { appUrlFrom, notify } from "../../shared/v1/notify.ts";

// Founders only (Phase 10): take back an approved wallet video that is still clearing.
// Railway reverses the approval (price + fee back to the brand's wallet), the answer comes
// down, the creator is told why and the brand gets an in-app note. Already paid out:
// Railway refuses (not_clearing) and the money runbook says what to do.
export default handle(async ({ req, input }) => {
  const caller = requireAdmin(await getUser(req));
  const data = allowFields(input, ["submission_id", "note"]);
  const db = caller.base44.asServiceRole.entities;
  const sub = await getById(db.Submission, data.submission_id);
  const app_url = appUrlFrom(req);
  return refundToWallet(db, { sub, note: data.note, actor: caller.user_id }, {
    railway: callRailway,
    notify: (n) => notify(caller, { ...n, app_url }),
  });
});
