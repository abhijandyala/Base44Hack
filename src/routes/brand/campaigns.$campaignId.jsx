import { createFileRoute, redirect } from '@tanstack/react-router'
import BrandCampaignDetail from '@/components/creatory/brand/CampaignDetail'
import { liveRedirectFor } from '@/lib/creatory/live'

export const Route = createFileRoute('/brand/campaigns/$campaignId')({
  // Reads the hackathon data: not on the live build (lib/creatory/live.js).
  beforeLoad: () => {
    const to = liveRedirectFor('/brand/campaigns/$campaignId')
    if (to) throw redirect({ to, replace: true })
  },
  component: RouteComponent,
})

function RouteComponent() {
  return <BrandCampaignDetail />
}
