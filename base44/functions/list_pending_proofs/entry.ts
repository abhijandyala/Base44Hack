import { getUser, requireAdmin } from "../../shared/access.ts";
import { handle } from "../../shared/response.ts";

const STUCK_MS = 15 * 60_000;

// Founders only: ownership proofs a person has to check (needs_admin), plus any still
// "pending" after 15 minutes (a check that never came back). Oldest first.
export default handle(async ({ req }) => {
  const caller = requireAdmin(await getUser(req));
  const db = caller.base44.asServiceRole.entities;
  const rows = await db.Ownership.list("-updated_date", 1000);
  const now = Date.now();
  const waiting = rows.filter(
    (o) => !o.removed_at && !o.is_demo && (o.proof?.status === "needs_admin" || (o.proof?.status === "pending" && now - Date.parse(o.proof?.submitted_at ?? "") > STUCK_MS)),
  );
  const creatorIds = [...new Set(waiting.map((o) => o.creator_id))];
  const creators = creatorIds.length ? await db.CreatorProfile.filter({ id: { $in: creatorIds } }, undefined, 1000) : [];
  const byId = new Map(creators.map((c) => [c.id, c]));
  waiting.sort((a, b) => Date.parse(a.proof?.submitted_at ?? a.updated_date) - Date.parse(b.proof?.submitted_at ?? b.updated_date));
  return {
    items: waiting.slice(0, 200).map((o) => ({
      ownership_id: o.id,
      item_label: o.item_label,
      variant_label: o.variant_label ?? null,
      creator: { id: o.creator_id, first_name: byId.get(o.creator_id)?.first_name ?? null, photo_url: byId.get(o.creator_id)?.photo_url ?? null },
      status: o.proof.status,
      code: o.proof.code ?? null,
      photo_url: o.proof.photo_url ?? null,
      ai: o.proof.ai ?? null,
      note: o.proof.note ?? null,
      submitted_at: o.proof.submitted_at ?? null,
    })),
  };
});
