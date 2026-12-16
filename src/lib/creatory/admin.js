// Founders-only admin page (Phase 10 card 1, docs/build/admin-design.md): the tabs, the
// plain words each screen shows and the confirm text for every destructive action.
// Pure functions only (no React, no imports), so they can be tested with node --test.

export const TABS = [
  { value: 'checks', label: 'Checks', queue: 'checks_needing_review' },
  { value: 'ownership', label: 'Ownership', queue: 'ownership' },
  { value: 'reports', label: 'Reports', queue: 'reports' },
  { value: 'disputes', label: 'Disputes', queue: 'disputes' },
  { value: 'money', label: 'Money', queue: 'payout_holds' },
  { value: 'people', label: 'People', queue: 'people' },
]
const TAB_VALUES = new Set(TABS.map((t) => t.value))
export const DEFAULT_TAB = 'checks'

// The backend's text limits (app/base44/shared/v1/admin.ts): notes on reports, checks,
// user status and brand money up to 500 characters; reasons on switches, payout holds
// and refunds to card up to 300.
export const NOTE_MAX = 500
export const REASON_MAX = 300

// ?tab= from the URL; anything unknown opens Checks.
export const parseTab = (tab) => (typeof tab === 'string' && TAB_VALUES.has(tab) ? tab : DEFAULT_TAB)

export const queueFor = (tab) => TABS.find((t) => t.value === tab)?.queue ?? null

// The number on a tab, from admin_list_queue's counts. People has no count.
export function tabCount(counts, tab) {
  if (!counts || tab === 'people') return null
  const n = counts[queueFor(tab)]
  return Number.isFinite(n) ? n : null
}

// ---------- money ----------
const usdFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
export function usd(cents) {
  if (!Number.isFinite(cents)) return '—'
  const s = usdFormat.format(Math.abs(cents) / 100)
  return cents < 0 ? `−${s}` : s
}

// "12.50" or "$1,200" → 1250 / 120000 cents; null when it isn't a positive amount.
export function dollarsToCents(input) {
  if (typeof input !== 'string' && typeof input !== 'number') return null
  const s = String(input).trim().replace(/^\$/, '').replace(/,/g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null
  const cents = Math.round(Number(s) * 100)
  return cents > 0 ? cents : null
}

// ---------- dates ----------
export function when(iso) {
  if (!iso || !Number.isFinite(Date.parse(iso))) return ''
  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }) + ' UTC'
}

// ---------- Checks tab ----------
export const CHECK_FAIL_REASONS = [
  { value: 'unsafe_content', label: 'Not safe to show', creator: "This video can't be shown on Creatory." },
  { value: 'likely_ai_generated', label: 'AI-generated', creator: 'This video looks AI-generated. Film it yourself with your own item.' },
]

// One flagged check item (admin.ts flagOut: criterion, label, reason_code, answer,
// confidence, evidence) in plain words.
export function flaggedItemText(item) {
  if (!item) return ''
  const pct = Number.isFinite(item.confidence) && item.confidence > 0 ? ` (${Math.round(item.confidence * 100)}%)` : ''
  const quote = item.evidence?.quote ? `: ${item.evidence.quote}` : ''
  if (item.criterion === 'safe_content' || item.reason_code === 'unsafe_content') return `May not be safe to show${pct}${quote}`
  if (item.criterion === 'not_ai_generated' || item.reason_code === 'likely_ai_generated') {
    if (item.answer === 'yes') return `Looks AI-generated${pct}`
    if (item.answer === 'unsure') return `Might be AI-generated${pct}`
    return `AI check unsure${pct}`
  }
  const words = String(item.label ?? 'Needs a look').replace(/_/g, ' ')
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}${pct}${quote}`
}

export function checkFailConfirm(item, reason_code) {
  const reason = CHECK_FAIL_REASONS.find((r) => r.value === reason_code)
  const who = item?.creator?.name || 'The creator'
  return `The video moves to failed check and leaves the brand's list. ${who} is told: "${reason?.creator ?? 'This video failed the check.'}"`
}

// ---------- Reports and Disputes ----------
export const REPORT_REASONS = {
  spam: 'Spam',
  harassment: 'Harassment',
  fake_or_ai: 'Fake or AI-made',
  not_owner: "Doesn't own the item",
  inappropriate: 'Inappropriate',
  other: 'Other',
}
export const reportReasonLabel = (code) => REPORT_REASONS[code] ?? 'Report'

export const TARGET_LABELS = { message: 'Message', submission: 'Video', answer: 'Answer page', profile: 'Profile', posting: 'Posting' }
export const targetLabel = (kind) => TARGET_LABELS[kind] ?? 'Item'

/** Who filed a report: the server's reporter_name ("A shopper" for signed-out reports), else "someone". */
export const reportedBy = (item) => {
  const name = typeof item?.reporter_name === 'string' ? item.reporter_name.trim() : ''
  return `Reported by ${name || 'someone'}`
}

export const RESOLUTIONS = [
  { value: 'dismissed', label: 'Dismiss', destructive: false },
  { value: 'content_removed', label: 'Remove content', destructive: true },
  { value: 'user_suspended', label: 'Suspend user', destructive: true },
]

const REMOVE_TEXT = {
  answer: 'The answer page comes down and can never be published again.',
  message: 'The message shows "Removed by Creatory" to everyone in the chat.',
  posting: 'The posting closes and the money set aside goes back to the brand (or it moves to picking if videos are waiting).',
  submission: 'The video moves to failed check, leaves the brand\'s list and the creator is told why.',
  profile: 'The person is suspended: their creator profiles and brand seats stop working and their payouts are held.',
}

// What admin_resolve_report's removeContent (admin.ts) really does depends on the target's
// status: only ready or changes_requested videos fail check, an approved video only loses
// its answer page, and only open, paused or full postings close.
const REVIEWABLE_VIDEO = new Set(['ready', 'changes_requested'])
const CLOSABLE_POSTING = new Set(['open', 'paused', 'full'])
const GONE_TEXT = 'This was deleted or never existed, so nothing changes. The report is closed.'

function removeText(item) {
  const kind = item?.target_kind
  const t = item?.target
  if (kind !== 'profile' && t?.found === false) return GONE_TEXT
  const status = t?.status
  if (kind === 'submission' && status) {
    if (REVIEWABLE_VIDEO.has(status)) return REMOVE_TEXT.submission
    if (status === 'approved') {
      const refund = canRefundToWallet(item) ? ' To take the money back, use Refund to brand wallet.' : ''
      return `The answer page comes down, if there is one. The video stays approved: the brand keeps it and the creator keeps the money.${refund}`
    }
    return 'Nothing changes on the video. The report is closed.'
  }
  if (kind === 'posting' && status && !CLOSABLE_POSTING.has(status)) return 'The posting isn\'t open, so nothing changes on it. The report is closed.'
  return REMOVE_TEXT[kind] ?? 'The reported content is removed.'
}

const SUSPEND_TAIL = 'their creator profiles and brand seats stop working, brands they alone own are suspended, and their payouts are held.'

export function resolutionConfirm(item, resolution) {
  if (resolution === 'content_removed') return removeText(item)
  if (resolution === 'user_suspended') {
    // admin.ts ownersOf suspends user accounts: a posting's active brand owners, or the
    // person who sent a message. For those targets `who` is the brand, not a person.
    const who = item?.target?.who
    if (who?.kind === 'brand') {
      const brand = who.name || 'the brand'
      if (item?.target_kind === 'posting') return `Every owner of ${brand} is suspended, whole account and all: ${SUSPEND_TAIL} This reaches every other brand and creator profile they have.`
      return `The person who sent this message for ${brand} is suspended, whole account and all: ${SUSPEND_TAIL} This reaches every other brand and creator profile they have.`
    }
    return `${who?.name || 'The owner of this content'} is suspended: ${SUSPEND_TAIL}`
  }
  return 'The report is closed and nothing else changes.'
}

// admin_resolve_report answers { report, effect }. What the founder is told afterwards,
// plainly saying when nothing changed.
export function resolveDone(resolution, out) {
  if (resolution === 'dismissed') return { tone: 'success', message: 'Report dismissed' }
  const effect = typeof out?.effect === 'string' ? out.effect : ''
  if (effect.startsWith('suspended:')) {
    const n = Number(effect.slice('suspended:'.length))
    return { tone: 'success', message: n > 1 ? `Report resolved: ${n} people suspended` : 'Report resolved: the person is suspended' }
  }
  if (effect === 'gone') return { tone: 'warning', message: 'Report resolved, but it was already gone: nothing changed' }
  if (effect === 'submission_unchanged') return { tone: 'warning', message: 'Report resolved, but nothing changed on the video' }
  if (effect === 'posting_unchanged') return { tone: 'warning', message: 'Report resolved, but nothing changed on the posting' }
  if (effect === 'unchanged') return { tone: 'warning', message: 'Report resolved, but nothing changed' }
  if (effect === 'submission_failed') return { tone: 'success', message: 'Report resolved: the video failed check' }
  if (effect === 'answer_removed') return { tone: 'success', message: 'Report resolved: the answer page is down' }
  if (effect === 'message_removed') return { tone: 'success', message: 'Report resolved: the message is removed' }
  if (effect.startsWith('posting_')) {
    const status = effect.slice('posting_'.length).replace(/_/g, ' ')
    return { tone: 'success', message: status === 'closed' ? 'Report resolved: the posting is closed' : `Report resolved: the posting moved to ${status}` }
  }
  return { tone: 'success', message: 'Report resolved' }
}

// The submission a dispute is about, when the target is a video or its answer page
// (targetSummary's submission_id; absent when the target is gone).
export function disputeSubmissionId(item) {
  if (item?.target_kind !== 'submission' && item?.target_kind !== 'answer') return null
  return item.target?.submission_id ?? null
}

// "Refund to brand wallet" shows only when the backend says it can work: an approved
// video, not refunded yet, paid from the brand's wallet (targetSummary's can_refund).
export function canRefundToWallet(item) {
  return !!disputeSubmissionId(item) && item?.target?.can_refund === true
}

export function refundToWalletConfirm() {
  return "The video's price and fee go back to the brand's wallet, the creator's clearing payment is taken back and the answer page comes down. If it was already paid out this is refused: hold the creator's payouts and follow the money runbook."
}

// admin_refund_to_wallet answers { ok, reversed_cents }.
export const refundToWalletDone = (out) => (Number.isFinite(out?.reversed_cents) && out.reversed_cents > 0 ? `${usd(out.reversed_cents)} went back to the brand wallet` : 'Refunded to the brand wallet')

// ---------- Money tab ----------
export const SWITCH_LABELS = { payouts: 'Payouts', topups: 'Top-ups' }

export function switchConfirm(key, paused) {
  if (key === 'payouts') {
    return paused
      ? 'No payouts go out to any creator, including the Friday batch, until you turn them back on.'
      : 'Payouts start again: the next batch sends what creators are owed.'
  }
  return paused ? 'No brand can add money until you turn top-ups back on.' : 'Brands can add money again.'
}

// What a refund to card answers: { refund_id, status, repeated }. repeated means the
// same key reached Railway before: it's the same refund, nothing new was sent.
export function refundToCardDone(out) {
  if (out?.repeated) return 'Same refund as before: nothing new was sent'
  if (out?.status === 'settled') return 'Refunded to card'
  if (out?.status === 'failed') return "The refund didn't go through: the money stays in the wallet"
  return 'Refund started'
}

// A refund whose outcome Payments couldn't confirm may still have gone through.
export const refundUnconfirmed = (err) => err?.code === 'temporary_failure' && err?.reason === 'payments_unconfirmed'

// A finding from the money check (Railway's Finding: check, severity, message).
export const findingText = (f) => f?.message || String(f?.check ?? 'Something doesn\'t match').replace(/_/g, ' ')

export const STUCK_LABELS = { pending: 'Waiting over a day', in_transit: 'In transit over a day' }

export function refundToCardConfirm(brandName, cents) {
  return `${usd(cents)} is taken from ${brandName || 'the brand'}'s wallet and refunded to the card or bank it came from. This can't be undone.`
}

export function giveBackConfirm(r) {
  const draft = r?.posting?.status === 'draft'
  return `${usd(r?.cents)} set aside for "${r?.posting?.title || 'this posting'}" goes back to ${r?.brand_name || 'the brand'}'s wallet.${draft ? ' The draft is cancelled first.' : ''}`
}

export function holdConfirm(name, hold) {
  return hold
    ? `${name || 'This creator'} gets no payouts until a founder releases the hold.`
    : `${name || 'This creator'} is paid again in the next payout batch.`
}

// ---------- People tab ----------
export function userStatusConfirm(person, status) {
  const name = person?.user?.full_name || person?.user?.email || 'This person'
  return status === 'suspended'
    ? `${name} is suspended: their creator profiles and brand seats stop working, brands they alone own are suspended, and their payouts are held.`
    : `${name} can use Creatory again. Their payout holds stay until you release them.`
}

// admin_set_user_status answers { ok, changed, details }. On suspend, details.holds_failed
// lists the creator profile ids whose payout hold Railway didn't take: those can still be
// paid until a founder holds them by hand.
export const holdsFailedOf = (out) => (Array.isArray(out?.details?.holds_failed) ? out.details.holds_failed.filter((id) => typeof id === 'string' && id) : [])

export function holdsFailedText(person, ids) {
  if (!ids?.length) return ''
  const byId = new Map((person?.creator_profiles ?? []).map((c) => [c.id, c.first_name]))
  const names = ids.map((id) => (byId.get(id) ? `Creator ${byId.get(id)}` : `creator profile ${id}`))
  return `Suspended, but payouts couldn't be held for: ${names.join(', ')}. Hold them by hand.`
}

export function userStatusDone(person, status, out) {
  if (status !== 'suspended') return { tone: 'success', message: 'Unsuspended', failed: [] }
  const failed = holdsFailedOf(out)
  return failed.length ? { tone: 'warning', message: holdsFailedText(person, failed), failed } : { tone: 'success', message: 'Suspended', failed }
}

export function brandMoneyConfirm(brand, approved) {
  return approved
    ? `${brand?.name || 'This brand'} can add real money by card or bank.`
    : `${brand?.name || 'This brand'} can no longer add real money. Money already in its wallet stays.`
}

// A note is required on every founder decision that changes something.
export const noteOk = (note) => typeof note === 'string' && note.trim().length > 0

// The player source for a flagged video: the queue's preview, poster and all (null when
// there is no file to play).
export const playbackFor = (item) => item?.preview ?? null

// Brands the money overview already names, so a refund can pick one instead of pasting an id.
export function brandOptions(m) {
  const byId = new Map()
  for (const r of [...(m?.reservations ?? []), ...(m?.refunds ?? [])]) {
    if (r.brand_id && !byId.has(r.brand_id)) byId.set(r.brand_id, r.brand_name ?? r.brand_id)
  }
  return [...byId].map(([id, name]) => ({ id, name }))
}

// ---------- what each action sends (the admin_* function inputs) ----------

export const checkReviewPayload = (item, decision, { reason_code, note } = {}) => ({
  submission_id: item?.submission_id,
  decision,
  ...(decision === 'fail' ? { reason_code } : {}),
  note: (note ?? '').trim() || 'Passed by a founder',
})

export const resolvePayload = (item, resolution, note) => ({ report_id: item?.report_id, resolution, note: (note ?? '').trim() })

export const refundToWalletPayload = (item, note) => ({ submission_id: disputeSubmissionId(item), note: (note ?? '').trim() })

// A refund to card carries one key per confirm dialog (8-100 of A-Z a-z 0-9 : _ -), sent
// on every retry of that dialog, so a retry after a timeout can't send a second refund.
export function newRefundKey() {
  const id = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`
  return `card_${id}`
}

export const refundToCardPayload = ({ brand_id, cents, reason, idempotency_key }) => ({
  action: 'refund_to_card',
  brand_id: String(brand_id ?? '').trim(),
  amount_cents: cents,
  reason: (reason ?? '').trim(),
  idempotency_key,
})

export const switchPayload = (key, paused, reason) => ({ action: 'set_switch', key, paused, reason })
export const giveBackPayload = (r) => ({ action: 'give_back', posting_id: r?.posting_id })
export const holdPayload = (creator_id, hold, reason) => ({ creator_id, hold, reason })
export const userStatusPayload = (user_id, status, note) => ({ user_id, status, note })
export const brandMoneyPayload = (brand_id, approved, note) => ({ brand_id, approved, note })
