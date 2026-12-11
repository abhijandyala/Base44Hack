import { createFileRoute } from '@tanstack/react-router'
import { RequireRole } from '@/components/creatory/shell'
import NewCampaignWizard from '@/components/creatory/brand/NewCampaignWizard'

// Full-screen flow (no sidebar).
export const Route = createFileRoute('/brand_/campaigns/new')({
  ssr: false,
  component: RouteComponent,
})

function RouteComponent() {
  return (
    <RequireRole role="brand" requireOnboarded={true}>
      <NewCampaignWizard />
    </RequireRole>
  )
}
