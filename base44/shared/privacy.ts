// Privacy helpers for imported shopper data. Used by import_questions and by
// anything that sends question text outside Base44 (Oasis).

// Hex SHA-256 of the shopper identifier, salted with the retailer id so the same
// person gets unrelated hashes at different retailers. Case and spaces ignored.
export async function hashShopperRef(retailer_id, ref) {
  if (typeof ref !== "string" || ref.trim() === "") return null;
  const bytes = new TextEncoder().encode(`${retailer_id}:${ref.trim().toLowerCase()}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// 7+ digits, allowing spaces, dots, dashes and brackets between them, optional leading +.
const PHONE = /(?:\+?\d[\d\s().-]{5,}\d)/g;
// "order 12345", "order #A1B2C3", "order no. 98765"
const ORDER = /\border\s*(?:#|no\.?|number)?\s*[A-Za-z0-9-]*\d[A-Za-z0-9-]{3,}/gi;

// Removes contact and order identifiers from free text. Returns { text, removed }.
export function scrubText(raw) {
  let removed = 0;
  const count = (label) => () => {
    removed += 1;
    return label;
  };
  const text = String(raw)
    .replace(EMAIL, count("[email removed]"))
    .replace(ORDER, count("[order number removed]"))
    .replace(PHONE, (match) => (match.replace(/\D/g, "").length >= 7 ? count("[phone removed]")() : match))
    .replace(/\s+/g, " ")
    .trim();
  return { text, removed };
}
