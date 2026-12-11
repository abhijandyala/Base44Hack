// Retry-safe operations: the same operation_id gives the same result, and the
// work runs once. Every mutating function wraps its work in withOperation().
//
//   const data = await withOperation(caller, { function_name: "review_group",
//     operation_id: input.operation_id, retailer_id }, async () => { ...; return data })
//
// Keyed by (actor_email, function_name, operation_id): one user can never replay
// another user's id to read their stored result.
//
// Concurrency limit: Base44 entities have no unique constraint, so two calls
// that claim within the same instant can both pass the first lookup. The
// re-read after the claim picks one winner (earliest created_date, then id);
// the loser marks its row superseded and answers like a retry. Work that has
// already started in a loser cannot be undone, so fn must not have side effects
// before it starts (it starts only after the re-read). Docs: docs/backend.md.

import { ApiError } from "./response.ts";

// A pending claim older than this is treated as abandoned (the function crashed
// or timed out) and may be claimed again.
export const STALE_PENDING_MS = 120_000;
const MAX_OPERATION_ID = 100;

const byClaimOrder = (a, b) =>
  String(a.created_date).localeCompare(String(b.created_date)) || String(a.id).localeCompare(String(b.id));

const ageMs = (row) => Date.now() - Date.parse(row.created_date ?? "");

const isLive = (row) =>
  row.status === "completed" || (row.status === "pending" && !(ageMs(row) > STALE_PENDING_MS));

function answerFromExisting(row) {
  if (row.status === "completed") {
    return { done: true, data: JSON.parse(row.result_json ?? "null") };
  }
  throw new ApiError(
    "temporary_failure",
    "This request is still being processed. Retry with the same operation_id shortly.",
  );
}

export function checkOperationId(operation_id) {
  if (typeof operation_id !== "string" || operation_id.trim() === "") {
    throw new ApiError("invalid_input", "Some fields are not valid.", {
      field_errors: [{ field: "operation_id", message: "operation_id is required" }],
    });
  }
  if (operation_id.length > MAX_OPERATION_ID) {
    throw new ApiError("invalid_input", "Some fields are not valid.", {
      field_errors: [{ field: "operation_id", message: `operation_id must be at most ${MAX_OPERATION_ID} characters` }],
    });
  }
  return operation_id;
}

// caller: from getCaller() and already authorised. fn: the work, returning the
// success data (JSON-serialisable). Returns that data, stored or fresh.
export async function withOperation(caller, { function_name, operation_id, retailer_id = null }, fn) {
  checkOperationId(operation_id);
  const log = caller.base44.asServiceRole.entities.OperationLog;
  const key = { actor_email: caller.email, function_name, operation_id };

  // 1. Already done, or still running? Answer from the earliest live row.
  const existing = (await log.filter(key)).filter(isLive).sort(byClaimOrder);
  if (existing.length > 0) {
    return answerFromExisting(existing[0]).data;
  }

  // 2. Claim, then re-read to catch a parallel claim that passed step 1 too.
  const claim = await log.create({ ...key, retailer_id, status: "pending" });
  const contenders = (await log.filter(key)).filter(isLive).sort(byClaimOrder);
  const winner = contenders[0];
  if (winner !== undefined && winner.id !== claim.id) {
    await log.update(claim.id, { status: "superseded" });
    return answerFromExisting(winner).data;
  }

  // 3. Ours: run the work once and store its result.
  try {
    const data = await fn();
    await log.update(claim.id, {
      status: "completed",
      result_json: JSON.stringify(data ?? null),
      completed_at: new Date().toISOString(),
    });
    return data ?? null;
  } catch (error) {
    // A failed attempt is not replayed: the same operation_id may run again.
    await log
      .update(claim.id, { status: "failed", error_code: error?.isApiError ? error.code : "temporary_failure" })
      .catch(() => {});
    throw error;
  }
}
