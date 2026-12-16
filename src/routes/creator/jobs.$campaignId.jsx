import { createFileRoute, Navigate, useParams } from '@tanstack/react-router'
import Workspace, { useWorkspace, WorkspaceError, WorkspaceLoading } from '@/components/creatory/creator/Workspace'

export const Route = createFileRoute('/creator/jobs/$campaignId')({
  component: RouteComponent,
})

// The v1 job workspace. An id that isn't a v1 job is an old campaign link (retired in
// Phase 6), which goes to My jobs.
function RouteComponent() {
  const { campaignId } = useParams({ strict: false })
  const q = useWorkspace(campaignId)
  if (q.isPending) return <WorkspaceLoading />
  if (q.isError && ['not_found', 'invalid_input'].includes(q.error?.code)) return <Navigate to="/creator/jobs" replace />
  if (q.isError) return <WorkspaceError error={q.error} onRetry={() => q.refetch()} />
  return <Workspace data={q.data} />
}
