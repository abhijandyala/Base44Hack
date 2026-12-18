// Rate limits for Base44 functions. Base44 keeps no memory between runs, so the
// counters live in Railway Postgres behind the signed /v1/rate-limit call.
//
// Usage, at the top of a handler, after getUser(req):
//   await rateLimit(caller, { name: "send_message", limit: 30, windowSeconds: 60 });            // per user
//   await rateLimit(caller, { name: "ask_owners", limit: 5, windowSeconds: 3600, by: "ip" });   // per IP
// Over the limit it throws rate_limited (429, with a Retry-After header).
//
// If Railway isn't connected (blank key slots) or doesn't answer, the call is let
// through and a warning is logged: a limiter outage must not take the app down.
// IPs are hashed before they leave Base44.

import { integrations } from "./integrations.ts";
import { callRailway } from "./railway.ts";
import { ApiError } from "./response.ts";

const NAME = /^[a-z0-9_]{2,60}$/;

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// A salted SHA-256 of an IP (hex), never the IP itself. Rate limits key on its first 32
// characters. (Signed-out reports use their own keyed hash: reporterKey in v1/reports.ts.)
export async function ipHash(ip) {
  return sha256Hex(`creatory-ip:${ip ?? "unknown"}`);
}

// The counter key for a caller: per user when signed in (unless by: "ip"), else per IP.
export async function rateLimitKey(caller, name, by = "user") {
  if (!NAME.test(name)) throw new Error(`Bad rate limit name: ${name}`);
  if (by === "user" && caller?.user_id) return `${name}:u:${caller.user_id}`;
  // { by: "brand:<id>" } counts every teammate of one brand together.
  if (typeof by === "string" && /^brand:[0-9a-f]{24}$/i.test(by)) return `${name}:b:${by.slice(6)}`;
  // { by: "key:<32 hex>" } counts one bearer link (a one-way label of it, e.g. an unsubscribe
  // link) wherever its calls come from.
  if (typeof by === "string" && /^key:[0-9a-f]{32}$/.test(by)) return `${name}:k:${by.slice(4)}`;
  // { by: "all" } is one counter for every caller (a ceiling on a whole feature).
  if (by === "all") return `${name}:all`;
  return `${name}:ip:${(await ipHash(caller?.ip)).slice(0, 32)}`;
}

// `deps` lets tests replace the Railway call and the connection check.
export async function rateLimit(caller, { name, limit, windowSeconds, by = "user" }, deps = {}) {
  const connected = deps.connected ?? (() => integrations().railway().mode === "connected");
  const call = deps.call ?? callRailway;
  const key = await rateLimitKey(caller, name, by);

  if (!connected()) {
    console.warn("rate limit skipped: Railway not connected", name);
    return { allowed: true, skipped: true };
  }
  let answer;
  try {
    answer = await call("/v1/rate-limit", { key, limit, windowSeconds });
  } catch (error) {
    console.warn("rate limit skipped: Railway call failed", name, error?.message);
    return { allowed: true, skipped: true };
  }
  const result = answer?.data;
  if (result && result.allowed === false) {
    const retry_after_seconds = Number.isInteger(result.retryAfterSeconds) ? result.retryAfterSeconds : windowSeconds;
    throw new ApiError("rate_limited", "Too many tries. Wait a moment and try again.", { retry_after_seconds });
  }
  return { allowed: true, skipped: false, remaining: result?.remaining ?? null };
}
