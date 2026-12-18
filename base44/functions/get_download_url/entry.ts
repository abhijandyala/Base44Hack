import { allowFields, getById, getUser, isRecordId, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { callRailway } from "../../shared/railway.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { CAN_DOWNLOAD, downloadLink, downloadRemoved } from "../../shared/v1/answers.ts";
import { postingForMember } from "../../shared/v1/posting-access.ts";
import { videoProvider } from "../../shared/video.ts";

// The clean file of an approved answer, for the brand's team. Every download is
// logged in Railway first (download_audit); if Railway can't log it, no link.
// Mux: a 5-minute signed MP4 link. Dev mode: the original file, which doesn't expire.
// Refused (removed_by_creatory) once a founder took the answer down or refunded the video.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  requireSignedIn(caller);
  const data = allowFields(input, ["answer_id"]);
  const notFound = () => new ApiError("not_found", "That answer doesn't exist.");
  if (!isRecordId(data.answer_id)) throw notFound();
  await rateLimit(caller, { name: "get_download_url", limit: 30, windowSeconds: 60 });
  const db = caller.base44.asServiceRole.entities;
  const answer = await getById(db.Answer, data.answer_id);
  if (!answer || answer.is_demo) throw notFound();
  const { posting } = await postingForMember(caller, answer.posting_id, "member");
  if (posting.brand_id !== answer.brand_id) throw notFound();
  const sub = await getById(db.Submission, answer.submission_id);
  // Taken down or refunded to the brand's wallet by a founder: the brand doesn't keep the file.
  if (downloadRemoved(answer, sub)) throw new ApiError("invalid_state", "Creatory removed this video, so it can't be downloaded.", { reason: "removed_by_creatory" });
  if (!CAN_DOWNLOAD.has(answer.status)) throw new ApiError("invalid_state", "The file is still being made.", { reason: "not_ready" });
  const link = sub ? await downloadLink({ provider: videoProvider(), sub }) : null;
  if (!link) throw new ApiError("invalid_state", "The file isn't ready to download yet.", { reason: "not_ready" });
  try {
    await callRailway("/v1/downloads", { answer_id: answer.id, brand_id: answer.brand_id, user_id: caller.user_id, mode: link.mode });
  } catch (err) {
    console.warn("download not logged", answer.id, err?.message);
    throw new ApiError("temporary_failure", "Couldn't start the download. Try again.", { reason: "not_logged" });
  }
  return link;
});
