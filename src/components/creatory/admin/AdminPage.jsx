// /admin (Phase 10 card 1, docs/build/admin-design.md): the founders-only admin page.
// Tabs Checks, Ownership, Reports, Disputes, Money and People, with counts from
// admin_list_queue. Everything refreshes every 30 s. The backend enforces founders-only
// (requireAdmin); this page only hides itself: anyone else sees "Not found".
// UI rules: full width, card rule, main text and visuals only.
import { Link } from '@tanstack/react-router'
import { SearchX } from 'lucide-react'
import { useRef } from 'react'
import { queueFor, TABS, tabCount } from '@/lib/creatory/admin'
import { homeFor, useSession } from '@/lib/creatory/session'
import { cn } from '@/lib/utils'
import { Logo } from '../shell'
import { Button, EmptyState, Spinner } from '../ui'
import ChecksTab from './Checks'
import MoneyTab from './Money'
import OwnershipTab from './Proofs'
import PeopleTab from './People'
import ReportsTab from './Reports'
import { useAdminQueue } from './shared'

const PANELS = {
  checks: ChecksTab,
  ownership: OwnershipTab,
  reports: ReportsTab,
  disputes: () => <ReportsTab disputes />,
  money: MoneyTab,
  people: PeopleTab,
}

// Every admin_list_queue answer carries counts for all queues. Read them from the queue
// the open tab already loads; other tabs use the reports queue (one small page).
const COUNT_SOURCE = new Set(['checks', 'reports', 'disputes'])

export default function AdminPage({ tab, onTab }) {
  const { user, ready } = useSession()
  if (!ready) {
    return (
      <div className="creatory-bg grid min-h-screen place-items-center">
        <Spinner className="size-6" />
      </div>
    )
  }
  if (!user?.is_admin) {
    return (
      <AdminFrame>
        <EmptyState icon={SearchX} title="Not found" action={<Link to={user ? homeFor(user) : '/'}><Button variant="outline">Go home</Button></Link>} />
      </AdminFrame>
    )
  }
  return <AdminTabs tab={tab} onTab={onTab} />
}

function AdminFrame({ children }) {
  return (
    <div className="creatory-bg flex min-h-screen flex-col">
      <header className="flex h-[72px] items-center px-5 sm:px-8 lg:px-12">
        <Logo />
      </header>
      <main className="flex-1 space-y-6 px-5 pb-16 sm:px-8 lg:px-12">{children}</main>
    </div>
  )
}

function AdminTabs({ tab, onTab }) {
  const counts = useCounts(tab)
  const Panel = PANELS[tab] ?? ChecksTab
  return (
    <AdminFrame>
      <h1 className="text-[32px] font-medium tracking-tight text-neutral-950">Admin</h1>
      <div role="tablist" aria-label="Admin" className="flex gap-2 overflow-x-auto rounded-full border border-white/80 bg-white/60 p-1.5 backdrop-blur sm:w-fit">
        {TABS.map((t) => {
          const active = t.value === tab
          const n = tabCount(counts, t.value)
          return (
            <button
              key={t.value}
              type="button"
              role="tab"
              id={`admin-tab-${t.value}`}
              aria-selected={active}
              aria-controls="admin-panel"
              onClick={() => onTab(t.value)}
              className={cn(
                'flex h-11 shrink-0 items-center gap-2 rounded-full px-5 text-[16px] font-medium transition-colors',
                active ? 'bg-neutral-950 text-white' : 'text-neutral-700 hover:bg-white hover:text-neutral-950',
              )}
            >
              {t.label}
              {n != null && (
                <span className={cn('grid min-w-[26px] place-items-center rounded-full px-2 text-[15px] font-semibold leading-[26px] tabular-nums', active ? 'bg-white/20 text-white' : n > 0 ? 'bg-blue-600 text-white' : 'bg-neutral-900/5 text-neutral-700')}>
                  {n}
                </span>
              )}
            </button>
          )
        })}
      </div>
      <div role="tabpanel" id="admin-panel" aria-labelledby={`admin-tab-${tab}`}>
        <Panel />
      </div>
    </AdminFrame>
  )
}

function useCounts(tab) {
  const source = COUNT_SOURCE.has(tab) ? queueFor(tab) : 'reports'
  const query = useAdminQueue(source)
  const last = useRef(null)
  const counts = query.data?.pages?.[0]?.counts
  if (counts) last.current = counts
  return counts ?? last.current
}
