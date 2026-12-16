import { createFileRoute, useParams } from '@tanstack/react-router'
import JobWorkspace from '@/components/creatory/creator/JobWorkspace'
import Workspace, { useWorkspace, WorkspaceError, WorkspaceLoading } from '@/components/creatory/creator/Workspace'

export const Route = createFileRoute('/creator/jobs/$campaignId')({
  component: RouteComponent,
})

// The v1 job workspace. An id that isn't a v1 job is an old campaign link, which keeps
// opening the old workspace until Phase 6 retires it.
function RouteComponent() {
  const { campaignId } = useParams({ strict: false })
  const q = useWorkspace(campaignId)
  if (q.isPending) return <WorkspaceLoading />
  if (q.isError && ['not_found', 'invalid_input'].includes(q.error?.code)) return <JobWorkspace />
  if (q.isError) return <WorkspaceError error={q.error} onRetry={() => q.refetch()} />
  return <Workspace data={q.data} />
}
