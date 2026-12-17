// Tests for the optional-email helpers and their api wrapper (Phase 10 card 6 change 8).
// Run: cd app && node --test src/lib/creatory/email-prefs.test.js
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { DEFAULT_EMAIL_PREFS, digestLabel, emailPrefsFrom, unsubscribeErrorText, unsubscribeTokenFrom } from './email-prefs.js'

test('digests default on, marketing off', () => {
  assert.deepEqual(DEFAULT_EMAIL_PREFS, { marketing: false, digests: true })
  assert.deepEqual(emailPrefsFrom(undefined), { marketing: false, digests: true })
  assert.deepEqual(emailPrefsFrom({ marketing: false }), { marketing: false, digests: true })
  assert.deepEqual(emailPrefsFrom({ digests: false }), { marketing: false, digests: false })
})

test('a label per side', () => {
  assert.match(digestLabel('brand'), /questions/)
  assert.match(digestLabel('creator'), /jobs/)
})

test('token from the link: bounded, url-safe only', () => {
  const token = `u2.${'a'.repeat(32)}.${'B'.repeat(32)}`
  assert.equal(unsubscribeTokenFrom(token), token)
  assert.equal(unsubscribeTokenFrom(undefined), '')
  assert.equal(unsubscribeTokenFrom('x'.repeat(121)), '')
  assert.equal(unsubscribeTokenFrom('<script>'), '')
})

test('refusals read plainly', () => {
  assert.match(unsubscribeErrorText({ code: 'unauthorized', reason: 'link_expired' }), /expired/)
  assert.match(unsubscribeErrorText({ code: 'unauthorized', reason: 'link_invalid' }), /doesn't work/)
  assert.match(unsubscribeErrorText({ code: 'rate_limited' }), /Too many tries/)
  assert.equal(unsubscribeErrorText({ code: 'temporary_failure', message: 'Network problem. Try again.' }), 'Network problem. Try again.')
})

test('api wrapper and session carry the prefs', () => {
  const api = readFileSync(new URL('./api.js', import.meta.url), 'utf8')
  assert.match(api, /emailUnsubscribe: \(p\) => invokeLive\('email_unsubscribe', p\)/)
  const session = readFileSync(new URL('./session.jsx', import.meta.url), 'utf8')
  assert.match(session, /email_prefs: me\.user\.email_prefs/)
})
