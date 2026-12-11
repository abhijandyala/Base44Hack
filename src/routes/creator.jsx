import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { AppShell, CREATOR_NAV, RequireRole } from '@/components/creatory/shell'
import { api } from '@/lib/creatory/api'
import { useSession } from '@/lib/creatory/session'

export const Route = createFileRoute('/creator')({
  ssr: false,
  component: CreatorLayout,
})

function CreatorLayout() {
  return (
    <RequireRole role="creator">
      <CreatorShell />
    </RequireRole>
  )
}

function CreatorShell() {
  const { user } = useSession()
  const creator_id = user.creator_id
  const convs = useQuery({ queryKey: ['conversations', { role: 'creator', creator_id }], queryFn: () => api.listConversations({ role: 'creator', creator_id }) })
  const badges = { messages: convs.data?.conversations.reduce((n, c) => n + c.unread_count, 0) ?? 0 }
  return <AppShell nav={CREATOR_NAV} badges={badges} />
}
