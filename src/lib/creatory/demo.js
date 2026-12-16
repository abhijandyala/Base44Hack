// Demo data switch, for local development only.
// The live marketplace is seeded with sample brands, creators and campaigns (the same records as
// ./fixtures.js). On localhost a switch in the top nav can hide them, to preview what a brand-new
// visitor sees before any real listings exist. On every other host the switch is absent and demo data
// always shows, so the published site is unchanged.

import { useEffect, useState } from 'react'
import * as fixtures from './fixtures'
import { DEMO_ACCOUNTS } from './demo-accounts'

const STORAGE_KEY = 'creatory_demo_data'
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

// Where the Demo data switch exists: localhost, and the staging build (hosted or
// local), so a phone on the staging site can see a brand-new account's view too.
// Never on the live build.
export function isLocalDev() {
  if (typeof window === 'undefined') return false
  return LOCAL_HOSTS.has(window.location.hostname) || import.meta.env.MODE === 'staging'
}

export function demoEnabled() {
  if (!isLocalDev()) return true
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'off'
  } catch {
    return true
  }
}

// Reloads so every screen refetches with the new setting.
export function setDemoEnabled(on) {
  if (!isLocalDev()) return
  window.localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off')
  window.location.reload()
}

// For components: read only after mount, so the server and first client render match.
export function useDemoMode() {
  const [state, setState] = useState({ local: false, on: true })
  useEffect(() => setState({ local: isLocalDev(), on: demoEnabled() }), [])
  return state
}

// ---------- which records are demo ----------
const COLLECTIONS = ['brands', 'creators', 'campaigns', 'applications', 'submissions', 'conversations', 'messages', 'videos']
const demoIds = new Set(COLLECTIONS.flatMap((c) => (fixtures[c] ?? []).map((r) => r.id)))
for (const account of Object.values(DEMO_ACCOUNTS)) {
  if (account.brand_id) demoIds.add(account.brand_id)
  if (account.creator_id) demoIds.add(account.creator_id)
  demoIds.add(account.id)
}
const LINK_FIELDS = ['brand_id', 'creator_id', 'campaign_id', 'conversation_id', 'application_id']

// A record is demo if it says so (is_demo, the v1 tables), is a seeded record, or belongs to one (a campaign the demo brand posted later,
// an application by a demo creator, a message in a demo conversation...).
function isDemoRecord(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false
  if (item.is_demo === true) return true // v1 tables mark demo rows themselves
  if (typeof item.id === 'string' && demoIds.has(item.id)) return true
  return LINK_FIELDS.some((f) => typeof item[f] === 'string' && demoIds.has(item[f]))
}

// Removes demo records from every list in an API response, at any depth.
export function stripDemo(value) {
  if (Array.isArray(value)) return value.filter((item) => !isDemoRecord(item)).map(stripDemo)
  if (value && typeof value === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(value)) out[k] = stripDemo(v)
    return out
  }
  return value
}
