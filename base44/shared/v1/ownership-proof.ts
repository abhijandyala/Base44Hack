// Ownership proof (Phase 4 card 3): a 6-character code written on paper next to the
// item, photographed within 30 minutes. Railway checks the photo (Gemini, or a founder
// when the key is blank) and answers through rw_ownership_result. Never auto-rejected:
// only a founder can reject, with a reason.
import { LIVE_APP_ID } from "./demo-world.ts";

// No 0/O, 1/I/L: easy to write and read back.
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;
export const CODE_MINUTES = 30;
export const REJECT_REASONS = {
  no_code: "We couldn't see the code on paper in the photo.",
  wrong_code: "The code in the photo doesn't match.",
  wrong_item: "The photo doesn't show this item.",
  not_real: "The photo looks like a screen or a printout, not the item itself.",
  unclear: "The photo is too dark or blurry to check.",
};

export function newCode(random = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  const bytes = random(6);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

export const appIdFrom = (req) => {
  const id = req?.headers?.get?.("Base44-App-Id");
  return typeof id === "string" && /^[0-9a-f]{24}$/i.test(id) ? id : LIVE_APP_ID;
};

// A file uploaded to this app with Base44's UploadFile.
export function isAppFile(url, appId) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.host === "base44.app" && u.pathname.startsWith(`/api/apps/${appId}/files/`) && !u.username && !u.password;
  } catch {
    return false;
  }
}

export const codeLive = (proof, now = Date.now()) => !!proof?.code && CODE_RE.test(proof.code) && Date.parse(proof.code_expires_at ?? "") > now;

