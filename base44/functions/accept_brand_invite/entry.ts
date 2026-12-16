import { allowFields, getUser, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { refuseSuspended } from "../../shared/v1/admin.ts";
import { inviteExpired, sha256Hex } from "../../shared/v1/brand.ts";

// The invited person opens the link while signed in. The invite only works for
// the email it was sent to, so a forwarded link can't be used by someone else.
// A suspended person can't join a brand (forbidden, reason suspended).
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getUser(req));
  await rateLimit(caller, { name: "accept_brand_invite", limit: 20, windowSeconds: 3600 });
  const { token } = allowFields(input, ["token"]);
  const gone = () => new ApiError("not_found", "This invite link isn't valid any more. Ask for a new one.");
  if (typeof token !== "string" || !/^[A-Za-z0-9]{20,64}$/.test(token)) throw gone();

  const db = caller.base44.asServiceRole.entities;
  await refuseSuspended(db, caller);
  const [invite] = await db.BrandMember.filter({ invite_token_hash: await sha256Hex(token), status: "invited" });
  if (!invite || inviteExpired(invite)) throw gone();
  if ((invite.email ?? "").toLowerCase() !== (caller.email ?? "").toLowerCase()) {
    throw new ApiError("forbidden", "This invite was sent to a different email. Sign in with that email to accept it.", { reason: "wrong_email" });
  }
  const [brand] = await db.Brand.filter({ id: invite.brand_id });
  if (!brand || brand.status === "suspended") throw gone();

  const [already] = await db.BrandMember.filter({ brand_id: invite.brand_id, user_id: caller.user_id, status: "active" });
  if (already) {
    await db.BrandMember.update(invite.id, { status: "removed", invite_token_hash: "" });
  } else {
    await db.BrandMember.update(invite.id, { status: "active", user_id: caller.user_id, invite_token_hash: "" });
  }
  await db.AuditLog.create({ actor_user_id: caller.user_id, action: "brand.invite_accepted", target_kind: "brand_member", target_id: invite.id, after: { brand_id: invite.brand_id } });
  try {
    await caller.base44.auth.updateMe({ active_mode: "brand" });
  } catch (error) {
    console.warn("accept_brand_invite: couldn't set active_mode", error?.message);
  }
  return { brand_id: invite.brand_id };
});
