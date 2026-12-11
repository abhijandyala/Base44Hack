// State history: one StateEvent row per status change, written by the function
// that made the change. Best effort: a failed history write is logged and never
// fails the action it describes.
//
//   await recordEvent(caller, { retailer_id, entity: "FilmTask", entity_id: task.id,
//     from_status: "submitted", to_status: "evidence_approved", note: "approved revision 2" });

export async function recordEvent(caller, { retailer_id, entity, entity_id, from_status = null, to_status, note = null }) {
  try {
    await caller.base44.asServiceRole.entities.StateEvent.create({
      retailer_id,
      entity,
      entity_id,
      from_status,
      to_status,
      actor_email: caller.email ?? null,
      at: new Date().toISOString(),
      note,
    });
  } catch (error) {
    console.error("recordEvent failed", entity, entity_id, to_status, error?.message);
  }
}
