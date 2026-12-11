import { createFileRoute } from '@tanstack/react-router'
import BrandCampaignDetail from '@/components/creatory/brand/CampaignDetail'

export const Route = createFileRoute('/brand/campaigns/$campaignId')({
  component: RouteComponent,
})

function RouteComponent() {
  return <BrandCampaignDetail />
}
