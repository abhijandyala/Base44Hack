// Demo data: the Demo data switch and stripDemo.
// Staging and the dev server keep the seeded demo world (sample brands, creators, jobs) and a
// switch in the top nav that can hide it, to preview what a brand-new visitor sees. The live
// build has no demo at all: no switch, demo always off, and stripDemo applied to every
// response that goes through api.js call(). Which build this is comes from ./live.js
// (decided at build time, never from the hostname).

import { useEffect, useState } from 'react'
import * as fixtures from './fixtures'
import { DEMO_ACCOUNTS } from './demo-accounts'
import { DEMO_ALLOWED } from './live'

const STORAGE_KEY = 'creatory_demo_data'

// Where the Demo data switch exists: the dev server and the staging build. Never on live.
export function isLocalDev() {
  return DEMO_ALLOWED
}

// Off live: on unless the switch turned it off. On live: always off.
export function demoEnabled() {
  if (!DEMO_ALLOWED) return false
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'off'
  } catch {
    return true
  }
}

// Reloads so every screen refetches with the new setting.
export function setDemoEnabled(on) {
  if (!DEMO_ALLOWED) return
  window.localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off')
  window.location.reload()
}

// For components. The first render uses the build's default (same on server and client);
// the stored switch is read after mount.
export function useDemoMode() {
  const [state, setState] = useState({ local: DEMO_ALLOWED, on: DEMO_ALLOWED })
  useEffect(() => setState({ local: DEMO_ALLOWED, on: demoEnabled() }), [])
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
