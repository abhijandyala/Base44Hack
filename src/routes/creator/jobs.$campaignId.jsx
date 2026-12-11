import { createFileRoute } from '@tanstack/react-router'
import JobWorkspace from '@/components/creatory/creator/JobWorkspace'

export const Route = createFileRoute('/creator/jobs/$campaignId')({
  component: RouteComponent,
})

function RouteComponent() {
  return <JobWorkspace />
}
