import { createClientFromRequest } from "npm:@base44/sdk";
import { verifyFromRailway } from "../../shared/railway.ts";
import { appUrlFrom, notify } from "../../shared/v1/notify.ts";

const OID = /^[0-9a-f]{24}$/i;
const reply = (status, body) => Response.json(body, { status });

// Railway → Base44: the result of an ownership photo check. Only calls signed by
// Railway are accepted. Safe to repeat: a result for an older attempt, or for a proof
// that's no longer pending (a founder already decided), is ignored. Only "verified"
// verifies; anything else becomes needs_admin (never an automatic rejection).
export default async (req) => {
  if (req.method !== "POST") return reply(400, { code: "invalid_input", message: "POST only." });
  let result;
  try {
    result = await verifyFromRailway(req, "rw_ownership_result");
  } catch {
    return reply(409, { code: "invalid_state", message: "This app isn't connected to Railway yet." });
  }
  if (!result.ok) return reply(401, { code: "unauthorized", message: "Bad signature.", reason: result.reason });

  const { ownership_id, attempt, status, ai, note } = result.body ?? {};
  if (typeof ownership_id !== "string" || !OID.test(ownership_id) || !Number.isInteger(attempt)) {
    return reply(400, { code: "invalid_input", message: "ownership_id and attempt are required." });
  }
  const caller = { base44: createClientFromRequest(req) };
  const db = caller.base44.asServiceRole.entities;
  const [item] = await db.Ownership.filter({ id: ownership_id });
  if (!item) return reply(404, { code: "not_found", message: "No such item." });
  const proof = item.proof ?? {};
  if (proof.attempt !== attempt || proof.status !== "pending") return Response.json({ data: { ok: true, ignored: true } });

  const cleanAi = ai && typeof ai === "object"
    ? { reads_code: ai.reads_code === true, shows_item: ai.shows_item === true, confidence: Math.min(1, Math.max(0, Number(ai.confidence) || 0)) }
    : null;
  const verified = status === "verified" && cleanAi?.reads_code && cleanAi?.shows_item;
  const now = new Date().toISOString();
  await db.Ownership.update(item.id, {
    proof: {
      ...proof,
      status: verified ? "verified" : "needs_admin",
      ...(cleanAi ? { ai: cleanAi } : {}),
      ...(verified ? { verified_at: now } : { note: typeof note === "string" ? note.slice(0, 200) : "needs a founder" }),
    },
  });
  if (verified && !item.is_demo) {
    const [creator] = await db.CreatorProfile.filter({ id: item.creator_id });
    if (creator?.user_id) {
      await notify(caller, { user_id: creator.user_id, event: "ownership_verified", data: { item_label: item.item_label }, app_url: appUrlFrom(req) }).catch((e) => console.warn(`rw_ownership_result: notify failed (${e?.message})`));
    }
  }
  return Response.json({ data: { ok: true, status: verified ? "verified" : "needs_admin" } });
};
