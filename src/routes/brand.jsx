import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { AppShell, BRAND_NAV, RequireRole } from '@/components/creatory/shell'
import { api } from '@/lib/creatory/api'
import { useSession } from '@/lib/creatory/session'

export const Route = createFileRoute('/brand')({
  ssr: false,
  component: BrandLayout,
})

function BrandLayout() {
  return (
    <RequireRole role="brand">
      <BrandShell />
    </RequireRole>
  )
}

function BrandShell() {
  const { user } = useSession()
  const brand_id = user.brand_id
  const apps = useQuery({ queryKey: ['applications', { brand_id, status: 'applied' }], queryFn: () => api.listApplications({ brand_id, status: 'applied' }) })
  const subs = useQuery({ queryKey: ['submissions', { brand_id, status: 'in_review' }], queryFn: () => api.listSubmissions({ brand_id, status: 'in_review' }) })
  const convs = useQuery({ queryKey: ['conversations', { role: 'brand', brand_id }], queryFn: () => api.listConversations({ role: 'brand', brand_id }) })
  const badges = {
    applicants: apps.data?.applications.length ?? 0,
    submissions: subs.data?.submissions.length ?? 0,
    messages: convs.data?.conversations.reduce((n, c) => n + c.unread_count, 0) ?? 0,
  }
  return <AppShell nav={BRAND_NAV} badges={badges} />
}
