// Money (Phase 8 card 3). Railway's ledger holds every cent; Base44 asks it to reserve,
// approve and release, and keeps read-only copies that Railway pushes to rw_money_update.
//
// - A posting with funding "wallet" reserves answers_wanted × (price + fee) when it goes
//   live. Postings published before Phase 8 stay "manual": no reservation, paid by hand.
// - An approval moves price + fee out of the reservation (creators pay nothing).
// - A posting that stops (closed or cancelled, picking over, or completed) gets back what
//   it still holds.
// Each call happens before Base44 changes anything, so a failed call changes nothing.
// Keys make retries safe: the same posting or video never moves money twice.
import { getById, isRecordId } from "../access.ts";
import { RailwayCallError } from "../railway.ts";
import { ApiError } from "../response.ts";
import { feeCents, LIVE } from "./postings.ts";

export const videoCents = (price) => price + feeCents(price);
export const reservationCents = (posting) => (posting.answers_wanted ?? 1) * videoCents(posting.price_cents ?? 0);
export const isWallet = (posting) => posting?.funding === "wallet";

// What a failed money call tells the brand. Nothing has changed when this is thrown.
export function moneyError(error) {
  if (error instanceof ApiError) return error;
  if (error instanceof RailwayCallError && error.reason === "insufficient_funds") {
    return new ApiError("invalid_state", "Your wallet doesn't have enough for this. Add money first.", { reason: "insufficient_funds" });
  }
  console.warn("money call failed", error?.status ?? "", error?.reason ?? error?.message ?? "");
  return new ApiError("temporary_failure", "Payments couldn't be reached, so nothing changed. Try again.", { reason: "payments_unreachable" });
}

export async function reserveFor(railway, posting) {
  if (!isWallet(posting)) return null;
  try {
    return await railway("/v1/reservations", {
      posting_id: posting.id,
      brand_id: posting.brand_id,
      amount_cents: reservationCents(posting),
      idempotency_key: `reserve:${posting.id}`,
    });
  } catch (error) {
    throw moneyError(error);
  }
}

export async function releaseFor(railway, posting) {
  if (!isWallet(posting)) return null;
  try {
    return await railway(`/v1/reservations/${posting.id}/release`, { brand_id: posting.brand_id, idempotency_key: `release:${posting.id}` });
  } catch (error) {
    throw moneyError(error);
  }
}

export async function approvalFor(railway, sub, posting) {
  if (!isWallet(posting)) return null;
  if (!railway) throw moneyError(new Error("no Railway"));
  const price = sub.price_cents ?? posting.price_cents;
  try {
    return await railway("/v1/approvals", {
      submission_id: sub.id,
      posting_id: posting.id,
      brand_id: posting.brand_id,
      creator_id: sub.creator_id,
      price_cents: price,
      fee_cents: feeCents(price),
      idempotency_key: `approve:${sub.id}`,
    });
  } catch (error) {
    throw moneyError(error);
  }
}

// ---------- rw_money_update ----------

const KINDS = { brand: "Brand", creator: "CreatorProfile", submission: "Submission" };
const PAYOUT_STATUSES = new Set(["not_set_up", "pending", "ready", "on_hold"]);
const STATES = ["none", "reserved", "clearing", "available", "paid", "released", "reversed"];
const cents = (v) => Number.isSafeInteger(v) && v >= 0;

export function checkMoneyUpdate(body) {
  if (!body || typeof body !== "object") return "body must be an object";
  if (!Object.hasOwn(KINDS, body.kind)) return "kind must be brand, creator or submission";
  if (!isRecordId(body.id)) return "id must be a record id";
  if (!Number.isSafeInteger(body.version) || body.version < 1) return "version must be a positive whole number";
  const v = body.values;
  if (!v || typeof v !== "object") return "values must be an object";
  if (body.kind === "brand" && !(cents(v.available_cents) && cents(v.reserved_cents))) return "brand values need available_cents and reserved_cents";
  if (body.kind === "creator" && !["clearing_cents", "available_cents", "in_transit_cents", "paid_cents"].every((k) => cents(v[k]))) return "creator values need clearing, available, in_transit and paid cents";
  if (body.kind === "submission" && (!STATES.includes(v.money_state) || (v.clears_at !== null && v.clears_at !== undefined && !Number.isFinite(Date.parse(v.clears_at))))) return "submission values need money_state and clears_at";
  if (body.events !== undefined && !Array.isArray(body.events)) return "events must be a list";
  return null;
}

// Two videos at the brand's most expensive live price: under that, the wallet is low.
async function lowLine(db, brand_id) {
  const live = (await db.Posting.filter({ brand_id }, "-created_date", 200)).filter((p) => LIVE.has(p.status) && isWallet(p));
  if (!live.length) return null;
  const video = Math.max(...live.map((p) => videoCents(p.price_cents ?? 0)));
  return { line: 2 * video, video };
}

async function tellBrand(db, notify, brand_id, input) {
  const team = (await db.BrandMember.filter({ brand_id, status: "active" }, "-created_date", 50)).filter((m) => m.role === "owner" || m.role === "admin");
  for (const m of team) {
    try {
      await notify({ user_id: m.user_id, ...input });
    } catch (err) {
      console.warn("money notify failed", input.event, err?.message);
    }
  }
}

/** Applies one copy from Railway if it is newer than what Base44 has. Safe to repeat. */
export async function applyMoneyUpdate(db, body, { notify = async () => {}, now = new Date() } = {}) {
  const row = await getById(db[KINDS[body.kind]], body.id);
  if (!row) return { ok: true, ignored: "gone" };
  if ((row.money_version ?? 0) >= body.version) return { ok: true, ignored: "stale" };
  const v = body.values;
  if (body.kind === "brand") {
    await db.Brand.update(row.id, { wallet_available_cents: v.available_cents, wallet_reserved_cents: v.reserved_cents, money_synced_at: now.toISOString(), money_version: body.version });
    for (const e of body.events ?? []) {
      if (e?.event === "topup_received" && cents(e.amount_cents)) {
        await tellBrand(db, notify, row.id, { event: "topup_received", data: { amount_cents: e.amount_cents, available_cents: v.available_cents, topup_id: e.topup_id } });
      }
    }
    // Crossing below the line (not every update while under it).
    const low = await lowLine(db, row.id);
    if (low && v.available_cents < low.line && (row.wallet_available_cents ?? 0) >= low.line) {
      await tellBrand(db, notify, row.id, { event: "wallet_low", data: { available_cents: v.available_cents, video_cents: low.video } });
    }
  } else if (body.kind === "creator") {
    await db.CreatorProfile.update(row.id, {
      earnings: { ...(row.earnings ?? {}), clearing: v.clearing_cents, available: v.available_cents, in_transit: v.in_transit_cents, paid: v.paid_cents },
      ...(PAYOUT_STATUSES.has(v.payout_status) ? { payout_status: v.payout_status, payouts_ready: v.payout_status === "ready" } : {}),
      money_version: body.version,
    });
    for (const e of body.events ?? []) {
      const input = e?.event === "payout_sent" && cents(e.amount_cents)
        ? { event: "payout_sent", data: { amount_cents: e.amount_cents, payout_id: e.payout_id } }
        : e?.event === "payout_failed" && cents(e.amount_cents)
          ? { event: "payout_failed", data: { amount_cents: e.amount_cents, payout_id: e.payout_id } }
          : e?.event === "payout_setup_needed" && cents(e.available_cents)
            ? { event: "payout_setup_needed", data: { available_cents: e.available_cents } }
            : null;
      if (!input || !row.user_id) continue;
      try {
        await notify({ user_id: row.user_id, ...input });
      } catch (err) {
        console.warn("money notify failed", input.event, err?.message);
      }
    }
  } else {
    await db.Submission.update(row.id, { money_state: v.money_state, ...(v.clears_at ? { clears_at: v.clears_at } : {}), money_version: body.version });
  }
  return { ok: true, applied: body.kind };
}
