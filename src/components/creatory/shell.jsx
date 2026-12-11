// Layouts shared by every Creatory screen:
//  - PublicShell: the marketplace (base view) top bar with the two sign-in paths.
//  - AppShell: signed-in sidebar layout for brands and creators.
//  - AppPage: the page header row inside AppShell (title, search, bell, avatar).
//  - RequireRole: route guard (presentation only; the backend enforces access).
import { Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import {
  BarChart3,
  Bell,
  Briefcase,
  ChevronDown,
  Compass,
  Film,
  Home,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  PanelLeft,
  Search,
  Settings,
  Sparkles,
  Store,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { API_MODE, resetDemoData } from '@/lib/creatory/api'
import { homeFor, useSession } from '@/lib/creatory/session'
import { Avatar, Button, IconButton, Pill, Spinner } from './ui'

export function Logo({ className, to = '/' }) {
  return (
    <Link to={to} className={cn('flex items-center gap-2 text-[19px] font-bold tracking-tight text-neutral-950', className)}>
      <span className="grid size-8 place-items-center rounded-[10px] bg-neutral-950 text-white">
        <Sparkles className="size-4" aria-hidden />
      </span>
      Creatory
    </Link>
  )
}

// ---------- Public marketplace shell ----------
export function PublicShell() {
  const { user, ready } = useSession()
  return (
    <div className="min-h-screen bg-[#F7F7F8] text-neutral-900">
      <header className="sticky top-0 z-30 border-b border-zinc-200/70 bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6">
          <Logo />
          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            <Link to="/" className="rounded-lg px-3 py-1.5 text-sm font-medium text-neutral-600 hover:bg-zinc-100 hover:text-neutral-950" activeOptions={{ exact: true }} activeProps={{ className: 'bg-zinc-100 text-neutral-950' }}>
              Marketplace
            </Link>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {!ready ? (
              <Spinner />
            ) : user ? (
              <Link to={homeFor(user)}>
                <Button variant="black" size="sm">
                  Go to {user.role === 'brand' ? 'brand' : 'creator'} dashboard
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/sign-in" search={{ role: 'creator' }}>
                  <Button variant="outline" size="sm">
                    Earn as a creator
                  </Button>
                </Link>
                <Link to="/sign-in" search={{ role: 'brand' }}>
                  <Button variant="black" size="sm">
                    Hire creators
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>
      <main id="main">
        <Outlet />
      </main>
      <FixtureFooter />
    </div>
  )
}

// ---------- Signed-in shell ----------
export const BRAND_NAV = [
  { group: 'Overview', items: [
    { to: '/brand', label: 'Home', icon: Home, exact: true },
    { to: '/brand/messages', label: 'Messages', icon: MessageSquare, badgeKey: 'messages' },
    { to: '/brand/discover', label: 'Discover', icon: Compass },
  ] },
  { group: 'Manage', items: [
    { to: '/brand/campaigns', label: 'Campaigns', icon: Megaphone },
    { to: '/brand/applicants', label: 'Applicants', icon: Users, badgeKey: 'applicants' },
    { to: '/brand/submissions', label: 'Submissions', icon: Film, badgeKey: 'submissions' },
  ] },
  { group: 'Business', items: [
    { to: '/brand/analytics', label: 'Analytics', icon: BarChart3 },
    { to: '/brand/settings', label: 'Settings', icon: Settings },
  ] },
]

export const CREATOR_NAV = [
  { group: 'Overview', items: [
    { to: '/creator', label: 'Home', icon: Home, exact: true },
    { to: '/creator/marketplace', label: 'Marketplace', icon: Store },
    { to: '/creator/messages', label: 'Messages', icon: MessageSquare, badgeKey: 'messages' },
  ] },
  { group: 'Work', items: [
    { to: '/creator/jobs', label: 'My jobs', icon: Briefcase },
  ] },
  { group: 'Account', items: [
    { to: '/creator/profile', label: 'Profile', icon: UserRound },
  ] },
]

function NavItems({ nav, collapsed, badges = {}, onNavigate }) {
  return (
    <nav aria-label="Sidebar" className="flex-1 space-y-5 overflow-y-auto px-3 py-2">
      {nav.map((section) => (
        <div key={section.group}>
          {!collapsed && <p className="mb-1.5 px-3 text-xs font-medium text-neutral-500">{section.group}</p>}
          <ul className="space-y-0.5">
            {section.items.map((item) => (
              <li key={item.to}>
                <Link
                  to={item.to}
                  onClick={onNavigate}
                  activeOptions={{ exact: !!item.exact }}
                  className="group flex h-[38px] items-center gap-3 rounded-[10px] px-3 text-[15px] text-neutral-700 transition hover:bg-zinc-200/60"
                  activeProps={{ className: 'bg-white font-semibold text-neutral-950 shadow-[0_1px_3px_rgba(0,0,0,0.08)] hover:bg-white' }}
                  title={collapsed ? item.label : undefined}
                >
                  <item.icon className="size-[18px] shrink-0" aria-hidden />
                  {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                  {!collapsed && badges[item.badgeKey] > 0 && (
                    <span className="grid min-w-[22px] place-items-center rounded-full bg-blue-500 px-1.5 text-[11px] font-bold leading-[22px] text-white">{badges[item.badgeKey]}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

function AccountMenu({ collapsed }) {
  const { user, signOut } = useSession()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  if (!user) return null
  return (
    <div className="relative border-t border-zinc-200/70 p-3">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-2.5 rounded-[10px] p-2 text-left hover:bg-zinc-200/60">
        <Avatar name={user.name} size={30} color={user.role === 'brand' ? '#0A0A0A' : '#3B82F6'} />
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{user.name}</span>
              <span className="block truncate text-xs capitalize text-neutral-500">{user.role}</span>
            </span>
            <ChevronDown className="size-4 text-neutral-500" aria-hidden />
          </>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} className="absolute bottom-full left-3 right-3 z-20 mb-1 min-w-48 rounded-xl border border-zinc-200 bg-white p-1 shadow-lg">
            <Link to="/" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-zinc-100">
              <Store className="size-4" aria-hidden /> Public marketplace
            </Link>
            <button
              type="button"
              onClick={() => {
                signOut()
                navigate({ to: '/' })
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50"
            >
              <LogOut className="size-4" aria-hidden /> Sign out
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function AppShell({ nav, badges }) {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  useEffect(() => setMobileOpen(false), [pathname])

  return (
    <div className="flex min-h-screen bg-[#F4F4F5] text-neutral-900">
      <motion.aside
        animate={{ width: collapsed ? 76 : 256 }}
        transition={{ type: 'spring', stiffness: 400, damping: 40 }}
        className="sticky top-0 hidden h-screen shrink-0 flex-col lg:flex"
      >
        <div className={cn('flex h-[72px] items-center px-5', collapsed ? 'justify-center px-0' : 'justify-between')}>
          {!collapsed && <Logo to={nav === BRAND_NAV ? '/brand' : '/creator'} />}
          <IconButton icon={PanelLeft} label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setCollapsed((c) => !c)} className="size-8 border-0 bg-transparent hover:bg-zinc-200/60" />
        </div>
        <NavItems nav={nav} collapsed={collapsed} badges={badges} />
        <AccountMenu collapsed={collapsed} />
      </motion.aside>

      {/* Mobile sidebar */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.button type="button" aria-label="Close menu" className="fixed inset-0 z-40 bg-black/30 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobileOpen(false)} />
            <motion.aside className="fixed inset-y-0 left-0 z-50 flex w-72 flex-col bg-[#F4F4F5] lg:hidden" initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }} transition={{ type: 'spring', stiffness: 400, damping: 40 }}>
              <div className="flex h-16 items-center justify-between px-5">
                <Logo />
                <IconButton icon={X} label="Close menu" onClick={() => setMobileOpen(false)} className="size-8" />
              </div>
              <NavItems nav={nav} badges={badges} />
              <AccountMenu />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col p-0 lg:py-2 lg:pr-2">
        <div className="flex h-14 items-center gap-3 border-b border-zinc-200 bg-white px-4 lg:hidden">
          <IconButton icon={Menu} label="Open menu" onClick={() => setMobileOpen(true)} className="size-9" />
          <Logo />
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white lg:rounded-[18px] lg:border lg:border-zinc-200 lg:shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <Outlet />
        </div>
        <FixtureFooter compact />
      </div>
    </div>
  )
}

// Page header row + scrollable content. Every signed-in page renders inside one of these.
export function AppPage({ title, subtitle, actions, children, searchPlaceholder = 'Search Creatory', onSearch, contentClassName }) {
  const { user } = useSession()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const submit = (e) => {
    e.preventDefault()
    if (onSearch) return onSearch(q)
    navigate({ to: user?.role === 'brand' ? '/brand/discover' : '/creator/marketplace', search: { q } })
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-wrap items-center gap-4 border-b border-zinc-100 px-6 py-4 lg:px-8">
        <div className="min-w-0 flex-1 basis-60">
          <h1 className="truncate text-xl font-semibold tracking-tight text-neutral-950">{title}</h1>
          {subtitle && <p className="truncate text-sm text-neutral-500">{subtitle}</p>}
        </div>
        <form onSubmit={submit} role="search" className="relative hidden w-full max-w-sm xl:block">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-neutral-400" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={searchPlaceholder} aria-label={searchPlaceholder} className="h-10 w-full rounded-xl border border-zinc-200 bg-white pl-10 pr-12 text-sm placeholder:text-neutral-400 focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-500/10" />
          <kbd className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md border border-zinc-200 px-1.5 text-[11px] text-neutral-400">⌘K</kbd>
        </form>
        <div className="flex items-center gap-2">
          {actions}
          <IconButton icon={Bell} label="Notifications" className="hidden sm:grid" />
          {user && <Avatar name={user.name} size={40} color={user.role === 'brand' ? '#0A0A0A' : '#3B82F6'} className="hidden sm:inline-block" />}
        </div>
      </header>
      <div className={cn('flex-1 overflow-y-auto px-6 py-6 lg:px-8', contentClassName)}>{children}</div>
    </div>
  )
}

// ---------- Guards ----------
export function RequireRole({ role, requireOnboarded = true, children }) {
  const { user, ready } = useSession()
  const navigate = useNavigate()
  const allowed = ready && user && user.role === role && (!requireOnboarded || user.onboarded)

  useEffect(() => {
    if (!ready) return
    if (!user) navigate({ to: '/sign-in', search: { role }, replace: true })
    else if (user.role !== role) navigate({ to: homeFor(user), replace: true })
    else if (requireOnboarded && !user.onboarded) navigate({ to: homeFor(user), replace: true })
  }, [ready, user, role, requireOnboarded, navigate])

  if (!allowed) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#F4F4F5]">
        <Spinner className="size-6" />
      </div>
    )
  }
  return children
}

// Fixture-only tools. Hidden in live mode.
function FixtureFooter({ compact }) {
  if (API_MODE !== 'fixtures') return null
  return (
    <div className={cn('flex items-center justify-center gap-2 text-[11px] text-neutral-400', compact ? 'py-1.5' : 'py-6')}>
      <Pill tone="purple">Demo data</Pill>
      <button
        type="button"
        className="underline hover:text-neutral-600"
        onClick={() => {
          resetDemoData()
          window.location.reload()
        }}
      >
        Reset demo data
      </button>
    </div>
  )
}
