import { createFileRoute } from '@tanstack/react-router'
import CampaignDetail from '@/components/creatory/public/CampaignDetail'

export const Route = createFileRoute('/creator/marketplace/$campaignId')({
  component: RouteComponent,
})

function RouteComponent() {
  return <CampaignDetail embedded />
}
