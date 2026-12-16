import { allowFields, getById, getUser, requireAdmin } from "../../shared/access.ts";
import { callRailway } from "../../shared/railway.ts";
import { handle } from "../../shared/response.ts";
import { resolveReport } from "../../shared/v1/admin.ts";
import { appUrlFrom, notify } from "../../shared/v1/notify.ts";

// Founders only (Phase 10): close an open report as dismissed, content_removed (the
// answer, message, video or posting comes down; a profile means suspending its owner)
// or user_suspended (admin_set_user_status on whoever is behind it). A note is required.
export default handle(async ({ req, input }) => {
  const caller = requireAdmin(await getUser(req));
  const data = allowFields(input, ["report_id", "resolution", "note"]);
  const db = caller.base44.asServiceRole.entities;
  const report = await getById(db.Report, data.report_id);
  const app_url = appUrlFrom(req);
  return resolveReport(db, { report, resolution: data.resolution, note: data.note, actor: caller.user_id }, {
    railway: callRailway,
    notify: (n) => notify(caller, { ...n, app_url }),
  });
});
