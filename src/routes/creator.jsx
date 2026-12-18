import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { AppShell, CREATOR_NAV, RequireRole } from '@/components/creatory/shell'
import { api } from '@/lib/creatory/api'
import { inboxQuery } from '@/components/creatory/messages/MessagesPage'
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
  const convs = useQuery(inboxQuery('creator', user))
  const badges = { messages: convs.data?.unread_total ?? 0 }
  return <AppShell nav={CREATOR_NAV} badges={badges} />
}
