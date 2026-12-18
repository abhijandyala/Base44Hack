import { createFileRoute } from '@tanstack/react-router'
import AdminPage from '@/components/creatory/admin/AdminPage'
import { DEFAULT_TAB, parseTab } from '@/lib/creatory/admin'

// /admin (Phase 10 card 1): the founders-only admin page; ?tab= picks the tab.
export const Route = createFileRoute('/admin/')({
  ssr: false,
  validateSearch: (s) => {
    const tab = parseTab(s.tab)
    return tab === DEFAULT_TAB ? {} : { tab }
  },
  head: () => ({ meta: [{ title: 'Admin · Creatory' }, { name: 'robots', content: 'noindex' }] }),
  component: AdminRoute,
})

function AdminRoute() {
  const { tab } = Route.useSearch()
  const navigate = Route.useNavigate()
  return <AdminPage tab={parseTab(tab)} onTab={(next) => navigate({ search: next === DEFAULT_TAB ? {} : { tab: next }, replace: true })} />
}
