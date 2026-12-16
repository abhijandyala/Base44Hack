import { allowFields, getById, getUser, isRecordId, requireBrandMember } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";

// The brand owner removes a teammate or cancels a pending invite. A brand always
// keeps at least one owner.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["brand_id", "member_id"]);
  const { brand } = await requireBrandMember(caller, data.brand_id, "owner");
  await rateLimit(caller, { name: "remove_brand_member", limit: 60, windowSeconds: 3600 });
  if (!isRecordId(data.member_id)) {
    throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "member_id", message: "member_id is required" }] });
  }
  const db = caller.base44.asServiceRole.entities;
  const target = await getById(db.BrandMember, data.member_id);
  if (!target || target.brand_id !== brand.id || target.status === "removed") {
    throw new ApiError("not_found", "That person isn't on this team.");
  }
  if (target.role === "owner" && target.status === "active") {
    const owners = await db.BrandMember.filter({ brand_id: brand.id, role: "owner", status: "active" });
    if (owners.length <= 1) throw new ApiError("invalid_state", "A brand needs at least one owner.", { reason: "last_owner" });
  }
  await db.BrandMember.update(target.id, { status: "removed", invite_token_hash: "" });
  await db.AuditLog.create({ actor_user_id: caller.user_id, action: "brand.member_removed", target_kind: "brand_member", target_id: target.id, after: { email: target.email, was: target.status } });
  return { ok: true };
});
