// Base44 side of the signed calls to and from the Railway service (money and timers).
// The signing itself is in ./railway-signing.ts, an exact copy of
// services/railway/src/signing.js. See services/railway/README.md.
//
// Secrets, set in the Base44 dashboard (never in code):
//   RAILWAY_URL                        e.g. https://creatory-railway-production.up.railway.app
//   SIGNING_SECRET_BASE44_TO_RAILWAY   signs calls this app makes to Railway
//   SIGNING_SECRET_RAILWAY_TO_BASE44   checks calls Railway makes to this app

import { secrets } from "base44:runtime";

import { signRequest, verifySignature } from "./railway-signing.ts";

function env(name) {
  let value = null;
  try {
    value = secrets.get(name);
  } catch {
    value = null;
  }
  if (typeof value !== "string" || value.trim() === "") throw new Error(`${name} is not set`);
  return value.trim();
}

export class RailwayCallError extends Error {
  constructor(path, status, body) {
    super(`Railway ${path} answered ${status}`);
    this.path = path;
    this.status = status;
    this.body = body;
    // Railway errors use the same { code, message, reason } shape as Base44.
    try {
      const parsed = JSON.parse(body);
      this.code = typeof parsed?.code === "string" ? parsed.code : null;
      this.reason = typeof parsed?.reason === "string" ? parsed.reason : null;
      // Railway's own words, for the few refusals whose message carries a number a person needs.
      this.railwayMessage = typeof parsed?.message === "string" ? parsed.message.slice(0, 300) : null;
    } catch {
      this.code = null;
      this.reason = null;
      this.railwayMessage = null;
    }
  }
}

// Widget play counting (Phase 7 card 5). The widget sends events straight to Railway's
// open POST /public/events, each with this answer's stats token: "<brand_id>.<sig>",
// sig = HMAC-SHA256(SIGNING_SECRET_BASE44_TO_RAILWAY, "stats:v1:<answer_id>:<brand_id>")
// as base64url, first 22 characters (services/railway/src/stats.ts checks it). Null
// when Railway isn't connected, so the widget simply doesn't count.
export async function statsTokenFor(answerId, brandId, secret = null) {
  let key;
  try {
    key = secret ?? env("SIGNING_SECRET_BASE44_TO_RAILWAY");
  } catch {
    return null;
  }
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`stats:v1:${answerId}:${brandId}`)));
  const b64 = btoa(String.fromCharCode(...mac)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${brandId}.${b64.slice(0, 22)}`;
}

export function eventsUrl() {
  try {
    return `${env("RAILWAY_URL").replace(/\/+$/, "")}/public/events`;
  } catch {
    return null;
  }
}

// Sends a signed JSON call to the Railway service, e.g. callRailway("/v1/ping", { hello: 1 }).
// POST by default; PUT and DELETE for timers (DELETE sends no body).
export async function callRailway(path, payload, { timeoutMs = 15_000, method = "POST" } = {}) {
  if (!path.startsWith("/v1/")) throw new Error(`Railway paths start with /v1/: ${path}`);
  if (!["POST", "PUT", "DELETE"].includes(method)) throw new Error(`Unsupported method: ${method}`);
  const body = method === "DELETE" ? "" : JSON.stringify(payload ?? {});
  const headers = await signRequest({
    secret: env("SIGNING_SECRET_BASE44_TO_RAILWAY"),
    method,
    target: path,
    body,
  });
  const response = await fetch(`${env("RAILWAY_URL").replace(/\/+$/, "")}${path}`, {
    method,
    headers: { ...(body ? { "content-type": "application/json" } : {}), ...headers },
    ...(body ? { body } : {}),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await response.text();
  if (!response.ok) throw new RailwayCallError(path, response.status, text.slice(0, 500));
  return text ? JSON.parse(text) : null;
}

// Checks that a request to the Base44 function `functionName` was signed by Railway, and
// returns { ok: true, body, nonce } with the parsed JSON body, or { ok: false, reason }.
// Read nothing from `req` before calling this: it consumes the body. Base44 functions can't
// keep a nonce list safely, so replays inside the 5-minute window aren't blocked here:
// anything Railway asks Base44 to do must be safe to repeat.
export async function verifyFromRailway(req, functionName) {
  const raw = await req.text();
  const result = await verifySignature({
    secret: env("SIGNING_SECRET_RAILWAY_TO_BASE44"),
    method: req.method,
    target: `fn:${functionName}`,
    body: raw,
    header: (name) => req.headers.get(name),
  });
  if (!result.ok) return { ok: false, reason: result.reason };
  try {
    return { ok: true, body: raw ? JSON.parse(raw) : null, nonce: result.nonce };
  } catch {
    return { ok: false, reason: "invalid_json" };
  }
}
