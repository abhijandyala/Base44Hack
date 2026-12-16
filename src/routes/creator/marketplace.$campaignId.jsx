import { createFileRoute, useParams } from '@tanstack/react-router'
import CampaignDetail from '@/components/creatory/public/CampaignDetail'
import { JobPage } from '@/components/creatory/public/Jobs'

// One job inside the creator app. The id is a v1 posting; links from the old
// campaign screens (My jobs, Messages) still land here until Phase 5 replaces them,
// so an id that isn't an open posting falls back to the old campaign page.
export const Route = createFileRoute('/creator/marketplace/$campaignId')({
  component: RouteComponent,
})

function RouteComponent() {
  const { campaignId } = useParams({ strict: false })
  return <JobPage postingId={campaignId} creator notFound={<CampaignDetail embedded />} />
}
