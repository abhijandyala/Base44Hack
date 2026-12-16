// Public creator profile, /creators/$creatorId (Phase 4 card 5). Anyone can open it;
// get_creator_profile decides what this viewer sees (public, or more for a brand the
// creator sent a video to). ?posting=<id> adds "Fit for this question".
import { useQuery } from '@tanstack/react-query'
import { Link, useParams, useSearch } from '@tanstack/react-router'
import { ArrowLeft, Pencil, UserX } from 'lucide-react'
import { api } from '@/lib/creatory/api'
import { EmptyState, ErrorState, Skeleton } from '../ui'
import CreatorProfileView from '../creator/CreatorProfileView'

export default function CreatorProfile() {
  const { creatorId } = useParams({ strict: false })
  const { posting } = useSearch({ strict: false })
  const q = useQuery({
    queryKey: ['creator-profile', creatorId, posting ?? null],
    queryFn: () => api.getCreatorProfile({ creator_id: creatorId, ...(posting ? { posting_id: posting } : {}) }),
    enabled: !!creatorId,
    retry: (n, err) => err?.code !== 'not_found' && err?.code !== 'invalid_input' && n < 2,
  })
  const back = posting ? { to: '/jobs/$postingId', params: { postingId: posting }, label: 'Back to the job' } : { to: '/marketplace', label: 'Open jobs' }
  return (
    <div className="space-y-4 px-5 py-6 sm:px-8 lg:px-12">
      <Link to={back.to} params={back.params} className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[16px] font-medium text-neutral-700 transition hover:bg-white/70 hover:text-neutral-950">
        <ArrowLeft className="size-4" aria-hidden /> {back.label}
      </Link>
      {q.isError ? (
        q.error?.code === 'not_found' || q.error?.code === 'invalid_input' ? (
          <EmptyState icon={UserX} title="This creator isn't here" />
        ) : (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        )
      ) : !q.data ? (
        <div className="space-y-4">
          <Skeleton className="h-[380px] rounded-card" />
          <Skeleton className="h-[520px] rounded-card" />
        </div>
      ) : (
        <CreatorProfileView
          data={q.data}
          heroActions={
            q.data.viewer === 'self' && (
              <Link to="/creator/profile" className="inline-flex h-11 items-center gap-2 rounded-full bg-[#1269C1] px-5 text-[16px] font-semibold text-white hover:bg-[#0f5aa6]">
                <Pencil className="size-4" aria-hidden /> Edit your profile
              </Link>
            )
          }
        />
      )}
    </div>
  )
}
