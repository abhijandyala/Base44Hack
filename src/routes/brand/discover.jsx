import { createFileRoute, redirect } from '@tanstack/react-router'
import Discover from '@/components/creatory/brand/Discover'
import { liveRedirectFor } from '@/lib/creatory/live'

export const Route = createFileRoute('/brand/discover')({
  // Reads the hackathon data: not on the live build (lib/creatory/live.js).
  beforeLoad: () => {
    const to = liveRedirectFor('/brand/discover')
    if (to) throw redirect({ to, replace: true })
  },
  validateSearch: (s) => ({ q: typeof s.q === 'string' ? s.q : undefined }),
  component: RouteComponent,
})

function RouteComponent() {
  return <Discover />
}
