import { allowFields, getById, getUser, isRecordId, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { myItem } from "../../shared/v1/creator-profile.ts";
import { CODE_MINUTES, newCode } from "../../shared/v1/ownership-proof.ts";

// Gives the creator a 6-character code to write on paper next to the item. Valid
// for 30 minutes. Starting again replaces the code (a check still running for the
// old photo is then ignored). A verified item can't start again.
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getUser(req));
  await rateLimit(caller, { name: "start_ownership_proof", limit: 20, windowSeconds: 3600 });
  const data = allowFields(input, ["ownership_id"]);
  const { db, item } = await myItem(caller, data.ownership_id, { isRecordId, getById, ApiError });
  if (item.proof?.status === "verified") throw new ApiError("invalid_state", "This item is already verified.", { reason: "already_verified" });
  const code = newCode();
  const expires_at = new Date(Date.now() + CODE_MINUTES * 60_000).toISOString();
  const prev = item.proof ?? {};
  await db.Ownership.update(item.id, {
    proof: {
      // A new code starts a new try: a photo still waiting (pending or with a founder)
      // is dropped with its status, so the founder queue never shows an item without a photo.
      status: prev.status === "rejected" ? "rejected" : "none",
      method: "code_photo",
      code,
      code_expires_at: expires_at,
      attempt: prev.attempt ?? 0,
      ...(prev.status === "rejected" && prev.note ? { note: prev.note } : {}),
    },
  });
  return { code, expires_at };
});
