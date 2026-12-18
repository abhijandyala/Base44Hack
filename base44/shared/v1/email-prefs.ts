// Optional emails (Phase 10 card 6 change 8).
//
// Two events are digests, not transactional: discovery_ready (new shopper questions, to a
// brand's team) and posting_match (a new job for something a creator listed). Both follow
// User.email_prefs.digests, which defaults to on. Everything else (approvals, payouts, money
// and ops alerts, invites, security) is transactional and always emails. `marketing` is not
// used for either digest: it defaults to off and would silently stop every posting_match email.
//
// Turning digests off: the Settings toggle (update_me), or the unsubscribe link in those two
// emails, which works signed out. The link carries an opaque, single-purpose token:
//   u2.<key>.<sig>
//   key = User.unsubscribe_key: 24 random bytes (base64url, 32 chars), made the first time a
//         digest goes to that user. Never the user id: the token says nothing about who it is.
//   sig = HMAC-SHA256(subkey, "unsubscribe:v2:digests:<key>"), base64url, first 32 chars
//   subkey = HMAC-SHA256(SIGNING_SECRET_RAILWAY_TO_BASE44, "creatory-unsubscribe-key:v2")
// The key is the proof (192 random bits, looked up on the User table). The signature only
// decides how the call is rate limited: a signed link skips the per-IP limit (Gmail, Yahoo and
// Outlook send one-click POSTs from shared servers) and is limited per link instead; anything
// unsigned or with a bad signature is limited per IP before the key is looked up.
// It can only turn digests off for that one user, so it never expires. Turning digests back on
// in Settings gives the user a new key, so older emails' links stop working (link_invalid).
// Rotating SIGNING_SECRET_RAILWAY_TO_BASE44 doesn't break links already sent: their signatures
// stop matching, so they move to the per-IP lane, and the key still finds the user.
// The secret is an existing slot (no new key); while it's blank no link is added and the
// Settings toggle is the only way.

import { secrets } from "base44:runtime";

export const DEFAULT_EMAIL_PREFS = { marketing: false, digests: true };

// Event → the email_prefs switch that can turn its email off. Any event not listed here is
// transactional: it always emails.
export const OPTIONAL_EMAIL_EVENTS = {
  discovery_ready: "digests",
  posting_match: "digests",
};

export const UNSUBSCRIBE_FUNCTION = "email_unsubscribe";
const SECRET_SLOT = "SIGNING_SECRET_RAILWAY_TO_BASE44";
const SUBKEY_LABEL = "creatory-unsubscribe-key:v2";
const PURPOSE = "digests";
const KEY_RE = /^[A-Za-z0-9_-]{32}$/;
const TOKEN_RE = /^u2\.([A-Za-z0-9_-]{32})\.([A-Za-z0-9_-]{32})$/;

// A user's prefs with defaults filled in: digests on unless turned off, marketing off unless on.
export function emailPrefsOf(user) {
  const prefs = user?.email_prefs && typeof user.email_prefs === "object" ? user.email_prefs : {};
  return { marketing: prefs.marketing === true, digests: prefs.digests !== false };
}

// True when this event's email is optional and the user turned it off.
export function emailOptedOut(user, event) {
  const key = OPTIONAL_EMAIL_EVENTS[event];
  return !!key && emailPrefsOf(user)[key] === false;
}

// The signing secret, or null while the slot is blank.
export function unsubscribeSecret() {
  try {
    const value = secrets.get(SECRET_SLOT);
    return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
  } catch {
    return null;
  }
}

const enc = new TextEncoder();
async function hmac(keyBytes, message) {
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(message)));
}
const base64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function signatureFor(secret, key) {
  const subkey = await hmac(enc.encode(secret), SUBKEY_LABEL);
  return base64url(await hmac(subkey, `unsubscribe:v2:${PURPOSE}:${key}`)).slice(0, 32);
}

function sameText(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// A fresh unsubscribe key: 24 random bytes, base64url (32 chars).
export function newUnsubscribeKey() {
  return base64url(crypto.getRandomValues(new Uint8Array(24)));
}

/**
 * The user's unsubscribe key, made and saved the first time it's needed. Null without a user.
 * Two digests for one user at the same moment could both make a key; the stored one is
 * read back after the write, so at worst one of those two emails carries a dead link.
 * @param {any} db  service-role entities
 */
export async function ensureUnsubscribeKey(db, user) {
  if (!user?.id) return null;
  if (typeof user.unsubscribe_key === "string" && KEY_RE.test(user.unsubscribe_key)) return user.unsubscribe_key;
  const key = newUnsubscribeKey();
  await db.User.update(user.id, { unsubscribe_key: key });
  const [stored] = await db.User.filter({ id: user.id });
  return typeof stored?.unsubscribe_key === "string" && KEY_RE.test(stored.unsubscribe_key) ? stored.unsubscribe_key : key;
}

/**
 * A digests unsubscribe token for this unsubscribe key, or null (blank secret, or not a key).
 * @param {string} key  User.unsubscribe_key
 * @param {{ secret?: string | null }} options  secret undefined reads the slot
 */
export async function makeUnsubscribeToken(key, { secret = undefined } = {}) {
  const signingSecret = secret === undefined ? unsubscribeSecret() : secret;
  if (!signingSecret || typeof key !== "string" || !KEY_RE.test(key)) return null;
  return `u2.${key}.${await signatureFor(signingSecret, key)}`;
}

/**
 * Reads a token without touching the database.
 *   { ok: false, reason: "invalid" }          not a token at all
 *   { ok: true, key, signed: true | false }   the key, and whether the signature matches
 * An unsigned token still names a key (an older secret, or a made-up one): the caller decides
 * how to limit it before looking the key up.
 */
export async function readUnsubscribeToken(token, { secret = undefined } = {}) {
  const signingSecret = secret === undefined ? unsubscribeSecret() : secret;
  const match = typeof token === "string" && token.length <= 120 ? TOKEN_RE.exec(token) : null;
  if (!match) return { ok: false, reason: "invalid" };
  const [, key, sig] = match;
  const signed = !!signingSecret && sameText(sig, await signatureFor(signingSecret, key));
  return { ok: true, key, signed };
}

// A short, one-way label for a key, for the per-link rate limit counter (the key itself
// never leaves Base44).
export async function linkLabel(key) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(`creatory-unsubscribe-link:${key}`)));
  return [...digest].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

// The page link for the email body, and the one-click URL for the List-Unsubscribe header
// (RFC 8058; only when the app id is known).
export function unsubscribeLinks(token, appUrl, appId) {
  const page = new URL(`/unsubscribe?token=${encodeURIComponent(token)}`, appUrl).toString();
  const oneClick = appId ? new URL(`/api/apps/${appId}/functions/${UNSUBSCRIBE_FUNCTION}?token=${encodeURIComponent(token)}`, appUrl).toString() : null;
  return { page, oneClick };
}

/**
 * Turns digests off for the user whose unsubscribe key this is (signed out). Idempotent.
 * Null when no user, or more than one, has the key (a user can write their own row, so a
 * copied key is refused rather than guessed between).
 * @param {any} db  service-role entities
 * @returns {Promise<{ email_prefs: { marketing: boolean, digests: boolean }, changed: boolean } | null>}
 */
export async function unsubscribeDigests(db, key) {
  if (typeof key !== "string" || !KEY_RE.test(key)) return null;
  const users = await db.User.filter({ unsubscribe_key: key }, undefined, 2);
  if (users.length !== 1) return null;
  const [user] = users;
  const before = emailPrefsOf(user);
  if (!before.digests) return { email_prefs: before, changed: false };
  const after = { ...before, digests: false };
  await db.User.update(user.id, { email_prefs: after });
  await db.AuditLog.create({ actor_user_id: user.id, action: "email_prefs.unsubscribe", target_kind: "user", target_id: user.id, before: { digests: true }, after: { digests: false }, note: "unsubscribe link" });
  return { email_prefs: after, changed: true };
}

// Rate limits. Signed links: 10 an hour per link, wherever the call comes from (mail
// providers' one-click POSTs share a few IPs). Everything else (no token, a made-up or
// unsigned one, the admin test action): 30 an hour per IP, counted before any lookup.
export const UNSUBSCRIBE_LIMIT = { name: "email_unsubscribe", limit: 30, windowSeconds: 3600, by: "ip" };
export const UNSUBSCRIBE_LINK_LIMIT = { name: "email_unsubscribe_link", limit: 10, windowSeconds: 3600 };

// A refusal the function turns into an ApiError (this file doesn't import response.ts).
const refusal = (code, message, reason = undefined) => Object.assign(new Error(message), { isRefusal: true, code, reason });
const linkInvalid = () => refusal("unauthorized", "This link isn't valid. Sign in and turn these emails off in Settings.", "link_invalid");

/**
 * The email_unsubscribe function's work, rate limits included.
 *   { token }                 anyone (signed out is fine): a valid token turns that user's digests off
 *   { action: "test_token" }  a signed-in admin, never on live: a token for their own account
 *                             (the security pass and the staging one-click check use it)
 * Out: { email_prefs: { digests: false } } or { token }. Nothing else about the user.
 * Refusals are Errors with isRefusal, code and reason, for the function to turn into ApiErrors.
 * `limit(rule)` applies one rate limit rule (the function passes rateLimit for its caller);
 * it throws when over.
 * @param {{ db: any, caller: any, isLive: boolean, limit: (rule: any) => Promise<unknown>, secret?: string | null }} ctx
 */
export async function runUnsubscribe(input, { db, caller, isLive, limit, secret = undefined }) {
  if (input?.action !== undefined) {
    await limit(UNSUBSCRIBE_LIMIT);
    if (input.action !== "test_token") throw refusal("invalid_input", "Unknown action.");
    if (!caller?.is_signed_in) throw refusal("unauthorized", "Sign in to continue.");
    if (!caller.is_admin || isLive) throw refusal("forbidden", "Only a Creatory admin can do this, and not on live.");
    const [me] = await db.User.filter({ id: caller.user_id });
    const key = (secret === undefined ? unsubscribeSecret() : secret) ? await ensureUnsubscribeKey(db, me) : null;
    const token = key ? await makeUnsubscribeToken(key, { secret }) : null;
    if (!token) throw refusal("invalid_state", "Unsubscribe links are off while the signing secret is blank.", "secret_blank");
    return { token };
  }
  const read = await readUnsubscribeToken(input?.token, { secret });
  if (read.ok && read.signed) await limit({ ...UNSUBSCRIBE_LINK_LIMIT, by: `key:${await linkLabel(read.key)}` });
  else await limit(UNSUBSCRIBE_LIMIT);
  if (!read.ok) throw linkInvalid();
  const done = await unsubscribeDigests(db, read.key);
  if (!done) throw linkInvalid();
  return { email_prefs: { digests: false } };
}
