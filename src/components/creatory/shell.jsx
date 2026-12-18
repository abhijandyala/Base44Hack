// Layouts shared by every Creatory screen:
//  - PublicShell: the marketplace (base view) top bar with the two sign-in paths.
//  - AppShell: signed-in sidebar layout for brands and creators.
//  - AppPage: the page header row inside AppShell (title, search, bell, avatar).
//  - RequireRole: route guard (presentation only; the backend enforces access).
import { Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { BarChart3, Wallet, Bell, Briefcase, ChevronDown, Compass, Home, LogOut, Megaphone, Menu, MessageCircleQuestion, MessageSquare, PanelLeft, Search, Settings, ShieldCheck, Sparkles, Store, UserRound, X, Package } from 'lucide-react'
import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { setDemoEnabled, useDemoMode } from '@/lib/creatory/demo'
import { navForBuild } from '@/lib/creatory/live'
import { homeFor, useSession } from '@/lib/creatory/session'
import { Avatar, Button, IconButton, Spinner } from './ui'
import { useUnreadCount } from './inbox/useInbox'
import { CreatoryLockup, CreatoryMark } from './brand-mark'

// The Creatory mark (C + play, three blue layers); compact shows the mark alone.
export function Logo({ className, to = '/', compact = false }) {
  return (
    <Link
      to={to}
      aria-label="Creatory home"
      className={cn('inline-flex shrink-0 items-center whitespace-nowrap rounded-inner transition hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vc-500', className)}
    >
      {compact ? <CreatoryMark className="size-11" /> : <CreatoryLockup markClassName="size-8" />}
    </Link>
  )
}

// ---------- Public marketplace shell ----------
export function PublicShell() {
  const { user, ready } = useSession()
  return (
    <div className="creatory-bg min-h-screen text-neutral-900">
      <header className="sticky top-0 z-30 border-b border-white/60 bg-white/50 backdrop-blur-xl">
        <div className="mx-auto flex h-20 w-full max-w-[1760px] items-center gap-8 px-6 lg:px-10">
          <Logo />
          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            <Link to="/marketplace" className="rounded-full px-4 py-2 text-sm font-medium text-neutral-600 hover:bg-white/70 hover:text-neutral-950" activeOptions={{ exact: true }} activeProps={{ className: 'bg-white/80 text-neutral-950 shadow-sm' }}>
              Marketplace
            </Link>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <DemoSwitch className="hidden sm:inline-flex" />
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
                <Link to="/sign-in" search={{ role: 'creator' }} className="hidden sm:block">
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
        <DemoSwitch className="mx-6 mb-3 w-fit sm:hidden" />
      </header>
      <main id="main">
        <Outlet />
      </main>
      <LegalFooter />
    </div>
  )
}

// The legal DRAFTS (Phase 10 card 5), linked from every public page.
export const LEGAL_LINKS = [
  ['terms', 'Terms of service'],
  ['privacy', 'Privacy policy'],
  ['creator', 'Creator agreement'],
  ['brand', 'Brand agreement'],
]
export function LegalFooter() {
  return (
    <footer className="border-t border-white/60 px-5 py-6 sm:px-8 lg:px-12">
      <nav aria-label="Legal" className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[15px] text-neutral-600">
        <span className="font-medium text-neutral-900">© {new Date().getFullYear()} Creatory</span>
        {LEGAL_LINKS.map(([doc, label]) => (
          <Link key={doc} to="/legal/$doc" params={{ doc }} className="hover:text-neutral-950">
            {label}
          </Link>
        ))}
      </nav>
    </footer>
  )
}

// Switch that hides the seeded demo records, on the dev server and staging build only
// (see lib/creatory/live.js and demo.js). Dashed amber so it never reads as part of the product.
// Absent on the live site.
export function DemoSwitch({ className }) {
  const { local, on } = useDemoMode()
  if (!local) return null
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => setDemoEnabled(!on)}
      title="Only on staging and the dev server, never on the live site"
      className={cn(
        'flex items-center gap-2 rounded-full border border-dashed border-amber-400 bg-amber-50/90 py-1.5 pl-3 pr-1.5 text-[13px] font-medium text-amber-900 shadow-sm hover:bg-amber-100',
        className,
      )}
    >
      Demo data {on ? 'on' : 'off'}
      <span className={cn('relative h-5 w-9 rounded-full transition-colors', on ? 'bg-amber-500' : 'bg-neutral-300')}>
        <span className={cn('absolute top-0.5 size-4 rounded-full bg-white shadow transition-all', on ? 'left-[18px]' : 'left-0.5')} />
      </span>
    </button>
  )
}

// ---------- Signed-in shell ----------
// Discover, Oasis and Analytics still read the hackathon data: navForBuild drops them on
// the live build (lib/creatory/live.js); staging and the dev server keep them.
export const BRAND_NAV = navForBuild([
  { group: 'Overview', items: [
    { to: '/brand', label: 'Home', icon: Home, exact: true },
    { to: '/brand/messages', label: 'Messages', icon: MessageSquare, badgeKey: 'messages' },
    { to: '/brand/discover', label: 'Discover', icon: Compass },
    { to: '/brand/oasis', label: 'Oasis', icon: Sparkles },
  ] },
  { group: 'Manage', items: [
    { to: '/brand/products', label: 'Products', icon: Package },
    { to: '/brand/questions', label: 'Questions', icon: MessageCircleQuestion },
    { to: '/brand/postings', label: 'Postings', icon: Megaphone },
  ] },
  { group: 'Business', items: [
    { to: '/brand/wallet', label: 'Wallet', icon: Wallet },
    { to: '/brand/analytics', label: 'Analytics', icon: BarChart3 },
    { to: '/brand/settings', label: 'Settings', icon: Settings },
  ] },
])

export const CREATOR_NAV = [
  { group: 'Overview', items: [
    { to: '/creator', label: 'Home', icon: Home, exact: true },
    { to: '/creator/marketplace', label: 'Marketplace', icon: Store },
    { to: '/creator/messages', label: 'Messages', icon: MessageSquare, badgeKey: 'messages' },
  ] },
  { group: 'Work', items: [
    { to: '/creator/jobs', label: 'My jobs', icon: Briefcase },
    { to: '/creator/stuff', label: 'My stuff', icon: Package },
    { to: '/creator/earnings', label: 'Earnings', icon: Wallet },
  ] },
  { group: 'Account', items: [
    { to: '/creator/profile', label: 'Profile', icon: UserRound },
  ] },
]

// Founders (Base44 role admin) also get the admin page. The backend enforces it.
export const ADMIN_NAV_SECTION = { group: 'Founders', items: [{ to: '/admin', label: 'Admin', icon: ShieldCheck }] }
export const navFor = (nav, user) => (user?.is_admin ? [...nav, ADMIN_NAV_SECTION] : nav)

function NavItems({ nav, collapsed, badges = {}, onNavigate, rail = false }) {
  if (rail) {
    return (
      <nav aria-label="Sidebar" className="flex flex-1 flex-col items-center gap-2 overflow-y-auto py-4">
        {nav.flatMap((section) => section.items).map((item) => (
          <Link
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            activeOptions={{ exact: !!item.exact }}
            className="group relative flex w-[92px] flex-col items-center gap-1.5 rounded-inner py-2.5 text-[11.5px] font-medium text-neutral-400 transition hover:text-neutral-800"
            activeProps={{ className: 'is-active bg-white/70 text-neutral-950 shadow-sm' }}
          >
            <span className="relative">
              <item.icon className="size-6" strokeWidth={1.7} aria-hidden />
              {badges[item.badgeKey] > 0 && (
                <span className="absolute -right-3 -top-2 grid min-w-[18px] place-items-center rounded-full bg-blue-600 px-1 text-[10px] font-bold leading-[18px] text-white">{badges[item.badgeKey]}</span>
              )}
            </span>
            <span className="max-w-full px-1 text-center leading-tight">{item.label}</span>
          </Link>
        ))}
      </nav>
    )
  }
  return (
    <nav aria-label="Sidebar" className="flex-1 space-y-5 overflow-y-auto px-3 py-2">
      {nav.map((section) => (
        <div key={section.group}>
          {!collapsed && <p className="mb-1.5 px-3 text-xs font-medium text-neutral-500">{section.group}</p>}
          <ul className="space-y-1">
            {section.items.map((item) => (
              <li key={item.to}>
                <Link
                  to={item.to}
                  onClick={onNavigate}
                  activeOptions={{ exact: !!item.exact }}
                  className="group flex h-11 items-center gap-3 rounded-full px-4 text-[15px] text-neutral-700 transition hover:bg-white/70"
                  activeProps={{ className: 'bg-white font-medium text-neutral-950 shadow-sm hover:bg-white' }}
                >
                  <item.icon className="size-5 shrink-0" strokeWidth={1.7} aria-hidden />
                  <span className="flex-1">{item.label}</span>
                  {badges[item.badgeKey] > 0 && (
                    <span className="grid min-w-[22px] place-items-center rounded-full bg-blue-600 px-1.5 text-[11px] font-bold leading-[22px] text-white">{badges[item.badgeKey]}</span>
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
    <div className={cn('relative p-3', collapsed && 'flex justify-center')}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Account menu" className={cn('flex items-center gap-2.5 rounded-full p-1.5 text-left hover:bg-white/70', collapsed ? '' : 'w-full')}>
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
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} className="absolute bottom-full left-3 z-20 mb-1 w-56 rounded-card border border-white/80 bg-white/95 p-1.5 shadow-lg backdrop-blur-xl">
            <Link to="/" className="flex items-center gap-2 rounded-inner px-3 py-2 text-sm hover:bg-zinc-100">
              <Store className="size-4" aria-hidden /> Public marketplace
            </Link>
            <button
              type="button"
              onClick={() => {
                signOut()
                navigate({ to: '/' })
              }}
              className="flex w-full items-center gap-2 rounded-inner px-3 py-2 text-sm text-red-600 hover:bg-red-50"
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
  const { user } = useSession()
  const items = navFor(nav, user)
  const [mobileOpen, setMobileOpen] = useState(false)
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  useEffect(() => setMobileOpen(false), [pathname])

  return (
    <div className="creatory-bg flex min-h-screen text-neutral-900">
      <aside className="sticky top-0 hidden h-screen w-[112px] shrink-0 flex-col items-center border-r border-white/60 lg:flex">
        <div className="flex h-[88px] items-center justify-center">
          <Logo to={nav === BRAND_NAV ? '/brand' : '/creator'} compact />
        </div>
        <NavItems nav={items} badges={badges} rail />
        <AccountMenu collapsed />
      </aside>

      {/* Mobile sidebar */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.button type="button" aria-label="Close menu" className="fixed inset-0 z-40 bg-black/30 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobileOpen(false)} />
            <motion.aside className="creatory-bg fixed inset-y-0 left-0 z-50 flex w-72 flex-col lg:hidden" initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }} transition={{ type: 'spring', stiffness: 400, damping: 40 }}>
              <div className="flex h-16 items-center justify-between px-5">
                <Logo />
                <IconButton icon={X} label="Close menu" onClick={() => setMobileOpen(false)} className="size-9" />
              </div>
              <NavItems nav={items} badges={badges} />
              <AccountMenu />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-16 items-center gap-3 border-b border-white/60 bg-white/50 px-4 backdrop-blur-xl lg:hidden">
          <IconButton icon={Menu} label="Open menu" onClick={() => setMobileOpen(true)} className="size-9" />
          <Logo />
        </div>
        <div className="flex min-h-0 flex-1 flex-col">
          <Outlet />
        </div>
      </div>
    </div>
  )
}

// Page header row + scrollable content. Every signed-in page renders inside one of these.
export function AppPage({ title, subtitle, actions, children, contentClassName }) {
  const { user } = useSession()
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4 px-5 pb-2 pt-8 sm:px-8 lg:px-12">
        <div className="min-w-0 max-w-3xl flex-1 basis-72">
          <h1 className="text-[28px] font-medium leading-tight tracking-tight text-neutral-950 sm:text-[32px]">{title}</h1>
          {subtitle && <p className="mt-1.5 text-[15px] leading-relaxed text-neutral-500">{subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <DemoSwitch />
          <SideSwitcher />
          {actions}
          <InboxBell />
          {user && (
            <span className="hidden items-center gap-2 rounded-full border border-white/80 bg-white/70 py-1 pl-1 pr-4 shadow-sm backdrop-blur sm:flex">
              <Avatar name={user.name} size={32} color={user.role === 'brand' ? '#0A0A0A' : '#3B82F6'} />
              <span className="max-w-[140px] truncate text-sm font-medium">{user.name.split(' ')[0]}</span>
            </span>
          )}
        </div>
      </header>
      <div className={cn('flex-1 px-5 py-6 sm:px-8 lg:px-12', contentClassName)}>{children}</div>
    </div>
  )
}

// ---------- Inbox bell ----------
function InboxBell() {
  const { user } = useSession()
  const unread = useUnreadCount()
  if (!user) return null
  return (
    <Link to={`/${user.role}/inbox`} aria-label={unread ? `Inbox, ${unread} unread` : 'Inbox'} title="Inbox" className="relative grid size-10 shrink-0 place-items-center rounded-full border border-white/80 bg-white/70 text-neutral-700 shadow-sm backdrop-blur transition hover:bg-white">
      <Bell className="size-5" aria-hidden />
      {unread > 0 && (
        <span className="absolute -right-1 -top-1 grid min-w-[22px] place-items-center rounded-full bg-[#1269C1] px-1.5 text-[13px] font-semibold leading-[22px] text-white" aria-hidden>
          {unread > 49 ? '50+' : unread}
        </span>
      )}
    </Link>
  )
}

// ---------- Side switcher ----------
// One login can be a brand and a creator. Switching to a side that isn't set up yet
// goes to /join to set it up.
export function SideSwitcher({ className }) {
  const { user, switchSide } = useSession()
  const navigate = useNavigate()
  if (!user) return null
  const go = async (side) => {
    if (side === user.role) return
    const next = await switchSide(side)
    navigate({ to: homeFor(next ?? { ...user, role: side }) })
  }
  return (
    <div role="radiogroup" aria-label="Switch side" className={cn('flex items-center rounded-full border border-neutral-900/10 bg-white/80 p-1 text-[13px] font-medium', className)}>
      {['creator', 'brand'].map((side) => (
        <button
          key={side}
          type="button"
          role="radio"
          aria-checked={user.role === side}
          onClick={() => go(side)}
          className={cn('rounded-full px-3.5 py-1.5 capitalize transition', user.role === side ? 'bg-neutral-950 text-white' : 'text-neutral-600 hover:text-neutral-950')}
        >
          {side}
        </button>
      ))}
    </div>
  )
}

// ---------- Guards ----------
export function RequireRole({ role, requireOnboarded = true, children }) {
  const { user, ready } = useSession()
  const navigate = useNavigate()
  const allowed = ready && user && user.role === role && (!requireOnboarded || user.onboarded)

  // A creator can't open brand pages and the reverse: the wrong side goes home.
  // Real accounts that haven't set up this side yet go to /join (old onboarding is demo-only).
  useEffect(() => {
    if (!ready) return
    if (!user) navigate({ to: '/sign-in', search: { role }, replace: true })
    else if (user.method !== 'demo' && !requireOnboarded && user.role === role && !user.onboarded) navigate({ to: '/join', search: { side: role }, replace: true })
    else if (user.role !== role) navigate({ to: homeFor(user), replace: true })
    else if (requireOnboarded && !user.onboarded) navigate({ to: homeFor(user), replace: true })
  }, [ready, user, role, requireOnboarded, navigate])

  if (!allowed) {
    return (
      <div className="creatory-bg grid min-h-screen place-items-center">
        <Spinner className="size-6" />
      </div>
    )
  }
  return children
}

