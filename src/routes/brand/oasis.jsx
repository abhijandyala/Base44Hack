import { createFileRoute, redirect } from '@tanstack/react-router'
import OasisStudio from '@/components/creatory/brand/OasisStudio'
import { liveRedirectFor } from '@/lib/creatory/live'

export const Route = createFileRoute('/brand/oasis')({
  // Reads the hackathon data: not on the live build (lib/creatory/live.js).
  beforeLoad: () => {
    const to = liveRedirectFor('/brand/oasis')
    if (to) throw redirect({ to, replace: true })
  },
  component: OasisStudio,
})
