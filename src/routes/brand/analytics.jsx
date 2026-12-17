import { createFileRoute, redirect } from '@tanstack/react-router'
import Analytics from '@/components/creatory/brand/Analytics'
import { liveRedirectFor } from '@/lib/creatory/live'

export const Route = createFileRoute('/brand/analytics')({
  // Reads the hackathon data: not on the live build (lib/creatory/live.js).
  beforeLoad: () => {
    const to = liveRedirectFor('/brand/analytics')
    if (to) throw redirect({ to, replace: true })
  },
  component: RouteComponent,
})

function RouteComponent() {
  return <Analytics />
}
