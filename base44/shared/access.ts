// Who may call what, for the v1 contract (docs/build/api-contract.md §0, "Who can call").
//
//   user     any signed-in user                      requireSignedIn(caller)
//   brand    an active BrandMember of the brand      requireBrandMember(caller, brand_id, minRole)
//   creator  the caller's own active CreatorProfile  requireCreator(caller)
//   owner-of the creator or user who owns a record   requireOwnerOf(record, ownerId, field)
//   admin    Base44 role "admin" (founders)          requireAdmin(caller)
//
// Every table is server-only, so these read Brand, BrandMember and CreatorProfile
// with asServiceRole, after the caller's identity is known. The old Product Proof
// helpers in auth.ts stay for the Oasis functions until they're replaced.
//
// Errors: signed out → unauthorized; signed in but not allowed → forbidden;
// a record the caller can't see → not_found (never say whether it exists).
//
// Usage:
//   const caller = await getUser(req);
//   const { brand, member } = await requireBrandMember(caller, input.brand_id, "admin");
//   const patch = allowFields(input, ["name", "website_url"]);

import { createClientFromRequest } from "npm:@base44/sdk";
import { ApiError } from "./response.ts";

export const BRAND_ROLES = ["member", "admin", "owner"]; // lowest to highest

const normalizeEmail = (email) => (typeof email === "string" ? email.trim().toLowerCase() : "");

async function currentUser(base44) {
  try {
    return await base44.auth.me();
  } catch (error) {
    const status = error?.status ?? error?.response?.status;
    if (status === 401 || status === 403) return null;
    throw error;
  }
}

// The caller's IP, from the proxy headers Base44 forwards. Used only for rate limits.
// Checked on staging (2026-12-16): Cloudflare sets cf-connecting-ip (and true-client-ip) to the
// caller and refuses a request that sends its own cf-connecting-ip (403). The first
// x-forwarded-for entry is whatever the caller sent, and x-real-ip is an internal hop, so
// neither is trusted while Cloudflare's header is there. x-forwarded-for stays as the last
// resort for local runs and tests.
export function clientIp(req) {
  const h = (name) => req?.headers?.get?.(name)?.trim() || null;
  return h("cf-connecting-ip") ?? h("true-client-ip") ?? h("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
}

// Who is calling. Never throws for a signed-out caller.
// Returns { base44, user, user_id, email, is_signed_in, is_admin, ip }.
export async function getUser(req) {
  const base44 = createClientFromRequest(req);
  return callerFrom(base44, await currentUser(base44), clientIp(req));
}

// Builds a caller from a Base44 client and user record (tests use this directly).
export function callerFrom(base44, user, ip = "unknown") {
  const user_id = typeof user?.id === "string" && user.id !== "" ? user.id : null;
  return {
    base44,
    user: user_id ? user : null,
    user_id,
    email: user_id ? normalizeEmail(user.email) : null,
    is_signed_in: user_id !== null,
    is_admin: user_id !== null && user.role === "admin",
    ip,
  };
}

export function requireSignedIn(caller) {
  if (!caller?.is_signed_in) throw new ApiError("unauthorized", "Sign in to continue.");
  return caller;
}

export function requireAdmin(caller) {
  requireSignedIn(caller);
  if (!caller.is_admin) throw new ApiError("forbidden", "Only a Creatory admin can do this.");
  return caller;
}

const isId = (value) => typeof value === "string" && value.trim() !== "" && value.length <= 64;

// An active member of this brand with at least `minRole`. Returns { brand, member }.
// A brand that doesn't exist is not_found; not being a member is forbidden.
export async function requireBrandMember(caller, brand_id, minRole = "member") {
  requireSignedIn(caller);
  if (!BRAND_ROLES.includes(minRole)) throw new Error(`Unknown brand role: ${minRole}`);
  if (!isId(brand_id)) {
    throw new ApiError("invalid_input", "Some fields are not valid.", {
      field_errors: [{ field: "brand_id", message: "brand_id is required" }],
    });
  }
  const db = caller.base44.asServiceRole.entities;
  const brand = await getById(db.Brand, brand_id);
  if (!brand) throw new ApiError("not_found", "That brand doesn't exist.");

  const rows = await db.BrandMember.filter({ brand_id, user_id: caller.user_id, status: "active" });
  const member = rows[0];
  if (!member) throw new ApiError("forbidden", "You're not on this brand's team.");
  if (brand.status === "suspended") {
    throw new ApiError("forbidden", "This brand is suspended.", { reason: "suspended" });
  }
  if (BRAND_ROLES.indexOf(member.role) < BRAND_ROLES.indexOf(minRole)) {
    throw new ApiError("forbidden", `Only a brand ${minRole} can do this.`, { reason: `needs_${minRole}` });
  }
  return { brand, member };
}

// The caller's own CreatorProfile. Returns the profile.
// No profile → forbidden; suspended → forbidden; still onboarding → invalid_state
// "profile_incomplete", unless { allowOnboarding: true } (the onboarding screens).
export async function requireCreator(caller, options = {}) {
  requireSignedIn(caller);
  const rows = await caller.base44.asServiceRole.entities.CreatorProfile.filter({ user_id: caller.user_id });
  const profile = rows[0];
  if (!profile) {
    throw new ApiError("forbidden", "Set up your creator profile first.", { reason: "no_creator_profile" });
  }
  if (profile.status === "suspended") {
    throw new ApiError("forbidden", "Your creator account is suspended.", { reason: "suspended" });
  }
  if (profile.status !== "active" && !options.allowOnboarding) {
    throw new ApiError("invalid_state", "Finish your creator profile first.", { reason: "profile_incomplete" });
  }
  return profile;
}

// The record exists and record[field] is ownerId (a creator profile id or user id).
// Anything else is not_found, so callers can't probe other people's records.
export function requireOwnerOf(record, ownerId, field = "creator_id") {
  if (!record || !isId(ownerId) || record[field] !== ownerId) {
    throw new ApiError("not_found", "We couldn't find that.");
  }
  return record;
}

// Only the listed fields, and only those the caller actually sent. Everything else
// (verified flags, ratings, money, ids, status) is dropped, so a function can pass
// the result straight to create/update.
const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export function allowFields(input, fields) {
  const out = {};
  if (input === null || typeof input !== "object" || Array.isArray(input)) return out;
  for (const field of fields) {
    if (UNSAFE_KEYS.has(field)) continue;
    if (Object.hasOwn(input, field) && input[field] !== undefined) out[field] = input[field];
  }
  return out;
}

// Base44 record ids are 24 hex characters; anything else can't exist (and the
// entity API throws on it), so it's not found.
export const isRecordId = (value) => typeof value === "string" && /^[0-9a-f]{24}$/i.test(value);

export async function getById(entity, id) {
  if (!isRecordId(id)) return null;
  try {
    const rows = await entity.filter({ id });
    return rows[0] ?? null;
  } catch (error) {
    const status = error?.status ?? error?.response?.status;
    if (status === 404 || status === 400) return null;
    throw error;
  }
}
