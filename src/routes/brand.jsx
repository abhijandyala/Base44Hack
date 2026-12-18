import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { AppShell, BRAND_NAV, RequireRole } from '@/components/creatory/shell'
import { inboxQuery } from '@/components/creatory/messages/MessagesPage'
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
  // Only Messages has a badge. (The old applicants and submissions counts read the
  // hackathon MarketRecord data on every brand page and no nav item showed them.)
  const convs = useQuery(inboxQuery('brand', user))
  const badges = { messages: convs.data?.unread_total ?? 0 }
  return <AppShell nav={BRAND_NAV} badges={badges} />
}
