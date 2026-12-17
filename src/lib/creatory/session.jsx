// Who is using Creatory right now, and as which side (brand or creator).
//
// Real accounts: Base44 sign-in (Google or email), then get_me says which brands and
// creator profile this login has. One login can be a brand, a creator or both; the
// side switcher changes `role` and remembers it with update_me. The backend still
// enforces real access on every call.
//
// Demo accounts (staging and the dev server only, see ./live.js) map onto seeded records
// and live in localStorage, as before. The live build has none: a demo session stored by an
// older build is dropped, and signInDemo does nothing.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/lib/AuthContext'
import { api } from './api'
import { DEMO_ACCOUNTS } from './demo-accounts'
import { DEMO_ALLOWED } from './live'

const KEY = 'creatory.session.v1'
const PENDING_ROLE_KEY = 'creatory.pending_role'

export { DEMO_ACCOUNTS }

const SessionContext = createContext(null)

// The demo session stored in this browser, if this build may keep it. On the live build any
// stored session (a demo one saved by an older build) is removed and null comes back.
export function restoreDemoSession(storage = globalThis.localStorage, demoAllowed = DEMO_ALLOWED) {
  let stored = null
  try {
    stored = JSON.parse(storage.getItem(KEY))
  } catch {
    stored = null
  }
  const keep = demoAllowed && stored?.method === 'demo'
  try {
    if (!keep && storage.getItem(KEY) !== null) storage.removeItem(KEY)
  } catch {
    // storage unavailable
  }
  return keep ? stored : null
}

// Saves (or clears) the demo session. On the live build it only ever clears: nothing can put
// a demo session back (signInDemo, switchSide, updateUser all go through here).
export function storeDemoSession(next, storage = globalThis.localStorage, demoAllowed = DEMO_ALLOWED) {
  const value = demoAllowed && next ? next : null
  if (value) storage.setItem(KEY, JSON.stringify(value))
  else storage.removeItem(KEY)
  return value
}

// Turns get_me into the session shape the screens use.
export function sessionFromMe(me, preferredRole) {
  const brand = me.brands[0] ?? null
  const creator = me.creator
  const has_brand = !!brand
  const has_creator = !!creator
  const role = preferredRole ?? me.user.active_mode ?? (has_brand && !has_creator ? 'brand' : 'creator')
  return {
    id: me.user.id,
    name: creator?.first_name || me.user.full_name || me.user.email,
    email: me.user.email,
    role,
    brand_id: brand?.brand_id ?? null,
    brand_name: brand?.name ?? null,
    brand_status: brand?.status ?? null,
    brands: me.brands,
    creator_id: creator?.id ?? null,
    creator_status: creator?.status ?? null,
    creator_missing: creator?.missing ?? [],
    creator_intro: creator?.intro ?? null,
    photo_url: creator?.photo_url ?? null,
    has_brand,
    has_creator,
    onboarded: role === 'brand' ? has_brand && brand.status !== 'onboarding' : creator?.status === 'active',
    unread: me.unread,
    is_admin: me.user.role === 'admin',
    // Phase 10 card 6: optional emails (digests default on); the Settings toggle edits it.
    email_prefs: me.user.email_prefs ?? null,
    // Phase 10 card 5: current legal versions and what this login has accepted (null before
    // the backend returned it).
    legal: me.legal ?? null,
    method: 'base44',
  }
}

export function SessionProvider({ children }) {
  const auth = useAuth()
  const [demoUser, setDemoUser] = useState(null)
  const [realUser, setRealUser] = useState(null)
  const [storageReady, setStorageReady] = useState(false)
  const [meLoaded, setMeLoaded] = useState(false)

  useEffect(() => {
    setDemoUser(restoreDemoSession(localStorage))
    setStorageReady(true)
  }, [])

  const persistDemo = useCallback((next) => {
    const saved = storeDemoSession(next, localStorage)
    setDemoUser(saved)
    return saved
  }, [])

  // Loads (or reloads) the real account from get_me.
  const refresh = useCallback(async (preferredRole) => {
    if (!auth.user) {
      setRealUser(null)
      setMeLoaded(true)
      return null
    }
    try {
      const me = await api.getMe()
      let pending = null
      try {
        pending = localStorage.getItem(PENDING_ROLE_KEY)
        localStorage.removeItem(PENDING_ROLE_KEY)
      } catch {
        pending = null
      }
      const role = preferredRole ?? (pending === 'brand' || pending === 'creator' ? pending : undefined)
      const next = sessionFromMe(me, role)
      setRealUser(next)
      if (role && role !== me.user.active_mode) api.updateMe({ active_mode: role }).catch(() => {})
      return next
    } catch {
      setRealUser(null)
      return null
    } finally {
      setMeLoaded(true)
    }
  }, [auth.user])

  useEffect(() => {
    if (auth.isLoadingAuth) return
    setMeLoaded(false)
    refresh()
  }, [auth.isLoadingAuth, refresh])

  const user = demoUser ?? realUser
  const ready = storageReady && !auth.isLoadingAuth && (demoUser !== null || meLoaded)

  const value = useMemo(
    () => ({
      user,
      ready,
      isSignedIn: !!user,
      role: user?.role ?? null,
      refresh,
      signInDemo: (role) => (DEMO_ALLOWED ? persistDemo({ ...DEMO_ACCOUNTS[role] }) : null),
      // Base44 sign-in (Google or email). The side is remembered and applied on return.
      signInWithBase44: (role) => {
        if (role) localStorage.setItem(PENDING_ROLE_KEY, role)
        auth.navigateToLogin()
      },
      // Switches between brand and creator on one login. Returns the new session.
      switchSide: async (side) => {
        if (!user || user.method === 'demo') return persistDemo(user ? { ...DEMO_ACCOUNTS[side] } : null)
        const next = { ...user, role: side, onboarded: side === 'brand' ? user.has_brand && user.brand_status !== 'onboarding' : user.creator_status === 'active' }
        setRealUser(next)
        api.updateMe({ active_mode: side }).catch(() => {})
        return next
      },
      updateUser: (patch) => (user?.method === 'demo' ? persistDemo({ ...user, ...patch }) : setRealUser((u) => (u ? { ...u, ...patch } : u))),
      signOut: () => {
        persistDemo(null)
        setRealUser(null)
        if (auth.user) auth.logout()
      },
    }),
    [user, ready, persistDemo, refresh, auth],
  )

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession() {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSession must be used within <SessionProvider>')
  return ctx
}

// Where a signed-in user belongs. Real accounts without the current side set up go
// to /join; demo accounts keep the old onboarding flows.
export function homeFor(user) {
  if (!user) return '/'
  if (user.method !== 'demo' && !user.onboarded) return `/join?side=${user.role}`
  if (user.role === 'brand') return user.onboarded ? '/brand' : '/join?side=brand'
  return user.onboarded ? '/creator' : '/join?side=creator'
}
