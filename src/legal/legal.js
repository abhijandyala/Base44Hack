// The four legal documents users accept (Phase 10 card 5). All DRAFTS for the lawyer: not
// in force. The versions must match base44/shared/v1/legal.ts, which the server compares on
// accept_terms, create_topup and create_video_upload. When the signed texts arrive, replace
// the .md files and change the version here and there together.
//
// The texts are read with ?raw like license.js, through import.meta.glob so a document that
// isn't written yet leaves the build working (its page then says the draft isn't ready).
// The video license (Schedule A of the brand agreement) comes from license.js as before.
import { LICENSE_TEXT, LICENSE_VERSION } from './license'

export const LEGAL_VERSIONS = {
  terms: 'terms-v1-draft-2026-12',
  privacy: 'privacy-v1-draft-2026-12',
  creator: 'creator-v1-draft-2026-12',
  brand: 'brand-v1-draft-2026-12',
}

// Lazy: the texts load only on the /legal pages, never with the rest of the app.
const files = import.meta.glob('./*.md', { query: '?raw', import: 'default' })
const loaderOf = (prefix) => {
  const key = Object.keys(files).find((path) => path.startsWith(`./${prefix}`))
  return key ? files[key] : null
}
const FILE_PREFIX = { terms: 'terms', privacy: 'privacy', creator: 'creator', brand: 'brand' }

export const LEGAL_DOCS = {
  terms: { doc: 'terms', title: 'Terms of service', version: LEGAL_VERSIONS.terms },
  privacy: { doc: 'privacy', title: 'Privacy policy', version: LEGAL_VERSIONS.privacy },
  creator: { doc: 'creator', title: 'Creator agreement', version: LEGAL_VERSIONS.creator },
  brand: { doc: 'brand', title: 'Brand agreement', version: LEGAL_VERSIONS.brand },
}

// The draft's text, or null when that draft isn't written yet.
export async function loadLegalText(doc) {
  const load = Object.hasOwn(FILE_PREFIX, doc) ? loaderOf(FILE_PREFIX[doc]) : null
  return load ? await load() : null
}

// The brand agreement's Schedule A is the video license, shown under it on /legal/brand.
export const BRAND_SCHEDULE = { title: 'Schedule A: Video license', text: LICENSE_TEXT, version: LICENSE_VERSION }

export const DRAFT_BANNER = 'DRAFT FOR LAWYER REVIEW — NOT LEGAL ADVICE — NOT IN FORCE'

// accept_terms input for a set of documents: { terms_version, ..., brand_id? }.
export function acceptInput(documents, brand_id) {
  const out = {}
  for (const d of documents) out[`${d}_version`] = LEGAL_VERSIONS[d]
  if (documents.includes('brand') && brand_id) out.brand_id = brand_id
  return out
}

// Which of `documents` this session still has to accept (get_me's legal block). A demo
// session never has to: it can't top up or upload anyway.
export function missingDocs(user, documents, { brand_id } = {}) {
  if (!user || user.method === 'demo') return []
  const legal = user.legal
  if (!legal) return []
  return documents.filter((d) => {
    if (legal.versions?.[d] !== LEGAL_VERSIONS[d]) return true
    if (d === 'brand') return !(legal.brand_accepted ?? []).includes(brand_id)
    return !legal.accepted?.[d]
  })
}

// Which of `documents` the server has at a different version than this build of the site
// (the site and the functions deploy apart, or a tab is left open across a deploy). The
// server only accepts its own version, so an accept button would fail every time: ask for a
// reload instead (missingDocs still lists them, so the action stays blocked).
export function staleDocs(user, documents) {
  if (!user || user.method === 'demo') return []
  const versions = user.legal?.versions
  if (!versions) return []
  return documents.filter((d) => versions[d] !== undefined && versions[d] !== LEGAL_VERSIONS[d])
}

export const isTermsOutdated = (err) => err?.code === 'invalid_input' && err?.reason === 'terms_outdated'
