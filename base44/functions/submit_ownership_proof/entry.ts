import { allowFields, getById, getUser, isRecordId, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { callRailway } from "../../shared/railway.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { myItem } from "../../shared/v1/creator-profile.ts";
import { appIdFrom, codeLive, isAppFile } from "../../shared/v1/ownership-proof.ts";

const bad = (field, message, reason) => new ApiError("invalid_input", "Some fields are not valid.", { reason, field_errors: [{ field, message }] });

// Sends the photo (uploaded first with Base44's UploadFile) for checking. The code
// must still be valid. Railway answers later through rw_ownership_result. If Railway
// can't take it, the proof goes straight to a founder (needs_admin) so the creator
// is never stuck.
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getUser(req));
  await rateLimit(caller, { name: "submit_ownership_proof", limit: 20, windowSeconds: 3600 });
  const data = allowFields(input, ["ownership_id", "photo_url"]);
  const { db, item } = await myItem(caller, data.ownership_id, { isRecordId, getById, ApiError });
  const proof = item.proof ?? {};
  if (proof.status === "verified") throw new ApiError("invalid_state", "This item is already verified.", { reason: "already_verified" });
  if (!codeLive(proof)) throw bad("code", "Your code expired. Get a new one and take the photo again.", "code_expired");
  if (typeof data.photo_url !== "string" || !isAppFile(data.photo_url, appIdFrom(req))) throw bad("photo_url", "Upload the photo first.");

  const attempt = (proof.attempt ?? 0) + 1;
  const pending = {
    status: "pending",
    method: "code_photo",
    code: proof.code,
    code_expires_at: new Date().toISOString(), // used up
    photo_url: data.photo_url,
    attempt,
    submitted_at: new Date().toISOString(),
  };
  await db.Ownership.update(item.id, { proof: pending });
  try {
    await callRailway("/v1/ownership-checks", { ownership_id: item.id, attempt, photo_url: data.photo_url, code: proof.code, item_label: item.item_label });
  } catch (error) {
    console.warn(`submit_ownership_proof: Railway didn't take the check (${error?.message}); a founder will check it`);
    await db.Ownership.update(item.id, { proof: { ...pending, status: "needs_admin", note: "automatic check unavailable" } });
    return { proof: { status: "needs_admin" } };
  }
  return { proof: { status: "pending" } };
});
