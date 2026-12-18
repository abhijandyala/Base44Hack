// A published posting's videos by stage (Phase 6 card 1): Pending → Ready to pick →
// Approved, plus Didn't pass and Not picked. Opens on Ready to pick. Every card shows the
// watermarked preview, the creator and their fit for this question.
// UI rules: full width, only main text and visuals, card rule.
import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { BadgeCheck, Clock, ShieldAlert, UserRound } from 'lucide-react'
import { useState } from 'react'

import { ATTRIBUTE_LABELS, attributeValue } from '@/lib/creatory/attributes'
import { api } from '@/lib/creatory/api'
import { cn } from '@/lib/utils'
import { AppPage } from '../shell'
import { Button, ErrorState, Skeleton } from '../ui'
import { VideoPreview } from '../VideoPreview'
import AnswerActions from './AnswerActions'
import PostingCountdown from './PostingCountdown'

const CARD = 'rounded-card border border-white/80 bg-white/90 shadow-sm'
export const STAGE_TABS = [
  { value: 'checking', label: 'Pending', empty: 'Nothing is being checked right now.' },
  { value: 'ready', label: 'Ready to pick', empty: 'No videos are ready to pick yet.' },
  { value: 'approved', label: 'Approved', empty: "You haven't approved a video yet." },
  { value: 'failed_check', label: "Didn't pass", empty: 'No video has failed the checks.' },
  { value: 'not_picked', label: 'Not picked', empty: 'Nothing here.' },
]
const STATUS_LINE = { processing: 'Being checked', checking: 'Being checked', changes_requested: 'Waiting on their change', declined: 'Declined', not_picked: 'Not picked' }

function monthsLabel(m) {
  if (m == null) return null
  if (m < 1) return 'new'
  if (m < 12) return `${m} mo`
  const y = Math.floor(m / 12)
  return `${y} yr${y > 1 ? 's' : ''}`
}

// "Owns M · 1 yr · Height 6'5"": what they own, then each detail the brand asked about
// that the creator shares. Hidden details are left out, never guessed.
export function fitLine(fit) {
  if (!fit) return null
  const parts = [fit.owns ? ['Owns', fit.item?.variant_label].filter(Boolean).join(' ') : "Doesn't list this item"]
  if (fit.owns && fit.item?.months_owned != null) parts.push(monthsLabel(fit.item.months_owned))
  for (const r of fit.rules ?? []) {
    if (['size_owned', 'months_owned'].includes(r.attribute) || r.value == null) continue
    parts.push(`${ATTRIBUTE_LABELS[r.attribute] ?? r.attribute.replace(/_/g, ' ')} ${attributeValue(r.attribute, r.value)}`)
  }
  return parts.join(' · ')
}

export default function PostingVideos({ posting, actions }) {
  const [stage, setStage] = useState('ready')
  const q = useInfiniteQuery({
    queryKey: ['posting-submissions', posting.id, stage],
    queryFn: ({ pageParam }) => api.listPostingSubmissions({ posting_id: posting.id, stage, ...(pageParam ? { cursor: pageParam } : {}) }),
    initialPageParam: null,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    refetchInterval: stage === 'checking' ? 10_000 : false,
  })
  const first = q.data?.pages?.[0]
  const counts = first?.counts ?? {}
  const items = q.data?.pages.flatMap((p) => p.items) ?? []
  const tab = STAGE_TABS.find((t) => t.value === stage)

  return (
    <AppPage title={posting.question_text ? `“${posting.question_text}”` : 'Posting'} actions={actions}>
      <div className="space-y-4 pb-10">
        <PostingCountdown posting={first?.posting ? { ...posting, ...first.posting } : posting} />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div role="tablist" aria-label="Video stage" className="flex flex-wrap gap-2">
            {STAGE_TABS.map((t) => {
              const active = t.value === stage
              return (
                <button
                  key={t.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStage(t.value)}
                  className={cn('inline-flex h-11 items-center gap-2 rounded-full border px-5 text-[16px] font-medium transition', active ? 'border-neutral-950 bg-neutral-950 text-white' : 'border-neutral-300/70 bg-white/70 text-neutral-800 hover:bg-white')}
                >
                  {t.label}
                  <span className={cn('rounded-full px-2 text-[15px]', active ? 'bg-white/20' : 'bg-neutral-900/5')}>{counts[t.value] ?? '·'}</span>
                </button>
              )
            })}
          </div>
          <p className="text-[17px] text-neutral-800">
            {posting.approved_count ?? 0} of {posting.answers_wanted ?? 1} picked
          </p>
        </div>

        {q.isPending ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-[520px] rounded-card bg-white/70" />)}
          </div>
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : items.length === 0 ? (
          <div className={cn(CARD, 'grid place-items-center p-12 text-center text-[22px] font-medium text-neutral-950')}>{tab.empty}</div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {items.map((s) => <VideoCard key={s.id} s={s} postingId={posting.id} />)}
            </div>
            {q.hasNextPage && (
              <div className="flex justify-center">
                <Button variant="outline" loading={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>Show more</Button>
              </div>
            )}
          </>
        )}
      </div>
    </AppPage>
  )
}

function VideoCard({ s, postingId }) {
  const line = fitLine(s.creator.fit)
  const watch = ['ready', 'approved', 'declined', 'not_picked', 'changes_requested'].includes(s.status)
  return (
    <article className={cn(CARD, 'flex flex-col gap-4 p-4')}>
      {s.playback ? (
        <VideoPreview playback={s.playback} />
      ) : (
        <div className="grid aspect-[9/16] w-full place-items-center rounded-inner bg-neutral-100 text-neutral-500">
          <span className="flex items-center gap-2 text-[17px] font-medium">
            <Clock className="size-5" aria-hidden /> {STATUS_LINE[s.status] ?? (s.status === 'failed_check' ? "Didn't pass" : 'No video')}
          </span>
        </div>
      )}
      <div className="flex items-center gap-3">
        {s.creator.photo_url ? <img src={s.creator.photo_url} alt="" className="size-11 rounded-full object-cover" /> : <span className="grid size-11 place-items-center rounded-full bg-neutral-100 text-neutral-500"><UserRound className="size-5" aria-hidden /></span>}
        <p className="min-w-0 flex-1 truncate text-[19px] font-medium tracking-tight text-neutral-950">{s.creator.first_name}</p>
        {s.creator.fit?.proof === 'verified' && <BadgeCheck className="size-5 shrink-0 text-[#1269C1]" aria-label="Proof verified" />}
      </div>
      {line && <p className="text-[17px] leading-snug text-neutral-800">{line}</p>}
      {s.creatory_checking ? (
        <p className="flex items-center gap-2 rounded-inner bg-amber-50 px-4 py-3 text-[17px] text-amber-800">
          <ShieldAlert className="size-5 shrink-0" aria-hidden /> Creatory is checking this video
        </p>
      ) : (
        s.human_needed && <p className="rounded-inner bg-amber-50 px-4 py-3 text-[17px] text-amber-800">Check this yourself</p>
      )}
      {(s.problems ?? []).map((p) => <p key={p} className="text-[17px] text-neutral-800">{p}</p>)}
      {STATUS_LINE[s.status] && s.playback && <p className="text-[17px] font-medium text-neutral-800">{STATUS_LINE[s.status]}</p>}
      {s.answer && <AnswerActions answer={s.answer} postingId={postingId} />}
      {watch && (
        <Link to="/brand/videos/$submissionId" params={{ submissionId: s.id }} className="mt-auto">
          <Button variant={s.status === 'ready' && !s.creatory_checking ? 'primary' : 'outline'} className="w-full">{s.status === 'ready' && !s.creatory_checking ? 'Review' : 'Watch'}</Button>
        </Link>
      )}
    </article>
  )
}
