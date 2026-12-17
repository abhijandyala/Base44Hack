// Live build or not: decides whether the demo exists at all (Phase 10 card 6).
//
// Decided when the bundle is built, never from the page's hostname or anything a visitor
// sends. The demo (Demo data switch, 'Try the demo account', seeded demo records, and the
// hackathon pages that still read MarketRecord) exists only in:
//   - the dev server (vite dev / base44 dev) pointed at the staging app (or no app id)
//   - the staging build (vite build --mode staging, .env.staging.local = the staging app)
// Anything pointed at the live app id never gets the demo, dev server included: the Base44
// hosted preview of the live app runs `vite dev`, and a plain `npm run dev` reads .env.local
// (the live app). Both must look like live, since the live backend refuses demo records.
// Every other build is the live build: `vite build` in default mode, .env.local = the
// live app, even if it was built with --mode staging by mistake.
//
// Plain module (no React, no router) so node tests can import it directly.

// Same id as app/base44/shared/v1/demo-world.ts LIVE_APP_ID (the server's live check).
export const LIVE_APP_ID = '6b1c17f2a584f8128e13c656'

// env: a Vite import.meta.env. Anything missing or unknown counts as live.
export function demoAllowedFor(env) {
  if (!env || typeof env !== 'object') return false
  if (env.VITE_BASE44_APP_ID === LIVE_APP_ID) return false
  if (env.DEV === true) return true
  return env.MODE === 'staging'
}

// import.meta.env is undefined under plain node (tests): that counts as live.
export const DEMO_ALLOWED = demoAllowedFor(import.meta.env)
export const IS_LIVE_BUILD = !DEMO_ALLOWED

// Pages that still read the hackathon MarketRecord data (or, for Oasis, the hackathon
// pipeline tables). On live they're out of the nav and their routes redirect; the data
// itself stays where it is.
export const DEMO_ONLY_PAGES = [
  { path: '/brand/discover', liveRedirect: '/brand' },
  { path: '/brand/analytics', liveRedirect: '/brand' },
  { path: '/brand/oasis', liveRedirect: '/brand' },
  { path: '/brand/campaigns/$campaignId', liveRedirect: '/brand/postings' },
  { path: '/campaigns/$campaignId', liveRedirect: '/marketplace' },
]
const DEMO_ONLY_PATHS = new Set(DEMO_ONLY_PAGES.map((p) => p.path))

export const isDemoOnlyPage = (path) => DEMO_ONLY_PATHS.has(path)

// Where a demo-only page goes on this build: null where it may open (staging, dev),
// its live replacement on live.
export function liveRedirectFor(path, demoAllowed = DEMO_ALLOWED) {
  if (demoAllowed) return null
  return DEMO_ONLY_PAGES.find((p) => p.path === path)?.liveRedirect ?? null
}

// A sidebar nav ([{ group, items: [{ to, ... }] }]) without the demo-only pages on live.
// Off live it returns the same array, so staging and dev keep today's nav.
export function navForBuild(nav, demoAllowed = DEMO_ALLOWED) {
  if (demoAllowed) return nav
  return nav
    .map((section) => ({ ...section, items: section.items.filter((item) => !isDemoOnlyPage(item.to)) }))
    .filter((section) => section.items.length > 0)
}
