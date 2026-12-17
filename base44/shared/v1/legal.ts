// The legal documents a user accepts (Phase 10 card 5, change 4). All four are DRAFTS for
// the lawyer: the texts live in app/src/legal/*.md and their versions in app/src/legal/legal.js,
// which must match LEGAL_VERSIONS here, since the server compares them. When the signed texts
// arrive, change the version in both files; everyone is then asked again.
//
//   terms    everyone                         the one-time prompt, top-ups, spending and video uploads
//   privacy  everyone                         the one-time prompt
//   creator  a creator                        create_video_upload with purpose "submission", retry_submission
//   brand    a brand admin or owner, per brand  create_topup, publish_posting (reserves wallet money)
//                                             and approving (approve_submissions, review_submission_v1
//                                             approve): whoever spends the brand's money accepted it
//
// One LegalAcceptance row per (user, document, version[, brand]): who, when, which version,
// as which role and for which brand or creator profile. Each new row also writes an AuditLog
// row. A missing or old version is refused with invalid_input:terms_outdated.
// Rows are never edited or deleted, with one exception: the STAGING security pass marks its own
// owner's rows retired (retired_at, retired_by) so it can test the gates again. The version and
// every other field stay as accepted; a retired row just stops counting.
import { allowFields, requireBrandMember, requireCreator, requireSignedIn } from "../access.ts";
import { ApiError } from "../response.ts";

export const LEGAL_VERSIONS = {
  terms: "terms-v1-draft-2026-12",
  privacy: "privacy-v1-draft-2026-12",
  creator: "creator-v1-draft-2026-12",
  brand: "brand-v1-draft-2026-12",
};
export const LEGAL_DOCUMENTS = ["terms", "privacy", "creator", "brand"];
const LABEL = { terms: "terms of service", privacy: "privacy policy", creator: "creator agreement", brand: "brand agreement" };
const ROLE = { terms: "user", privacy: "user", creator: "creator", brand: "brand" };
export const ACCEPT_LIMIT = { name: "accept_terms", limit: 30, windowSeconds: 3600 };

// What each gated action needs.
export const NEEDS = {
  topup: ["terms", "brand"],
  spend: ["terms", "brand"],
  submission: ["terms", "creator"],
  everyone: ["terms", "privacy"],
};

export function termsOutdated(documents, message) {
  return new ApiError("invalid_input", message ?? `Accept the current ${documents.map((d) => LABEL[d]).join(" and ")} first.`, {
    reason: "terms_outdated",
    field_errors: documents.map((d) => ({ field: d, message: `Accept the current ${LABEL[d]}.` })),
  });
}

// Is this row an acceptance of the CURRENT version of `document` (for this brand)?
export const isCurrent = (row, document, brand_id = null) =>
  !!row && row.document === document && row.version === LEGAL_VERSIONS[document] && (document !== "brand" || row.brand_id === brand_id);

// A row the staging security pass retired no longer counts (see the top of this file).
export const isRetired = (row) => !!row?.retired_at;

// The caller's acceptances of the current versions only, retired rows left out.
async function currentRows(db, user_id, documents) {
  const out = [];
  for (const document of documents) {
    const rows = await db.LegalAcceptance.filter({ user_id, document, version: LEGAL_VERSIONS[document] }, "-created_date", 50);
    out.push(...rows.filter((r) => !isRetired(r)));
  }
  return out;
}

// The gate: throws terms_outdated unless the caller accepted the current version of every
// document listed (the brand agreement for this brand).
export async function requireAccepted(db, caller, documents, { brand_id = null } = {}) {
  requireSignedIn(caller);
  const rows = await currentRows(db, caller.user_id, documents);
  const missing = documents.filter((d) => !rows.some((r) => isCurrent(r, d, brand_id)));
  if (missing.length) throw termsOutdated(missing);
  return true;
}

// get_me's `legal`: the current versions and which of them the caller has accepted.
// brands: the caller's brands (get_me's list), so brand_accepted only names brands they're on.
export async function legalStatus(db, caller, brands = []) {
  const rows = await currentRows(db, caller.user_id, LEGAL_DOCUMENTS);
  const has = (d) => rows.some((r) => isCurrent(r, d));
  const accepted = { terms: has("terms"), privacy: has("privacy"), creator: has("creator") };
  const brand_accepted = brands.map((b) => b.brand_id).filter((id) => rows.some((r) => isCurrent(r, "brand", id)));
  return { versions: { ...LEGAL_VERSIONS }, accepted, brand_accepted, needs_prompt: !accepted.terms || !accepted.privacy };
}

const FIELD = { terms: "terms_version", privacy: "privacy_version", creator: "creator_version", brand: "brand_version" };

// accept_terms. In: { terms_version?, privacy_version?, creator_version?, brand_version?, brand_id? }:
// each version sent must be the current one (else terms_outdated, nothing saved). The brand
// agreement needs brand_id and an active admin or owner of that brand; the creator agreement
// needs the caller's own creator profile (onboarding is fine). Accepting twice is a no-op.
// Out: legalStatus for the caller.
export async function acceptTerms(caller, input, { now = new Date(), brands = null } = {}) {
  requireSignedIn(caller);
  const data = allowFields(input, [...Object.values(FIELD), "brand_id"]);
  const documents = LEGAL_DOCUMENTS.filter((d) => data[FIELD[d]] !== undefined);
  if (documents.length === 0) {
    throw new ApiError("invalid_input", "Choose what to accept.", { field_errors: [{ field: "terms_version", message: "Send the version of at least one document." }] });
  }
  const old = documents.filter((d) => data[FIELD[d]] !== LEGAL_VERSIONS[d]);
  if (old.length) throw termsOutdated(old, "That version is out of date. Reload the page and accept the current one.");

  let brand = null;
  let profile = null;
  if (documents.includes("brand")) ({ brand } = await requireBrandMember(caller, data.brand_id, "admin"));
  if (documents.includes("creator")) profile = await requireCreator(caller, { allowOnboarding: true });

  const db = caller.base44.asServiceRole.entities;
  for (const document of documents) {
    const key = { user_id: caller.user_id, document, version: LEGAL_VERSIONS[document] };
    if (document === "brand") key.brand_id = brand.id;
    const existing = (await db.LegalAcceptance.filter(key, "-created_date", 50)).find((r) => !isRetired(r));
    if (existing) continue;
    const row = await db.LegalAcceptance.create({
      ...key,
      brand_id: document === "brand" ? brand.id : null,
      creator_id: document === "creator" ? profile.id : null,
      role: ROLE[document],
      email: caller.email ?? null,
      accepted_at: now.toISOString(),
    });
    await db.AuditLog.create({
      actor_user_id: caller.user_id,
      action: "legal.accept",
      target_kind: document === "brand" ? "brand" : document === "creator" ? "creator" : "user",
      target_id: document === "brand" ? brand.id : document === "creator" ? profile.id : caller.user_id,
      after: { acceptance_id: row.id, document, version: LEGAL_VERSIONS[document], role: ROLE[document], accepted_at: row.accepted_at },
    });
  }
  return legalStatus(db, caller, brands ?? (brand ? [{ brand_id: brand.id }] : []));
}
