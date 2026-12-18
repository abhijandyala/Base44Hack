// Identity and roles for every Product Proof backend function.
//
//   Brand staff  a signed-in user with a StaffMember row for the retailer.
//   Contributor  no global role: access comes only from FilmTask.contributor_email.
//   Public       no auth; public functions return allowlisted view models only.
//
// Retailer and StaffMember allow no browser access at all (RLS false), so they
// are read here with asServiceRole, after the caller's identity is known.
//
// Import with: import { getCaller, requireStaff, requireTaskAccess } from "../../shared/auth.ts";

import { createClientFromRequest } from "npm:@base44/sdk";
import { ApiError } from "./response.ts";

export const normalizeEmail = (email) => (typeof email === "string" ? email.trim().toLowerCase() : "");

async function currentUser(base44) {
  try {
    return await base44.auth.me();
  } catch (error) {
    const status = error?.status ?? error?.response?.status;
    if (status === 401 || status === 403) return null;
    throw error;
  }
}

// Who is calling. Never throws for a signed-out caller; check with requireSignedIn().
// Returns { base44, user, email, is_signed_in, is_admin, retailer_ids }.
export async function getCaller(req) {
  const base44 = createClientFromRequest(req);
  const user = await currentUser(base44);
  const email = normalizeEmail(user?.email);
  if (!email) {
    return { base44, user: null, email: null, is_signed_in: false, is_admin: false, retailer_ids: [] };
  }

  const rows = await base44.asServiceRole.entities.StaffMember.filter({ user_email: email });
  const retailer_ids = [...new Set(rows.map((row) => row.retailer_id).filter(Boolean))];
  return { base44, user, email, is_signed_in: true, is_admin: user.role === "admin", retailer_ids };
}

export function requireSignedIn(caller) {
  if (!caller.is_signed_in) {
    throw new ApiError("unauthorized", "Sign in to continue.");
  }
  return caller;
}

// Staff of this exact retailer, or unauthorized. Returns the retailer_id.
export function requireStaff(caller, retailer_id) {
  requireSignedIn(caller);
  if (typeof retailer_id !== "string" || !caller.retailer_ids.includes(retailer_id)) {
    throw new ApiError("unauthorized", "You don't have access to this retailer.");
  }
  return retailer_id;
}

// For staff functions that take no retailer_id: the caller's one retailer.
// The MVP links each staff account to a single retailer.
export function requireStaffRetailer(caller) {
  requireSignedIn(caller);
  const [retailer_id] = caller.retailer_ids;
  if (retailer_id === undefined) {
    throw new ApiError("unauthorized", "This account is not staff of any retailer.");
  }
  return retailer_id;
}

// A task's contributor (by assigned email) or a reviewer (staff of the task's retailer).
// `task` needs retailer_id and contributor_email. Missing task: not_found.
export function requireTaskAccess(caller, task, as) {
  requireSignedIn(caller);
  if (!task) {
    throw new ApiError("not_found", "That task does not exist.");
  }
  const allowed =
    as === "contributor"
      ? normalizeEmail(task.contributor_email) !== "" && normalizeEmail(task.contributor_email) === caller.email
      : as === "reviewer"
        ? caller.retailer_ids.includes(task.retailer_id)
        : false;
  if (!allowed) {
    throw new ApiError("unauthorized", "You don't have access to this task.");
  }
  return task;
}

export function requireAdmin(caller) {
  requireSignedIn(caller);
  if (!caller.is_admin) {
    throw new ApiError("unauthorized", "Only an app admin can do this.");
  }
  return caller;
}

// Rows matching { id, ...more } for an id the caller sent. Base44 ids are 24 hex
// characters and the entity API throws on anything else, so a malformed id finds
// nothing (not_found) instead of failing the request.
export async function findById(entity, id, more = {}) {
  if (typeof id !== "string" || !/^[0-9a-f]{24}$/i.test(id)) return [];
  return await entity.filter({ id, ...more });
}
