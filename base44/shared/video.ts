// The video provider adapter (key-slots.md). Two modes:
//
//  - mux: when MUX_TOKEN_ID, MUX_TOKEN_SECRET and MUX_WEBHOOK_SECRET are set. The
//    phone uploads straight to Mux (direct upload), Mux makes captions, and
//    mux_webhook marks the video ready. Playback is HLS from stream.mux.com,
//    signed when MUX_SIGNING_KEY_* are set and the video is private.
//  - dev: while those slots are blank. The phone uploads to Base44 storage
//    (UploadFile, 100 MB cap), the browser confirms with complete_video_upload, and
//    the video is ready straight away. Playback is the plain file.
//
// Filling the slots switches modes with no deploy. Nothing here ever returns a key.

import { integrations } from "./integrations.ts";

export const DEV_MAX_BYTES = 100 * 1024 * 1024;
export const UPLOAD_MINUTES = 60;
export const MUX_API = "https://api.mux.com/video/v1";

// Length rules per purpose, in seconds. The browser checks first; the server
// allows half a second either way, because phones round.
export const DURATION = { intro: { min: 10, max: 20 }, submission: { min: 10, max: 60 } };
export function durationOk(purpose, seconds) {
  const rule = DURATION[purpose];
  return !!rule && typeof seconds === "number" && Number.isFinite(seconds) && seconds >= rule.min - 0.5 && seconds <= rule.max + 0.5;
}

// What a webhook carries to find its record: "intro:<creator profile id>" or,
// from Phase 5, "submission:<submission id>" and "preview:<submission id>" (the
// watermarked copy brands watch before they pick).
export const passthroughFor = (purpose, id) => `${purpose}:${id}`;
export function readPassthrough(value) {
  const m = typeof value === "string" ? /^(intro|submission|preview|answer):([A-Za-z0-9_-]{1,64})$/.exec(value) : null;
  return m ? { purpose: m[1], id: m[2] } : null;
}

const enc = new TextEncoder();
const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

function sameText(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Mux-Signature: "t=<unix seconds>,v1=<hex HMAC-SHA256 of `${t}.${raw body}`>".
// Refused when stale (5 minutes either way) or when no v1 matches.
export async function verifyMuxSignature(rawBody, header, secret, nowMs = Date.now()) {
  if (!secret || typeof header !== "string") return { ok: false, reason: "missing_signature" };
  const parts = header.split(",").map((p) => p.trim().split("="));
  const t = parts.find(([k]) => k === "t")?.[1];
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!t || !/^\d{1,12}$/.test(t) || sigs.length === 0) return { ok: false, reason: "malformed_signature" };
  if (Math.abs(nowMs / 1000 - Number(t)) > 300) return { ok: false, reason: "stale_signature" };
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = toHex(await crypto.subtle.sign("HMAC", key, enc.encode(`${t}.${rawBody}`)));
  return sigs.some((s) => sameText(s, expected)) ? { ok: true } : { ok: false, reason: "bad_signature" };
}

// A Mux signed-playback token (RS256 JWT). The signing key Mux gives is a
// base64-encoded PEM of an RSA private key (PKCS#1 or PKCS#8).
// The key is imported once per function start (importing RSA is the slow part) and
// kept in memory only, never logged.
const signingKeys = new Map();
export const signingKeyImports = { count: 0 };
function signingKey(keyId, privateKeyB64) {
  const cacheKey = `${keyId}:${privateKeyB64.length}:${privateKeyB64.slice(-16)}`;
  if (!signingKeys.has(cacheKey)) {
    const imported = (async () => {
      signingKeyImports.count++;
      const pem = atob(privateKeyB64.trim());
      const body = pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
      let der = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
      if (pem.includes("BEGIN RSA PRIVATE KEY")) der = pkcs1ToPkcs8(der);
      return crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
    })();
    imported.catch(() => signingKeys.delete(cacheKey)); // a bad key isn't cached
    signingKeys.set(cacheKey, imported);
  }
  return signingKeys.get(cacheKey);
}

export async function muxToken({ keyId, privateKeyB64, playbackId, audience = "v", seconds = 3600, nowMs = Date.now() }) {
  const key = await signingKey(keyId, privateKeyB64);
  const header = b64url(enc.encode(JSON.stringify({ alg: "RS256", typ: "JWT", kid: keyId })));
  const claims = b64url(enc.encode(JSON.stringify({ sub: playbackId, aud: audience, exp: Math.floor(nowMs / 1000) + seconds, kid: keyId })));
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc.encode(`${header}.${claims}`));
  return `${header}.${claims}.${b64url(sig)}`;
}

// Wraps a PKCS#1 RSAPrivateKey in a PKCS#8 PrivateKeyInfo (WebCrypto only imports PKCS#8).
function pkcs1ToPkcs8(pkcs1) {
  const len = (n) => (n < 128 ? [n] : n < 256 ? [0x81, n] : n < 65536 ? [0x82, n >> 8, n & 255] : [0x83, n >> 16, (n >> 8) & 255, n & 255]);
  const algo = [0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00];
  const octet = [0x04, ...len(pkcs1.length)];
  const inner = [0x02, 0x01, 0x00, ...algo, ...octet];
  return Uint8Array.from([0x30, ...len(inner.length + pkcs1.length), ...inner, ...pkcs1]);
}

// The adapter. `get` reads a secret (tests pass their own); `fetchImpl` too.
export function videoProvider({ get, fetchImpl = fetch } = {}) {
  const v = get ? integrations(get).video() : integrations().video();

  if (v.mode !== "mux") {
    return {
      mode: "dev",
      signing: "unsigned",
      // The browser uploads with UploadFile, then calls complete_video_upload.
      async createUpload({ purpose }) {
        return {
          mode: "dev",
          upload_id: `dev_${crypto.randomUUID().replace(/-/g, "")}`,
          upload_url: null,
          max_bytes: DEV_MAX_BYTES,
          expires_at: new Date(Date.now() + UPLOAD_MINUTES * 60_000).toISOString(),
          purpose,
        };
      },
      async playback(video) {
        return video?.file_url ? { kind: "file", url: video.file_url, poster: null } : null;
      },
      // No watermarked copy in dev mode: brands see the original file under a
      // "Preview" label, which is not real protection.
      createPreview: async () => null,
      // Dev mode has no public copy or MP4 rendition: answers play the original file.
      createPublicCopy: async () => null,
      enableDownload: async () => null,
      downloadUrl: async () => null,
      verifyWebhook: async () => ({ ok: false, reason: "not_configured" }),
    };
  }

  const auth = `Basic ${btoa(`${v.tokenId}:${v.tokenSecret}`)}`;
  return {
    mode: "mux",
    signing: v.signing,
    // Direct upload: Mux gives a one-time URL the phone PUTs the file to. Intro
    // videos are public (they're on the public profile); submissions are signed.
    async createUpload({ purpose, passthrough, corsOrigin, isPrivate = purpose !== "intro" }) {
      const policy = isPrivate && v.signing === "signed" ? "signed" : "public";
      const res = await fetchImpl(`${MUX_API}/uploads`, {
        method: "POST",
        headers: { authorization: auth, "content-type": "application/json" },
        body: JSON.stringify({
          cors_origin: corsOrigin || "*",
          timeout: UPLOAD_MINUTES * 60,
          new_asset_settings: {
            playback_policies: [policy],
            passthrough,
            video_quality: "basic",
            max_resolution_tier: "1080p",
            inputs: [{ generated_subtitles: [{ language_code: "en", name: "English (auto)" }] }],
          },
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw new Error(`Mux upload failed (${res.status})`);
      const { data } = await res.json();
      return {
        mode: "mux",
        upload_id: data.id,
        upload_url: data.url,
        max_bytes: null,
        expires_at: new Date(Date.now() + UPLOAD_MINUTES * 60_000).toISOString(),
        purpose,
      };
    },
    // HLS for Mux, with a token when the playback id is signed.
    async playback(video) {
      const id = video?.mux_playback_id;
      if (!id) return null;
      if (video.playback_policy === "signed" && v.signing === "signed") {
        const opts = { keyId: v.signingKeyId, privateKeyB64: v.signingKeyPrivate, playbackId: id };
        const [vt, tt] = await Promise.all([muxToken({ ...opts, audience: "v" }), muxToken({ ...opts, audience: "t" })]);
        return { kind: "hls", url: `https://stream.mux.com/${id}.m3u8?token=${vt}`, poster: `https://image.mux.com/${id}/thumbnail.jpg?token=${tt}` };
      }
      return { kind: "hls", url: `https://stream.mux.com/${id}.m3u8`, poster: `https://image.mux.com/${id}/thumbnail.jpg?time=1` };
    },
    // The watermarked copy brands watch before they pick: a second asset made from the
    // first with the watermark image laid over it. Its ready event carries
    // "preview:<submission id>". The clean original stays private until approval.
    async createPreview({ assetId, submissionId, watermarkUrl }) {
      const res = await fetchImpl(`${MUX_API}/assets`, {
        method: "POST",
        headers: { authorization: auth, "content-type": "application/json" },
        body: JSON.stringify({
          inputs: [
            { url: `mux://assets/${assetId}` },
            { url: watermarkUrl, overlay_settings: { vertical_align: "middle", horizontal_align: "center", width: "80%", opacity: "55%" } },
          ],
          playback_policies: [v.signing === "signed" ? "signed" : "public"],
          passthrough: passthroughFor("preview", submissionId),
          video_quality: "basic",
          max_resolution_tier: "720p",
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw new Error(`Mux preview failed (${res.status})`);
      const { data } = await res.json();
      return { asset_id: data.id };
    },
    // The public answer (Phase 7): a copy of the approved original with the
    // "Paid by [Brand]" label burned in along the bottom and English captions made by
    // Mux. Public playback; its events carry "answer:<answer id>".
    async createPublicCopy({ assetId, answerId, overlayUrl }) {
      const res = await fetchImpl(`${MUX_API}/assets`, {
        method: "POST",
        headers: { authorization: auth, "content-type": "application/json" },
        body: JSON.stringify({
          inputs: [
            { url: `mux://assets/${assetId}`, generated_subtitles: [{ language_code: "en", name: "English (auto)" }] },
            { url: overlayUrl, overlay_settings: { vertical_align: "bottom", vertical_margin: "6%", horizontal_align: "left", horizontal_margin: "5%", width: "62%", opacity: "100%" } },
          ],
          playback_policies: ["public"],
          // The widget plays this MP4 (no player script on brand sites).
          static_renditions: [{ resolution: "highest" }],
          passthrough: passthroughFor("answer", answerId),
          video_quality: "basic",
          max_resolution_tier: "1080p",
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw new Error(`Mux public copy failed (${res.status})`);
      const { data } = await res.json();
      return { asset_id: data.id };
    },
    // The brand's clean download: an MP4 rendition of the approved original. Asking
    // twice is fine (Mux answers that it already exists).
    async enableDownload({ assetId }) {
      const res = await fetchImpl(`${MUX_API}/assets/${assetId}/static-renditions`, {
        method: "POST",
        headers: { authorization: auth, "content-type": "application/json" },
        body: JSON.stringify({ resolution: "highest" }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok && res.status !== 409) throw new Error(`Mux rendition failed (${res.status})`);
      return { ok: true };
    },
    // A link to the clean MP4, signed for `seconds` when the original is signed.
    async downloadUrl({ playbackId, policy, seconds = 300 }) {
      if (!playbackId) return null;
      const base = `https://stream.mux.com/${playbackId}/highest.mp4`;
      if (policy !== "signed" || v.signing !== "signed") return base;
      const token = await muxToken({ keyId: v.signingKeyId, privateKeyB64: v.signingKeyPrivate, playbackId, audience: "v", seconds });
      return `${base}?token=${token}`;
    },
    verifyWebhook: (rawBody, header) => verifyMuxSignature(rawBody, header, v.webhookSecret),
  };
}

// Dev mode: the file must be this app's upload, a video, and at most 100 MB.
// Base44's file host answers HEAD; when it doesn't, size and type are left to the
// browser's own check rather than refusing a good upload.
export async function checkDevFile(url, appId, { isAppFile, fetchImpl = fetch }) {
  if (!isAppFile(url, appId)) return { ok: false, reason: "not_app_file" };
  try {
    const res = await fetchImpl(url, { method: "HEAD", signal: AbortSignal.timeout(8_000) });
    if (!res.ok) return { ok: true, checked: false };
    const size = Number(res.headers.get("content-length"));
    const type = (res.headers.get("content-type") ?? "").toLowerCase();
    if (Number.isFinite(size) && size > DEV_MAX_BYTES) return { ok: false, reason: "too_big" };
    if (type && !type.startsWith("video/") && type !== "application/octet-stream" && !type.startsWith("binary/")) return { ok: false, reason: "not_video" };
    return { ok: true, checked: true };
  } catch {
    return { ok: true, checked: false };
  }
}
