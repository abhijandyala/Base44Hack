import { allowFields, getUser, requireBrandMember } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { INVITE_ROLES, MAX_MEMBERS, memberOut, normalizeEmail, sha256Hex } from "../../shared/v1/brand.ts";
import { randomKey } from "../../shared/v1/me.ts";
import { appUrlFrom, notify } from "../../shared/v1/notify.ts";

// A brand admin invites a teammate by email. The invite link carries a one-time
// token; only its SHA-256 is stored. Inviting the same email again sends a fresh
// link and makes the old one stop working. The response also carries the link
// (invite_path) so the admin can copy it while email is in its log-only fallback.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["brand_id", "email", "role"]);
  const { brand } = await requireBrandMember(caller, data.brand_id, "admin");
  const email = normalizeEmail(data.email);
  const role = data.role ?? "member";
  const field_errors = [];
  if (!email) field_errors.push({ field: "email", message: "email must be an email address" });
  if (!INVITE_ROLES.includes(role)) field_errors.push({ field: "role", message: "role must be admin or member" });
  if (field_errors.length) throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors });
  await rateLimit(caller, { name: "invite_brand_member", limit: 30, windowSeconds: 3600 });

  const db = caller.base44.asServiceRole.entities;
  const rows = await db.BrandMember.filter({ brand_id: brand.id });
  const live = rows.filter((m) => m.status !== "removed");
  const existing = live.find((m) => (m.email ?? "").toLowerCase() === email);
  if (existing?.status === "active") {
    throw new ApiError("invalid_state", "That person is already on the team.", { reason: "already_member" });
  }
  if (!existing && live.length >= MAX_MEMBERS) {
    throw new ApiError("invalid_state", `A brand can have up to ${MAX_MEMBERS} people.`, { reason: "team_full" });
  }

  const token = randomKey(32);
  const invite_token_hash = await sha256Hex(token);
  const member = existing
    ? { ...existing, ...(await db.BrandMember.update(existing.id, { role, invite_token_hash })), role, updated_date: new Date().toISOString() }
    : await db.BrandMember.create({ brand_id: brand.id, email, role, status: "invited", invite_token_hash });
  await db.AuditLog.create({ actor_user_id: caller.user_id, action: existing ? "brand.invite_resent" : "brand.invite", target_kind: "brand_member", target_id: member.id, after: { email, role } });

  const invite_path = `/invite?token=${token}`;
  let user_id;
  try {
    [{ id: user_id } = {}] = await db.User.filter({ email });
  } catch {
    user_id = undefined;
  }
  try {
    await notify(caller, {
      ...(user_id ? { user_id } : {}),
      email,
      event: "brand_invite",
      data: { brand_name: brand.name, inviter_name: caller.user?.full_name ?? null, role, accept_path: invite_path },
      app_url: appUrlFrom(req),
    });
  } catch (error) {
    console.warn("invite_brand_member: notification failed", error?.message);
  }
  return { member: memberOut(member), invite_path };
});
