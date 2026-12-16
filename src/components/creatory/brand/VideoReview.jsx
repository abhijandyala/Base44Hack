import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

import { api } from '@/lib/creatory/api'
import { cn } from '@/lib/utils'
import { AppPage } from '../shell'
import { ErrorState, Skeleton } from '../ui'
import { VideoPreview } from '../VideoPreview'

const CARD = 'rounded-card border border-white/80 bg-white/90 shadow-sm'
const STATUS = { ready: 'Ready to pick', changes_requested: 'Change requested', approved: 'Approved', declined: 'Declined', not_picked: 'Not picked' }

// A brand watches one submitted video before picking (Phase 5 card 5). The ready-to-pick
// notification opens this. Picking, declining and change requests arrive in Phase 6.
export default function VideoReview() {
  const { submissionId } = useParams({ strict: false })
  const q = useQuery({
    queryKey: ['submission-preview', submissionId],
    queryFn: () => api.getSubmissionPreview({ submission_id: submissionId }),
    // The signed link lasts an hour; fetch a fresh one before it runs out.
    refetchInterval: 50 * 60 * 1000,
    retry: (n, err) => !['not_found', 'invalid_state'].includes(err?.code) && n < 2,
  })

  if (q.isPending) {
    return (
      <AppPage title="Video">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          <Skeleton className="h-[640px] rounded-card bg-white/70" />
          <Skeleton className="h-60 rounded-card bg-white/70" />
        </div>
      </AppPage>
    )
  }
  if (q.isError) {
    return (
      <AppPage title="Video">
        {q.error?.code === 'not_found' || q.error?.code === 'invalid_state' ? (
          <div className={cn(CARD, 'p-10 text-center text-[22px] font-medium text-neutral-950')}>{q.error.message}</div>
        ) : (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        )}
      </AppPage>
    )
  }

  const v = q.data
  return (
    <AppPage title={v.posting ? `“${v.posting.question_text}”` : 'Video'}>
      {v.posting && (
        <Link to="/brand/postings/$postingId" params={{ postingId: v.posting.id }} className="mb-4 inline-flex items-center gap-2 text-[16px] font-medium text-neutral-700 hover:text-neutral-950">
          <ArrowLeft className="size-4" aria-hidden /> Back to the posting
        </Link>
      )}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className={cn(CARD, 'p-6')}>
          <VideoPreview playback={v.playback} className="mx-auto max-w-[420px]" />
        </section>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <section className={cn(CARD, 'space-y-4 p-6')}>
            <div className="flex items-center gap-3">
              {v.creator?.photo_url ? <img src={v.creator.photo_url} alt="" className="size-12 rounded-full object-cover" /> : <span className="size-12 rounded-full bg-neutral-200" aria-hidden />}
              <p className="text-[22px] font-medium tracking-tight text-neutral-950">{v.creator?.first_name ?? 'A creator'}</p>
            </div>
            <p className="text-[18px] font-medium text-[#1269C1]">{STATUS[v.status] ?? v.status}</p>
            {v.human_needed && <p className="rounded-inner bg-amber-50 px-4 py-3 text-[17px] text-amber-800">Our automatic checks didn't cover everything. Watch it before you pick.</p>}
            {v.attempt > 1 && <p className="text-[17px] text-neutral-800">Take {v.attempt}</p>}
          </section>
        </aside>
      </div>
    </AppPage>
  )
}
