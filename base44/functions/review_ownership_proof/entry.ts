import { allowFields, getUser, isRecordId, requireAdmin } from "../../shared/access.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { appUrlFrom, notify } from "../../shared/v1/notify.ts";
import { REJECT_REASONS } from "../../shared/v1/ownership-proof.ts";

// Founders only: verify or reject an ownership proof by hand. Rejecting needs a
// reason from the fixed list; the creator is told why and can try again. Each decision
// is written to AuditLog (Phase 10).
export default handle(async ({ req, input }) => {
  const caller = requireAdmin(await getUser(req));
  const data = allowFields(input, ["ownership_id", "decision", "reason"]);
  if (!isRecordId(data.ownership_id)) throw new ApiError("not_found", "No such item.");
  if (!["verify", "reject"].includes(data.decision)) throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "decision", message: "decision must be verify or reject" }] });
  if (data.decision === "reject" && !REJECT_REASONS[data.reason]) {
    throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "reason", message: `reason must be one of ${Object.keys(REJECT_REASONS).join(", ")}` }] });
  }
  const db = caller.base44.asServiceRole.entities;
  const [item] = await db.Ownership.filter({ id: data.ownership_id });
  if (!item || item.removed_at) throw new ApiError("not_found", "No such item.");
  const proof = item.proof ?? {};
  if (!["needs_admin", "pending"].includes(proof.status)) throw new ApiError("invalid_state", "This proof isn't waiting for a check.", { reason: "not_waiting" });

  const now = new Date().toISOString();
  const verified = data.decision === "verify";
  const reason = verified ? null : REJECT_REASONS[data.reason];
  await db.Ownership.update(item.id, {
    proof: { ...proof, status: verified ? "verified" : "rejected", reviewed_by: caller.user_id, ...(verified ? { verified_at: now } : { note: reason }) },
  });
  await db.AuditLog.create({
    actor_user_id: caller.user_id,
    action: verified ? "ownership.verified" : "ownership.rejected",
    target_kind: "Ownership",
    target_id: item.id,
    before: { status: proof.status },
    after: { status: verified ? "verified" : "rejected", ...(verified ? {} : { reason_code: data.reason }) },
  }).catch((e) => console.error(`review_ownership_proof: audit write failed (${e?.message})`));
  if (!item.is_demo) {
    const [creator] = await db.CreatorProfile.filter({ id: item.creator_id });
    if (creator?.user_id) {
      await notify(caller, { user_id: creator.user_id, event: verified ? "ownership_verified" : "ownership_rejected", data: { item_label: item.item_label, reason }, app_url: appUrlFrom(req) }).catch((e) => console.warn(`review_ownership_proof: notify failed (${e?.message})`));
    }
  }
  return { ownership_id: item.id, status: verified ? "verified" : "rejected" };
});
