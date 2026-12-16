// The one place Base44 functions read outside keys (docs/build/key-slots.md).
//
// Each service has a real mode, used when its slots are filled, and a fallback mode,
// used while they're blank, so every feature runs end to end before any account
// exists. Keys are read on every call, so filling a slot in the Base44 dashboard
// switches modes with no deploy. status() reports each slot as configured or
// blank and never includes a value.
//
// Usage: import { integrations } from "../../shared/integrations.ts";
//        const email = integrations().email();   // { mode: "resend", ... } or { mode: "log", ... }

import { secrets } from "base44:runtime";

export const DEFAULT_EMAIL_FROM = "Creatory <onboarding@resend.dev>";

// Every Base44 slot in key-slots.md. `required` lists the slots that must all be
// filled for the service's real mode.
export const BASE44_SLOTS = [
  { name: "RESEND_API_KEY", service: "email", phase: 2 },
  { name: "EMAIL_FROM", service: "email", phase: 2 },
  { name: "MUX_TOKEN_ID", service: "video", phase: 4 },
  { name: "MUX_TOKEN_SECRET", service: "video", phase: 4 },
  { name: "MUX_WEBHOOK_SECRET", service: "video", phase: 4 },
  { name: "MUX_SIGNING_KEY_ID", service: "video_signing", phase: 5 },
  { name: "MUX_SIGNING_KEY_PRIVATE", service: "video_signing", phase: 5 },
  { name: "RAILWAY_URL", service: "railway", phase: 2 },
  { name: "SIGNING_SECRET_BASE44_TO_RAILWAY", service: "railway", phase: 2 },
  { name: "SIGNING_SECRET_RAILWAY_TO_BASE44", service: "railway", phase: 2 },
  { name: "OASIS_API_KEY", service: "oasis", phase: 0 },
];

const MUX_CORE = ["MUX_TOKEN_ID", "MUX_TOKEN_SECRET", "MUX_WEBHOOK_SECRET"];
const MUX_SIGNING = ["MUX_SIGNING_KEY_ID", "MUX_SIGNING_KEY_PRIVATE"];
const RAILWAY = ["RAILWAY_URL", "SIGNING_SECRET_BASE44_TO_RAILWAY", "SIGNING_SECRET_RAILWAY_TO_BASE44"];

const runtimeGet = (name) => secrets.get(name);

// Reads one slot: trimmed text, or null when blank or unreadable.
function readSlot(get, name) {
  try {
    const value = get(name);
    return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
  } catch {
    return null;
  }
}

// `get` reads a secret by name; tests pass their own.
export function integrations(get = runtimeGet) {
  const value = (name) => readSlot(get, name);
  const has = (name) => value(name) !== null;
  const blank = (names) => names.filter((name) => !has(name));

  // Email: Resend when RESEND_API_KEY is set; otherwise log the email and mark it
  // suppressed. EMAIL_FROM falls back to Resend's test sender.
  const email = () => {
    const from = value("EMAIL_FROM") ?? DEFAULT_EMAIL_FROM;
    const apiKey = value("RESEND_API_KEY");
    return apiKey ? { mode: "resend", apiKey, from } : { mode: "log", from };
  };

  // Video: Mux needs the token pair and the webhook secret (the webhook is how
  // uploads become ready). Anything less stays in dev mode: Base44 storage, plain
  // playback. Signed playback also needs the signing key pair, and only applies with Mux.
  const video = () => {
    const missing = blank(MUX_CORE);
    if (missing.length > 0) return { mode: "dev", signing: "unsigned", missing };
    const signingMissing = blank(MUX_SIGNING);
    return {
      mode: "mux",
      tokenId: value("MUX_TOKEN_ID"),
      tokenSecret: value("MUX_TOKEN_SECRET"),
      webhookSecret: value("MUX_WEBHOOK_SECRET"),
      signing: signingMissing.length === 0 ? "signed" : "unsigned",
      signingKeyId: value("MUX_SIGNING_KEY_ID"),
      signingKeyPrivate: value("MUX_SIGNING_KEY_PRIVATE"),
      missing: signingMissing,
    };
  };

  // Railway: connected when all three slots are set. Otherwise features that need
  // Railway report "not connected" instead of failing on a missing secret.
  const railway = () => {
    const missing = blank(RAILWAY);
    return missing.length === 0 ? { mode: "connected", url: value("RAILWAY_URL") } : { mode: "blank", missing };
  };

  const oasis = () => (has("OASIS_API_KEY") ? { mode: "configured" } : { mode: "blank" });

  // Slot names, configured or blank, and each service's mode. Never a value.
  const status = () => {
    const v = video();
    const warnings = [];
    const partial = (names, what) => {
      const set = names.filter(has);
      if (set.length > 0 && set.length < names.length) {
        warnings.push(`${what}: ${names.filter((n) => !has(n)).join(", ")} blank, so the fallback is still on`);
      }
    };
    partial(MUX_CORE, "Mux video");
    if (v.mode === "mux") partial(MUX_SIGNING, "Mux signed playback");
    else if (MUX_SIGNING.some(has)) warnings.push("Mux signing key is set but Mux itself isn't, so it's unused");
    partial(RAILWAY, "Railway connection");
    if (has("EMAIL_FROM") && !has("RESEND_API_KEY")) warnings.push("EMAIL_FROM is set but RESEND_API_KEY is blank, so email is only logged");
    return {
      slots: BASE44_SLOTS.map((slot) => ({ ...slot, configured: has(slot.name) })),
      services: {
        email: email().mode,
        video: v.mode,
        video_signing: v.signing,
        railway: railway().mode,
        oasis: oasis().mode,
      },
      warnings,
    };
  };

  return { email, video, railway, oasis, status };
}
