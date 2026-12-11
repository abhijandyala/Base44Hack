import { useState } from 'react'
import { Link, Outlet, useNavigate } from '@tanstack/react-router'
import { useAuth } from '@/lib/AuthContext'
import { API_MODE } from '@/lib/productProofApi'
import { Badge, Button } from './ui'

const ROLE_KEY = 'product_proof.demo_role'
const LAST_TASK_KEY = 'product_proof.last_task_id'
const LAST_SLUG_KEY = 'product_proof.last_answer_slug'

export const rememberTask = (taskId) => localStorage.setItem(LAST_TASK_KEY, taskId)
export const rememberSlug = (slug) => localStorage.setItem(LAST_SLUG_KEY, slug)

const RETAILER_LINKS = [
  { to: '/questions', label: 'Questions' },
  { to: '/groups', label: 'Group review' },
  { to: '/tasks', label: 'Tasks' },
  { to: '/answers', label: 'Published answers' },
]

function roleHome(role) {
  if (role === 'contributor') {
    const taskId = localStorage.getItem(LAST_TASK_KEY)
    return taskId ? `/contribute/${taskId}` : '/contribute'
  }
  if (role === 'shopper') {
    const slug = localStorage.getItem(LAST_SLUG_KEY)
    return slug ? `/a/${slug}` : '/answers'
  }
  return '/questions'
}

export default function Layout() {
  const navigate = useNavigate()
  const [role, setRole] = useState(() => localStorage.getItem(ROLE_KEY) || 'retailer')

  // The demo role only changes what is presented. The backend enforces real access.
  const changeRole = (next) => {
    setRole(next)
    localStorage.setItem(ROLE_KEY, next)
    navigate({ to: roleHome(next) })
  }

  const links =
    role === 'retailer'
      ? RETAILER_LINKS
      : role === 'contributor'
        ? [{ to: roleHome('contributor'), label: 'My task' }]
        : [{ to: roleHome('shopper'), label: 'Published answer' }]

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">
        Skip to content
      </a>
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3">
          <Link to={roleHome(role)} className="flex items-center gap-2 font-bold tracking-tight text-stone-900">
            <span aria-hidden="true" className="grid size-7 place-items-center rounded-md bg-teal-700 text-sm text-white">
              ▶
            </span>
            Product Proof
          </Link>
          <nav aria-label="Main" className="order-3 w-full sm:order-none sm:w-auto">
            <ul className="flex flex-wrap gap-1">
              {links.map((link) => (
                <li key={link.label}>
                  <Link
                    to={link.to}
                    className="block rounded-md px-3 py-1.5 text-sm font-medium"
                    activeProps={{ className: 'bg-teal-50 text-teal-800', 'aria-current': 'page' }}
                    inactiveProps={{ className: 'text-stone-600 hover:bg-stone-100 hover:text-stone-900' }}
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {API_MODE === 'fixtures' && <Badge tone="demo">Fixture data</Badge>}
            <SessionStatus />
            <label htmlFor="demo-role" className="text-xs font-semibold uppercase tracking-wide text-stone-500">
              Demo role
            </label>
            <select
              id="demo-role"
              value={role}
              onChange={(e) => changeRole(e.target.value)}
              className="rounded-md border border-stone-300 bg-white px-2 py-1 text-sm"
            >
              <option value="retailer">Retailer</option>
              <option value="contributor">Contributor</option>
              <option value="shopper">Shopper</option>
            </select>
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-6xl px-4 py-8">
        <Outlet />
      </main>
      {API_MODE === 'fixtures' && <FixtureControls />}
    </div>
  )
}

// Live functions check who is signed in; fixtures ignore it.
function SessionStatus() {
  const { user, isLoadingAuth, navigateToLogin, logout } = useAuth()
  if (isLoadingAuth) return null
  return user ? (
    <span className="flex items-center gap-1 text-xs text-stone-600">
      <span className="max-w-40 truncate">{user.email}</span>
      <Button variant="ghost" className="min-h-8 px-2 text-xs" onClick={logout}>
        Sign out
      </Button>
    </span>
  ) : (
    <Button variant="ghost" className="min-h-8 px-2 text-xs" onClick={navigateToLogin}>
      Sign in
    </Button>
  )
}

// Fixture-only tools for testing states. Not rendered in live mode.
function FixtureControls() {
  const [message, setMessage] = useState('')
  const act = async (fn, text) => {
    const { fixtureControls } = await import('@/lib/product-proof/fixtureBackend')
    await fixtureControls[fn]()
    setMessage(text)
    if (fn === 'reset') window.location.assign('/questions')
  }
  return (
    <footer className="border-t border-stone-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-3 text-xs text-stone-600">
        <span className="font-semibold">Fixture controls (synthetic data, not in live mode):</span>
        <Button variant="ghost" className="min-h-8 px-2 text-xs" onClick={() => act('failNextOasis', 'The next Oasis draft will fail.')}>
          Make next Oasis draft fail
        </Button>
        <Button variant="ghost" className="min-h-8 px-2 text-xs" onClick={() => act('reset', '')}>
          Reset demo data
        </Button>
        <span role="status">{message}</span>
      </div>
    </footer>
  )
}
