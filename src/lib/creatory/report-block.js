// Report and block (Phase 10 card 2, docs/build/report-block-design.md): the reasons a
// person can pick, the payloads for report_content / block_user / unblock_user, the
// confirm and toast words, and who may see the Report and Block buttons.
// Pure functions only (no React, no imports), so they can be tested with node --test.

// report_content's reason_code values, in the order the dialog lists them.
export const REPORT_REASONS = [
  { value: 'spam', label: 'Spam' },
  { value: 'harassment', label: 'Harassment' },
  { value: 'fake_or_ai', label: 'Fake or AI-made' },
  { value: 'not_owner', label: "They don't own the item" },
  { value: 'inappropriate', label: 'Inappropriate' },
  { value: 'other', label: 'Something else' },
]
const REASON_VALUES = new Set(REPORT_REASONS.map((r) => r.value))

// Reasons that make sense for each kind of thing (the backend accepts any of them).
const REASONS_BY_KIND = {
  message: ['spam', 'harassment', 'inappropriate', 'other'],
  submission: ['fake_or_ai', 'not_owner', 'inappropriate', 'spam', 'other'],
  answer: ['fake_or_ai', 'not_owner', 'inappropriate', 'spam', 'other'],
  profile: ['fake_or_ai', 'harassment', 'inappropriate', 'spam', 'other'],
  posting: ['spam', 'inappropriate', 'other'],
}
export const TARGET_KINDS = Object.keys(REASONS_BY_KIND)

export function reasonsFor(kind) {
  const list = REASONS_BY_KIND[kind] ?? REPORT_REASONS.map((r) => r.value)
  return list.map((v) => REPORT_REASONS.find((r) => r.value === v))
}

// What the dialog's title names.
const TARGET_WORDS = { message: 'this message', submission: 'this video', answer: 'this answer', profile: 'this profile', posting: 'this job' }
export const reportTitle = (kind) => `Report ${TARGET_WORDS[kind] ?? 'this'}`

// report_content's note limit.
export const NOTE_MAX = 1000

// Only answers can be reported signed out; anything else asks the person to sign in.
export const signedOutCanReport = (kind) => kind === 'answer'

/** report_content input: `{ target_kind, target_id, reason_code, note? }`; null when incomplete. */
export function reportPayload({ kind, id, reason, note } = {}) {
  if (!TARGET_KINDS.includes(kind) || typeof id !== 'string' || !id || !REASON_VALUES.has(reason)) return null
  const text = typeof note === 'string' ? note.trim().slice(0, NOTE_MAX) : ''
  return { target_kind: kind, target_id: id, reason_code: reason, ...(text ? { note: text } : {}) }
}

// report_content answers { ok, report_id, updated }.
export const reportDoneText = (out) => (out?.updated ? 'Your report is updated.' : 'Thanks. Creatory will look at it.')

/**
 * block_user / unblock_user input. `target` is `{ conversation_id }` or `{ brand_id, creator_id }`;
 * `as` says which side the caller acts for. Null when the target or side is missing.
 */
export function blockPayload(target, as) {
  if (as !== 'brand' && as !== 'creator') return null
  if (target?.conversation_id) return { conversation_id: target.conversation_id, as }
  if (target?.brand_id && target?.creator_id) return { brand_id: target.brand_id, creator_id: target.creator_id, as }
  return null
}

// The confirm words. The brand line is the design's; a creator blocks a brand's jobs too.
export function blockConfirmText(as) {
  return as === 'creator'
    ? "They can't message you, and you can't send videos to their jobs. Your conversation closes."
    : "They can't message you or send videos to your jobs. Your conversation closes."
}
export const unblockConfirmText = () => 'You can message each other again. Your conversation opens unless they blocked you too.'

// block_user / unblock_user answer { ok, blocked } (whether any block for the pair is left).
export function blockDoneText(action, out, name = 'them') {
  if (action === 'block') return `You blocked ${name}.`
  return out?.blocked ? `You unblocked ${name}. They still have you blocked.` : `You unblocked ${name}.`
}

/** Whether the caller's side has a block on this pair, from list_blocks' rows. */
export function blockedByMe(blocks, pair) {
  if (!Array.isArray(blocks) || !pair?.brand_id || !pair?.creator_id) return false
  return blocks.some((b) => b && b.mine && b.brand_id === pair.brand_id && b.creator_id === pair.creator_id)
}

/** The rows the "Blocked" list shows: the caller's side's own blocks, newest first, one per pair. */
export function myBlocks(blocks) {
  if (!Array.isArray(blocks)) return []
  const seen = new Set()
  return blocks
    .filter((b) => b && b.mine)
    .sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')))
    .filter((b) => {
      const k = `${b.brand_id}:${b.creator_id}`
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
}

// Who a Blocked row names: the other side.
export const otherName = (row, as) => (as === 'brand' ? row?.creator_name : row?.brand_name) || (as === 'brand' ? 'A creator' : 'A brand')

// ---------- errors in plain words ----------
const isBlocked = (err) => err?.code === 'invalid_state' && err?.reason === 'blocked'

export function reportErrorText(err) {
  if (err?.code === 'not_found') return "We couldn't find that. It may have been removed."
  if (err?.code === 'invalid_state' && err?.reason === 'own_content') return "You can't report your own content."
  if (err?.code === 'rate_limited') return "You've sent a lot of reports today. Try again tomorrow."
  if (err?.code === 'unauthenticated' || err?.code === 'unauthorized') return 'Sign in to report this.'
  if (isBlocked(err)) return 'One of you blocked the other.'
  return err?.message || 'Something went wrong. Try again.'
}

export function blockErrorText(err) {
  if (err?.code === 'not_found') return "We couldn't find them."
  if (err?.code === 'rate_limited') return "You've blocked and unblocked a lot today. Try again tomorrow."
  if (err?.code === 'unauthenticated' || err?.code === 'unauthorized') return 'Sign in first.'
  return err?.message || 'Something went wrong. Try again.'
}

// A refusal because of a block, anywhere (send_message, create_video_upload).
export const blockedText = (err) => (isBlocked(err) ? "One of you blocked the other, so you can't do this." : null)

// ---------- who sees the buttons ----------
/** The brand ids the session acts for (real accounts list them in `brands`). */
export function ownBrandIds(user) {
  const ids = new Set()
  if (user?.brand_id) ids.add(user.brand_id)
  for (const b of user?.brands ?? []) if (b?.brand_id) ids.add(b.brand_id)
  return ids
}

/**
 * Whether Report shows. Hidden on the caller's own content: their own message, a profile
 * or answer they made as its creator, or a posting or answer of their own brand.
 * `owner` is `{ mine?, creator_id?, brand_id? }` from what the screen knows.
 */
export function canReport(user, owner = {}) {
  if (owner.mine) return false
  if (!user) return true
  if (owner.creator_id && user.creator_id && owner.creator_id === user.creator_id) return false
  if (owner.brand_id && ownBrandIds(user).has(owner.brand_id)) return false
  return true
}
