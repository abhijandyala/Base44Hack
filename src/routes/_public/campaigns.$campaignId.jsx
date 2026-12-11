import { createFileRoute } from '@tanstack/react-router'
import CampaignDetail from '@/components/creatory/public/CampaignDetail'

export const Route = createFileRoute('/_public/campaigns/$campaignId')({
  component: RouteComponent,
})

function RouteComponent() {
  return <CampaignDetail />
}
