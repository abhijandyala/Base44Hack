// Optional emails (Phase 10 card 6 change 8): the Settings toggle and the signed-out
// /unsubscribe page. Only the digests (new shopper questions for brands, new jobs for
// creators) can be turned off; approvals, payouts, invites and alerts always email.
// The backend twin is app/base44/shared/v1/email-prefs.ts.

export const DEFAULT_EMAIL_PREFS = { marketing: false, digests: true }

// get_me's email_prefs with the defaults filled in (digests on unless turned off).
export function emailPrefsFrom(prefs) {
  const p = prefs && typeof prefs === 'object' ? prefs : {}
  return { marketing: p.marketing === true, digests: p.digests !== false }
}

// The one line the toggle shows, per side.
export function digestLabel(side) {
  return side === 'brand' ? 'Email me when shoppers ask new questions' : 'Email me about new jobs for things I own'
}

// The token from /unsubscribe?token=…, or '' when it's missing or can't be one.
export function unsubscribeTokenFrom(value) {
  return typeof value === 'string' && value.length <= 120 && /^[A-Za-z0-9._-]+$/.test(value) ? value : ''
}

// What the /unsubscribe page says when the link is refused.
export function unsubscribeErrorText(err) {
  if (err?.reason === 'link_expired') return 'This link has expired. Sign in to turn these emails off in Settings.'
  if (err?.reason === 'link_invalid' || err?.code === 'unauthorized') return "This link doesn't work. Sign in to turn these emails off in Settings."
  if (err?.code === 'rate_limited') return 'Too many tries. Wait a moment and try again.'
  return err?.message || 'Something went wrong. Try again.'
}
