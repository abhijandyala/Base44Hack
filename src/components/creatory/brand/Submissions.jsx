// Brand › Submissions: three-pane video review (queue · 9:16 player · details + approve / request changes).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowDown, ArrowUp, BadgeCheck, Check, CheckCircle2, ChevronDown, ChevronUp, Clock, Film, Megaphone, MessageSquare, PenLine, Users } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { platformLabel, timeAgo } from '@/lib/creatory/format'
import { useSession } from '@/lib/creatory/session'
import { AppPage } from '@/components/creatory/shell'
import { Avatar, Button, Card, EmptyState, ErrorState, Pill, PlatformIcon, SegmentedControl, Skeleton, VerifiedBadge, VideoThumb, inputClass } from '@/components/creatory/ui'
import { SelectPill, TierBadge } from './talent/parts'

const TABS = [
  { value: 'in_review', label: 'In review' },
  { value: 'approved', label: 'Approved' },
  { value: 'changes_requested', label: 'Changes requested' },
]
const STATUS_PILL = {
  in_review: { tone: 'blue', label: 'In review' },
  approved: { tone: 'green', label: 'Approved' },
  changes_requested: { tone: 'orange', label: 'Changes requested' },
}
const TAB_EMPTY = {
  in_review: { icon: CheckCircle2, title: 'You’re all caught up', description: 'No videos are waiting for review. New ones land here as creators submit them.' },
  approved: { icon: BadgeCheck, title: 'No approved videos yet', description: 'Videos you approve are listed here.' },
  changes_requested: { icon: PenLine, title: 'No change requests', description: 'Videos you send back for changes wait here until the creator resubmits.' },
}

const PANE_H = 'lg:h-[calc(100dvh-245px)] lg:min-h-[540px]'

function isTyping(el) {
  return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.tagName === 'VIDEO' || el.isContentEditable)
}

export default function Submissions() {
  const { user } = useSession()
  const brandId = user?.brand_id
  const navigate = useNavigate()
  const qc = useQueryClient()
  const search = useSearch({ strict: false })
  const campaignId = search.campaign

  const [tab, setTab] = useState('in_review')
  const [sel, setSel] = useState({ id: null, index: 0 })
  const tileRefs = useRef(new Map())

  const campaignsQ = useQuery({
    queryKey: ['campaigns', { brand_id: brandId, only_marketplace: false }],
    queryFn: () => api.listCampaigns({ brand_id: brandId, only_marketplace: false }),
    enabled: !!brandId,
  })
  const key = ['submissions', { brand_id: brandId, campaign_id: campaignId }]
  const subsQ = useQuery({ queryKey: key, queryFn: () => api.listSubmissions({ brand_id: brandId, campaign_id: campaignId }), enabled: !!brandId })

  const all = subsQ.data?.submissions
  const counts = useMemo(() => Object.fromEntries(TABS.map((t) => [t.value, (all ?? []).filter((s) => s.status === t.value).length])), [all])
  const list = useMemo(() => (all ?? []).filter((s) => s.status === tab), [all, tab])
  const current = list.find((s) => s.id === sel.id) ?? list[Math.min(sel.index, list.length - 1)] ?? null
  const currentIndex = current ? list.indexOf(current) : -1

  const select = (s, index) => setSel({ id: s.id, index })
  const move = (delta) => {
    if (!list.length) return
    const next = Math.max(0, Math.min(list.length - 1, currentIndex + delta))
    setSel({ id: list[next].id, index: next })
  }
  const moveRef = useRef(move)
  moveRef.current = move

  // ↑ / ↓ (and k / j) move through the queue.
  useEffect(() => {
    const onKey = (e) => {
      if (isTyping(document.activeElement) || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'ArrowDown' || e.key === 'j') {
        e.preventDefault()
        moveRef.current(1)
      } else if (e.key === 'ArrowUp' || e.key === 'k') {
        e.preventDefault()
        moveRef.current(-1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (current) tileRefs.current.get(current.id)?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
  }, [current])

  const review = useMutation({
    mutationFn: ({ submission, action, feedback }) => api.reviewSubmission({ submission_id: submission.id, action, feedback }),
    onMutate: async ({ submission, action, feedback }) => {
      await qc.cancelQueries({ queryKey: key })
      const prev = qc.getQueryData(key)
      qc.setQueryData(
        key,
        (d) =>
          d && {
            ...d,
            submissions: d.submissions.map((s) => (s.id === submission.id ? { ...s, status: action === 'approve' ? 'approved' : 'changes_requested', feedback: feedback || s.feedback } : s)),
          },
      )
      return { prev }
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev)
      toast.error(err.message)
    },
    onSuccess: (_res, { submission, action }) => {
      const first = submission.creator?.name?.split(' ')[0] ?? 'The creator'
      if (action === 'approve') toast.success('Video approved', { description: `${first} will see it’s approved for “${submission.campaign?.title}”.` })
      else toast.success('Changes requested', { description: `${first} got your feedback and can upload a new version.` })
    },
    onSettled: () => qc.invalidateQueries(),
  })

  const campaigns = campaignsQ.data?.campaigns ?? []
  const currentCampaign = campaigns.find((c) => c.id === campaignId)
  const nothingAtAll = all && all.length === 0

  return (
    <AppPage title="Submissions" subtitle={currentCampaign ? currentCampaign.title : 'Watch the videos creators sent in, then approve them or ask for a quick fix.'}>
      <div className="flex flex-wrap items-center gap-3">
        <SelectPill
          label="Campaign"
          icon={Megaphone}
          className="w-full sm:w-60"
          value={campaignId ?? ''}
          onChange={(v) => navigate({ to: '/brand/submissions', search: { campaign: v || undefined } })}
          options={[{ value: '', label: 'All campaigns' }, ...campaigns.map((c) => ({ value: c.id, label: c.title }))]}
        />
        {!nothingAtAll && (
          <div className="max-w-full overflow-x-auto">
            <SegmentedControl options={TABS.map((t) => ({ ...t, count: all ? counts[t.value] : undefined }))} value={tab} onChange={setTab} />
          </div>
        )}
        {!nothingAtAll && (
          <p className="ml-auto hidden items-center gap-1.5 text-xs text-neutral-400 lg:flex">
            <kbd className="grid size-6 place-items-center rounded-lg border border-white/80 bg-white/70">
              <ArrowUp className="size-3" aria-hidden />
            </kbd>
            <kbd className="grid size-6 place-items-center rounded-lg border border-white/80 bg-white/70">
              <ArrowDown className="size-3" aria-hidden />
            </kbd>
            to move through the queue
          </p>
        )}
      </div>

      <div className="mt-5">
        {subsQ.isPending ? (
          <ReviewSkeleton />
        ) : subsQ.isError ? (
          <ErrorState error={subsQ.error} onRetry={subsQ.refetch} />
        ) : nothingAtAll ? (
          <Card>
            <EmptyState
              className="py-20"
              icon={Film}
              title="No videos to review"
              description="Once creators you accept upload their videos, they show up here for you to approve or send back."
              action={
                <Link to="/brand/applicants" search={campaignId ? { campaign: campaignId } : {}}>
                  <Button variant="dark" leftIcon={Users}>
                    Review applicants
                  </Button>
                </Link>
              }
            />
          </Card>
        ) : (
          <div className={cn('grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)_360px]', PANE_H)}>
            {/* Queue */}
            <Card as="section" aria-label="Video queue" className="min-h-0 overflow-hidden">
              {list.length === 0 ? (
                <EmptyState className="py-10" icon={TAB_EMPTY[tab].icon} title={TAB_EMPTY[tab].title} description={TAB_EMPTY[tab].description} />
              ) : (
                <ul className="grid auto-cols-[132px] grid-flow-col gap-x-2 gap-y-4 overflow-x-auto p-5 sm:p-6 lg:h-full lg:auto-cols-auto lg:grid-flow-row lg:grid-cols-2 lg:content-start lg:overflow-y-auto lg:overflow-x-hidden">
                  {list.map((s, i) => (
                    <li key={s.id}>
                      <QueueTile ref={(el) => (el ? tileRefs.current.set(s.id, el) : tileRefs.current.delete(s.id))} submission={s} active={current?.id === s.id} onClick={() => select(s, i)} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {/* Player */}
            <Card as="section" aria-label="Video player" className="flex min-h-0 flex-col overflow-hidden">
              {current ? (
                <>
                  <div className="flex items-center gap-3 border-b border-neutral-900/5 px-5 py-4 sm:px-6">
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate text-lg font-medium tracking-tight text-neutral-950">{current.caption || 'Untitled video'}</h2>
                      <p className="truncate text-xs text-neutral-500">
                        {current.creator?.name} · Revision #{current.revision} · {timeAgo(current.created_at)}
                      </p>
                    </div>
                    <Pill tone={STATUS_PILL[current.status].tone}>{STATUS_PILL[current.status].label}</Pill>
                  </div>
                  <div className="flex min-h-0 flex-1 items-center justify-center p-5 sm:p-6">
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={current.id}
                        initial={{ opacity: 0, scale: 0.98 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.98 }}
                        transition={{ duration: 0.18 }}
                        className="aspect-[9/16] h-[min(70vh,560px)] max-w-full lg:h-full"
                      >
                        <VideoThumb
                          seed={current.id}
                          src={current.video_url || undefined}
                          image={current.creator?.cover_url ?? undefined}
                          controls
                          className="h-full rounded-inner shadow-[0_18px_40px_-16px_rgba(40,30,80,0.35)]"
                        />
                      </motion.div>
                    </AnimatePresence>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-neutral-900/5 px-5 py-3 text-xs sm:px-6 text-neutral-500">
                    <span>{current.video_url ? 'Uploaded video' : 'Still from the creator (no video file attached)'}</span>
                    <span className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="Previous video"
                        disabled={currentIndex <= 0}
                        onClick={() => move(-1)}
                        className="grid size-9 place-items-center rounded-full border border-neutral-300/70 bg-white/70 hover:bg-white disabled:opacity-40"
                      >
                        <ChevronUp className="size-5" strokeWidth={1.7} aria-hidden />
                      </button>
                      <span className="w-14 text-center tabular-nums">
                        {currentIndex + 1} of {list.length}
                      </span>
                      <button
                        type="button"
                        aria-label="Next video"
                        disabled={currentIndex >= list.length - 1}
                        onClick={() => move(1)}
                        className="grid size-9 place-items-center rounded-full border border-neutral-300/70 bg-white/70 hover:bg-white disabled:opacity-40"
                      >
                        <ChevronDown className="size-5" strokeWidth={1.7} aria-hidden />
                      </button>
                    </span>
                  </div>
                </>
              ) : (
                <EmptyState className="my-auto" icon={Film} title="Nothing selected" description="Pick a video from the queue to watch it here." />
              )}
            </Card>

            {/* Details */}
            <Card as="section" aria-label="Submission details" className="flex min-h-0 flex-col overflow-hidden">
              {current ? <Details key={current.id} submission={current} review={review} /> : <div className="p-5 text-sm text-neutral-400 sm:p-6">No video selected.</div>}
            </Card>
          </div>
        )}
      </div>
    </AppPage>
  )
}

function QueueTile({ submission: s, active, onClick, ref }) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-current={active ? 'true' : undefined}
      className="group block w-full rounded-inner text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-neutral-950/15"
    >
      <span className={cn('block overflow-hidden rounded-inner transition', active ? 'ring-2 ring-neutral-950 ring-offset-2 ring-offset-white/70' : 'group-hover:opacity-90')}>
        <VideoThumb seed={s.id} image={s.creator?.cover_url ?? undefined} variant={s.revision > 1 ? 'zoom' : undefined} className="rounded-none" />
      </span>
      <span className="block space-y-0.5 px-1 pt-2">
        <span className="block truncate text-[13px] font-medium text-neutral-950">{s.creator?.name}</span>
        <span className="block truncate text-[11px] text-neutral-500">{s.campaign?.title}</span>
        <span className="flex items-center justify-between gap-1 text-[11px] text-neutral-400">
          <span className={cn('size-1.5 shrink-0 rounded-full', s.status === 'approved' ? 'bg-green-500' : s.status === 'changes_requested' ? 'bg-amber-500' : 'bg-neutral-400')} aria-hidden />
          <span className="sr-only">{STATUS_PILL[s.status].label}</span>
          <span className="ml-auto truncate">{timeAgo(s.created_at)}</span>
        </span>
      </span>
    </button>
  )
}

function Details({ submission: s, review }) {
  const [asking, setAsking] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')
  const textRef = useRef(null)
  const c = s.creator
  const pending = review.isPending && review.variables?.submission.id === s.id

  useEffect(() => {
    if (asking) textRef.current?.focus()
  }, [asking])

  const sendFeedback = (e) => {
    e.preventDefault()
    if (!feedback.trim()) {
      setError('Tell the creator what to change.')
      textRef.current?.focus()
      return
    }
    review.mutate({ submission: s, action: 'request_changes', feedback: feedback.trim() }, { onError: (err) => setError(err.field_errors?.feedback ?? '') })
  }

  return (
    <>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
        {c && (
          <div className="flex items-center gap-3">
            <Avatar name={c.name} color={c.avatar_color} src={c.avatar_url} size={44} platforms={c.platforms.map((p) => p.platform)} />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5">
                <Link to="/creators/$creatorId" params={{ creatorId: c.id }} className="truncate text-lg font-medium tracking-tight text-neutral-950 hover:underline">
                  {c.name}
                </Link>
                {c.is_verified && <VerifiedBadge size={16} />}
                <TierBadge tier={c.tier} />
              </p>
              <p className="truncate text-xs text-neutral-500">
                @{c.handle} · {c.location}
              </p>
            </div>
            <Link
              to="/brand/messages"
              search={{ creator: c.id }}
              aria-label={`Message ${c.name}`}
              title="Message"
              className="grid size-10 shrink-0 place-items-center rounded-full bg-neutral-950 text-white transition hover:bg-neutral-800"
            >
              <MessageSquare className="size-5" strokeWidth={1.7} aria-hidden />
            </Link>
          </div>
        )}

        <dl className="divide-y divide-neutral-900/5 text-sm [&>div]:py-3 first:[&>div]:pt-0">
          <div>
            <dt className="text-xs font-medium text-neutral-500">Campaign</dt>
            <dd className="mt-0.5">
              {s.campaign?.id ? (
                <Link to="/brand/campaigns/$campaignId" params={{ campaignId: s.campaign.id }} className="font-medium text-neutral-900 hover:underline">
                  {s.campaign.title}
                </Link>
              ) : (
                '—'
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-neutral-500">Caption</dt>
            <dd className="mt-0.5 whitespace-pre-wrap text-neutral-800">{s.caption || <span className="text-neutral-400">No caption</span>}</dd>
          </div>
          <div className="flex gap-6">
            <div>
              <dt className="text-xs font-medium text-neutral-500">Revision</dt>
              <dd className="mt-0.5 font-medium text-neutral-900">#{s.revision}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-neutral-500">Submitted</dt>
              <dd className="mt-0.5 flex items-center gap-1 font-medium text-neutral-900">
                <Clock className="size-3.5 text-neutral-400" aria-hidden />
                {timeAgo(s.created_at)}
              </dd>
            </div>
            {s.platform && (
              <div>
                <dt className="text-xs font-medium text-neutral-500">Platform</dt>
                <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-neutral-900">
                  <PlatformIcon platform={s.platform} size={22} />
                  {platformLabel(s.platform)}
                </dd>
              </div>
            )}
          </div>
        </dl>

        {s.feedback && (
          <div className="border-l-2 border-amber-400 pl-3">
            <p className="text-xs font-medium text-amber-700">{s.status === 'approved' ? 'Your note' : 'Previous feedback'}</p>
            <p className="mt-1 text-sm text-neutral-800">{s.feedback}</p>
          </div>
        )}
      </div>

      <div className="border-t border-neutral-900/5 p-5 sm:p-6">
        {s.status === 'in_review' ? (
          <AnimatePresence mode="wait" initial={false}>
            {asking ? (
              <motion.form
                key="ask"
                onSubmit={sendFeedback}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={{ duration: 0.18 }}
                className="space-y-2"
              >
                <label htmlFor={`fb-${s.id}`} className="block text-sm font-medium text-neutral-900">
                  What should they change? <span className="text-red-500">*</span>
                </label>
                <textarea
                  id={`fb-${s.id}`}
                  ref={textRef}
                  rows={4}
                  value={feedback}
                  onChange={(e) => {
                    setFeedback(e.target.value)
                    if (error) setError('')
                  }}
                  onKeyDown={(e) => e.key === 'Escape' && setAsking(false)}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? `fb-err-${s.id}` : undefined}
                  aria-required="true"
                  placeholder="e.g. Show the product in the first 3 seconds and mention the free shipping."
                  className={cn(inputClass, 'resize-none rounded-inner')}
                />
                {error && (
                  <p id={`fb-err-${s.id}`} className="text-xs font-medium text-red-600">
                    {error}
                  </p>
                )}
                <div className="flex gap-2">
                  <Button variant="outline" className="flex-1" onClick={() => setAsking(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="black" className="flex-1" loading={pending}>
                    Send feedback
                  </Button>
                </div>
              </motion.form>
            ) : (
              <motion.div key="actions" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="flex gap-2">
                <Button variant="outline" className="flex-1 whitespace-nowrap px-3" leftIcon={PenLine} disabled={pending} onClick={() => setAsking(true)}>
                  Request changes
                </Button>
                <Button variant="black" className="flex-1 whitespace-nowrap px-3" leftIcon={Check} loading={pending} onClick={() => review.mutate({ submission: s, action: 'approve' })}>
                  Approve
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
        ) : s.status === 'approved' ? (
          <p className="flex items-center gap-3 text-sm font-medium text-neutral-800">
            <CheckCircle2 className="size-6 shrink-0 text-neutral-900" strokeWidth={1.7} aria-hidden />
            Approved. Nothing else to do here.
          </p>
        ) : (
          <p className="flex items-center gap-3 text-sm font-medium text-neutral-800">
            <Clock className="size-6 shrink-0 text-neutral-900" strokeWidth={1.7} aria-hidden />
            Waiting for the creator to upload a new version.
          </p>
        )}
      </div>
    </>
  )
}

function ReviewSkeleton() {
  return (
    <div className={cn('grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)_360px]', PANE_H)} aria-hidden>
      <Card className="hidden grid-cols-2 content-start gap-x-2 gap-y-4 p-5 sm:p-6 lg:grid">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i}>
            <Skeleton className="aspect-[9/16] rounded-inner" />
            <div className="space-y-1.5 px-1 pt-2">
              <Skeleton className="h-3 w-3/4 rounded" />
              <Skeleton className="h-2.5 w-1/2 rounded" />
            </div>
          </div>
        ))}
      </Card>
      <Card className="flex flex-col items-center gap-4 p-5 sm:p-6">
        <div className="flex w-full gap-3">
          <Skeleton className="h-8 flex-1 rounded-full" />
          <Skeleton className="h-8 w-24 rounded-full" />
        </div>
        <Skeleton className="aspect-[9/16] h-[420px] max-w-full flex-1 rounded-inner lg:h-auto" />
      </Card>
      <Card className="hidden space-y-5 p-5 sm:p-6 lg:block">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex gap-3">
            <Skeleton className="size-6 rounded-md" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3 w-1/2 rounded" />
              <Skeleton className="h-3 w-full rounded" />
              <Skeleton className="h-3 w-2/3 rounded" />
            </div>
          </div>
        ))}
      </Card>
    </div>
  )
}
