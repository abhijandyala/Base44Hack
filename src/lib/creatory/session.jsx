// Who is using Creatory right now, and as which role. Presentation-level session:
// the backend still enforces real access. Persisted in localStorage (read only in effects).
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/lib/AuthContext'

const KEY = 'creatory.session.v1'
const PENDING_ROLE_KEY = 'creatory.pending_role'

// Demo accounts map onto seeded records so every screen has data on first visit.
export const DEMO_ACCOUNTS = {
  brand: { id: 'user_demo_brand', name: 'Demo Brand Owner', email: 'demo-brand@creatory.app', role: 'brand', brand_id: 'brand_trailhead', creator_id: null, onboarded: true, method: 'demo' },
  creator: { id: 'user_demo_creator', name: 'Maya Torres', email: 'demo-creator@creatory.app', role: 'creator', brand_id: null, creator_id: 'creator_maya', onboarded: true, method: 'demo' },
}

const SessionContext = createContext(null)

export function SessionProvider({ children }) {
  const auth = useAuth()
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    try {
      setUser(JSON.parse(localStorage.getItem(KEY)) || null)
    } catch {
      setUser(null)
    }
    setReady(true)
  }, [])

  const persist = useCallback((next) => {
    setUser(next)
    if (next) localStorage.setItem(KEY, JSON.stringify(next))
    else localStorage.removeItem(KEY)
  }, [])

  // Coming back from Base44 sign-in: turn the Base44 user into a Creatory session for the chosen role.
  useEffect(() => {
    if (!ready || auth.isLoadingAuth || !auth.user || user) return
    const role = localStorage.getItem(PENDING_ROLE_KEY)
    if (!role) return
    localStorage.removeItem(PENDING_ROLE_KEY)
    persist({
      id: auth.user.id,
      name: auth.user.full_name || auth.user.email,
      email: auth.user.email,
      role,
      brand_id: null,
      creator_id: null,
      onboarded: false,
      method: 'base44',
    })
  }, [ready, auth.isLoadingAuth, auth.user, user, persist])

  const value = useMemo(
    () => ({
      user,
      ready,
      isSignedIn: !!user,
      role: user?.role ?? null,
      signInDemo: (role) => persist({ ...DEMO_ACCOUNTS[role] }),
      // Fixture sign-up with a name + email: a brand-new account that goes through onboarding.
      signUpLocal: (role, { name, email }) =>
        persist({ id: `user_${Date.now().toString(36)}`, name, email, role, brand_id: null, creator_id: null, onboarded: false, method: 'local' }),
      // Real Base44 sign-in. The role is remembered and applied when the visitor comes back.
      signInWithBase44: (role) => {
        localStorage.setItem(PENDING_ROLE_KEY, role)
        auth.navigateToLogin()
      },
      updateUser: (patch) => persist({ ...user, ...patch }),
      signOut: () => {
        persist(null)
        if (auth.user) auth.logout()
      },
    }),
    [user, ready, persist, auth],
  )

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession() {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSession must be used within <SessionProvider>')
  return ctx
}

// Where a signed-in user belongs.
export function homeFor(user) {
  if (!user) return '/'
  if (user.role === 'brand') return user.onboarded ? '/brand' : '/brand/onboarding'
  return user.onboarded ? '/creator' : '/creator/onboarding'
}
