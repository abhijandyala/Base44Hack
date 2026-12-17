import { createFileRoute, redirect } from '@tanstack/react-router'
import CampaignDetail from '@/components/creatory/public/CampaignDetail'
import { liveRedirectFor } from '@/lib/creatory/live'

export const Route = createFileRoute('/_public/campaigns/$campaignId')({
  // Reads the hackathon data: not on the live build (lib/creatory/live.js).
  beforeLoad: () => {
    const to = liveRedirectFor('/campaigns/$campaignId')
    if (to) throw redirect({ to, replace: true })
  },
  component: RouteComponent,
})

function RouteComponent() {
  return <CampaignDetail />
}
