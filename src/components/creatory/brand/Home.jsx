// Brand dashboard Home: photo hero for the top campaign, latest approved video, stat cards,
// Get started (until done), performance chart, new submissions, messages, needs attention, activity.
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Bell, CalendarDays, Check, CheckCheck, ChevronRight, Eye, Film, Megaphone, MessageSquare, Play, PlusCircle, ShieldCheck, UserPlus, Users, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { CONTENT_TYPE_LABELS, formatCompact, formatDate, platformLabel, rateLabel, timeAgo } from '@/lib/creatory/format'
import { useSession } from '@/lib/creatory/session'
import { AppPage } from '@/components/creatory/shell'
import { Avatar, Button, CoverImage, ErrorState, Modal, ProgressBar, Skeleton, VerifiedBadge, VideoThumb } from '@/components/creatory/ui'
import { FadeIn, halfDelta, IconDot, MetricsChart, MetricTile, MiniEmpty, PANEL, rangeLabel, RowsSkeleton, ViewAllLink, WidgetCard } from './core/widgets'

const CHART_METRICS = [
  { key: 'views', label: 'Views', color: '#2563EB' },
  { key: 'engagement', label: 'Engagement', color: '#171717' },
]

// Outline pill on photos (reference tags).
const PHOTO_PILL = 'inline-flex items-center gap-1.5 rounded-full border border-white/50 px-3 py-1 text-xs font-medium text-white backdrop-blur'
const PHOTO_ROUND = 'grid size-10 place-items-center rounded-full border border-white/40 bg-white/25 text-white backdrop-blur transition hover:bg-white/40 disabled:opacity-40'

export default function BrandHome() {
  const { user } = useSession()
  const brand_id = user.brand_id
  const dashboard = useQuery({ queryKey: ['dashboard', { brand_id }], queryFn: () => api.getBrandDashboard({ brand_id }), enabled: !!brand_id })
  const brand = useQuery({ queryKey: ['brand', { brand_id }], queryFn: () => api.getBrand({ brand_id }), enabled: !!brand_id })
  const firstName = user.name?.split(' ')[0]

  return (
    <AppPage
      title={firstName ? `Welcome back, ${firstName}` : 'Welcome back'}
      subtitle="Your creator videos at a glance, plus what needs you next."
      actions={
        <Link to="/brand/campaigns/new" className="hidden sm:block">
          <Button variant="primary" leftIcon={PlusCircle}>
            New campaign
          </Button>
        </Link>
      }
    >
      <div className="space-y-4">
        {brand.data && !brand.data.brand.is_verified && <VerifyBanner brand={brand.data.brand} />}
        {dashboard.isError ? (
          <ErrorState error={dashboard.error} onRetry={() => dashboard.refetch()} />
        ) : (
          <>
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
              <div className="grid min-w-0 gap-4 lg:grid-cols-2">
                <FeaturedCampaign brand_id={brand_id} />
                <LatestVideo brand_id={brand_id} />
              </div>
              <TopStats dashboard={dashboard} />
            </div>
            <GetStarted dashboard={dashboard} />
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
              <div className="min-w-0 space-y-4">
                <MetricsChart
                  title="Performance"
                  sub={dashboard.isLoading ? 'Loading…' : rangeLabel(dashboard.data.series)}
                  actions={<ViewAllLink to="/brand/analytics" />}
                  data={dashboard.data?.series ?? []}
                  metrics={CHART_METRICS}
                  loading={dashboard.isLoading}
                  height={260}
                />
                <div className="grid gap-4 lg:grid-cols-2">
                  <NewSubmissions brand_id={brand_id} />
                  <MessagesWidget brand_id={brand_id} />
                </div>
              </div>
              <aside className="space-y-4 xl:sticky xl:top-4 xl:self-start">
                <NeedsAttention dashboard={dashboard} brand_id={brand_id} />
                <RecentActivity dashboard={dashboard} />
              </aside>
            </div>
          </>
        )}
      </div>
    </AppPage>
  )
}

// ---------- Verify banner (info only, no KYC flow) ----------
function VerifyBanner({ brand }) {
  const key = `creatory.verify_dismissed.${brand.id}`
  const [hidden, setHidden] = useState(true)
  const [open, setOpen] = useState(false)
  useEffect(() => setHidden(localStorage.getItem(key) === '1'), [key])
  const dismiss = () => {
    localStorage.setItem(key, '1')
    setHidden(true)
  }
  return (
    <>
      <AnimatePresence>
        {!hidden && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className={cn(PANEL, 'flex flex-wrap items-center gap-3 p-5 sm:p-6')}>
            <IconDot icon={ShieldCheck} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-neutral-950">Verify your brand</p>
              <p className="text-xs text-neutral-500">A verified badge helps creators trust your campaigns and apply faster.</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
              Verify brand
            </Button>
            <button type="button" onClick={dismiss} aria-label="Dismiss" className="grid size-9 place-items-center rounded-full text-neutral-500 hover:bg-white/70 hover:text-neutral-900">
              <X className="size-5" strokeWidth={1.7} aria-hidden />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Brand verification is coming soon"
        description={`We'll add a quick way to verify ${brand.name} shortly.`}
        footer={
          <Button variant="outline" onClick={() => setOpen(false)}>
            Got it
          </Button>
        }
      >
        <div className="flex items-start gap-3 text-sm text-neutral-600">
          <VerifiedBadge size={20} className="mt-0.5" />
          <p>Verified brands get a blue check on every listing. Until then, your campaigns stay live and creators can still apply — they'll just see an “Unverified brand” tag.</p>
        </div>
      </Modal>
    </>
  )
}

// ---------- Photo hero: top active campaign ----------
function FeaturedCampaign({ brand_id, className }) {
  const q = useQuery({ queryKey: ['campaigns', { brand_id, only_marketplace: false }], queryFn: () => api.listCampaigns({ brand_id, only_marketplace: false }), enabled: !!brand_id })
  const items = (q.data?.campaigns ?? []).filter((c) => c.status === 'active').sort((a, b) => (b.applicants_count ?? 0) - (a.applicants_count ?? 0))
  const [idx, setIdx] = useState(0)
  const c = items[idx % Math.max(1, items.length)]
  const tileClass = cn('relative isolate min-h-[420px] overflow-hidden rounded-card bg-neutral-900 text-white shadow-[0_18px_40px_-18px_rgba(40,30,80,0.45)] lg:min-h-[470px]', className)

  if (q.isLoading) return <Skeleton className={cn('min-h-[420px] rounded-card bg-white/70 lg:min-h-[470px]', className)} />
  if (q.isError) return <div className={cn(PANEL, 'p-5 sm:p-6', className)}><ErrorState error={q.error} onRetry={() => q.refetch()} /></div>
  if (!c) {
    return (
      <section className={cn(tileClass, 'bg-gradient-to-br from-neutral-800 to-neutral-950')}>
        <div className="relative flex h-full min-h-[inherit] flex-col p-6">
          <p className="text-[15px] font-medium text-white/80">Your campaigns</p>
          <h2 className="mt-4 max-w-[14ch] text-[36px] font-medium leading-[1.05] tracking-tight">Get your first creator videos</h2>
          <p className="mt-3 max-w-xs text-sm text-white/70">Post a short brief and creators apply from the marketplace. Most videos cost $10–$40.</p>
          <div className="mt-auto">
            <Link to="/brand/campaigns/new">
              <Button variant="soft" leftIcon={PlusCircle}>
                New campaign
              </Button>
            </Link>
          </div>
        </div>
      </section>
    )
  }

  const tags = [...c.platforms.map(platformLabel), ...(c.categories ?? [])].slice(0, 4)
  const step = (d) => setIdx((i) => (i + d + items.length) % items.length)
  return (
    <section className={tileClass} aria-roledescription="carousel" aria-label="Active campaigns">
      <AnimatePresence initial={false}>
        <motion.div key={c.id} className="absolute inset-0 -z-10" initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.45, ease: 'easeOut' }}>
          <CoverImage seed={c.cover_seed ?? c.id} image={c.cover_url} className="size-full" />
          <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/10 to-black/65" />
        </motion.div>
      </AnimatePresence>
      <div className="flex h-full min-h-[inherit] flex-col p-6">
        <div className="flex items-start justify-between gap-3">
          <p className="text-[15px] font-medium text-white/90">Top campaign</p>
          <ViewAllLink to="/brand/campaigns" />
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={c.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }}>
            <h2 className="mt-4 max-w-[16ch] text-[32px] font-medium leading-[1.05] tracking-tight drop-shadow-sm sm:text-[38px]">
              <Link to="/brand/campaigns/$campaignId" params={{ campaignId: c.id }} className="outline-none hover:underline focus-visible:underline">
                {c.title}
              </Link>
            </h2>
            <p className="mt-2 text-sm text-white/80">
              {rateLabel(c.rate)} · {CONTENT_TYPE_LABELS[c.content_type] ?? 'Campaign'}
            </p>
          </motion.div>
        </AnimatePresence>
        <div className="mt-auto space-y-3 pt-6">
          <Link to="/brand/applicants" search={{ campaign: c.id }} className="inline-flex items-center gap-1.5 rounded-full border border-white/40 bg-black/25 px-3 py-1.5 text-sm font-medium backdrop-blur transition hover:bg-black/40" aria-label={`${c.applicants_count ?? 0} applicants waiting`}>
            {c.applicants_count ?? 0}
            <Users className="size-4" aria-hidden />
            <span className="text-white/75">applicants</span>
          </Link>
          <div className="flex items-end justify-between gap-3">
            <ul className="flex flex-wrap gap-1.5" aria-label="Platforms and categories">
              {tags.map((t) => (
                <li key={t} className={PHOTO_PILL}>
                  {t}
                </li>
              ))}
            </ul>
            {items.length > 1 && (
              <div className="flex shrink-0 gap-2">
                <button type="button" aria-label="Previous campaign" onClick={() => step(-1)} className={PHOTO_ROUND}>
                  <ArrowLeft className="size-5" strokeWidth={1.7} aria-hidden />
                </button>
                <button type="button" aria-label="Next campaign" onClick={() => step(1)} className={PHOTO_ROUND}>
                  <ArrowRight className="size-5" strokeWidth={1.7} aria-hidden />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

// ---------- Latest approved video (photo tile inside a glass panel) ----------
function LatestVideo({ brand_id, className }) {
  const q = useQuery({ queryKey: ['submissions', { brand_id, status: 'approved' }], queryFn: () => api.listSubmissions({ brand_id, status: 'approved' }) })
  const items = q.data?.submissions.slice(0, 6) ?? []
  const [idx, setIdx] = useState(0)
  const s = items[idx % Math.max(1, items.length)]
  const step = (d) => setIdx((i) => (i + d + items.length) % items.length)
  const image = s?.creator?.videos?.[0]?.thumbnail_url ?? s?.creator?.cover_url

  return (
    <section className={cn(PANEL, 'flex min-h-[420px] flex-col p-3 lg:min-h-[470px]', className)}>
      <header className="flex items-start justify-between gap-3 px-3 pt-3">
        <h3 className="text-lg font-medium leading-tight tracking-tight text-neutral-950">Latest video</h3>
        <ViewAllLink to="/brand/submissions" />
      </header>
      {q.isLoading ? (
        <div className="flex flex-1 flex-col gap-3 p-3">
          <Skeleton className="h-6 w-24 rounded-full bg-white/80" />
          <Skeleton className="h-7 w-3/4 rounded-md bg-white/80" />
          <Skeleton className="min-h-[200px] flex-1 rounded-inner bg-white/80" />
        </div>
      ) : q.isError ? (
        <div className="p-3">
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </div>
      ) : !s ? (
        <MiniEmpty icon={Film} title="No approved videos yet" description="Approve a creator’s video and it shows up here." className="flex-1" />
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={s.id} className="flex flex-1 flex-col" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
            <div className="px-3 pb-4 pt-3">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/80 bg-white/70 px-2.5 py-1 text-xs text-neutral-600">
                <CalendarDays className="size-3.5" aria-hidden />
                <span className="h-3 w-px bg-neutral-300" aria-hidden />
                {formatDate(s.created_at)}
              </span>
              <p className="mt-3 line-clamp-2 text-xl font-medium leading-snug tracking-tight text-neutral-950">{s.caption || s.campaign?.title}</p>
            </div>
            <div className="relative min-h-[200px] flex-1 overflow-hidden rounded-inner bg-neutral-900">
              {image ? <img src={image} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" /> : <VideoThumb seed={s.id} className="absolute inset-0 h-full rounded-none" />}
              <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
              <Link to="/brand/submissions" search={{ campaign: s.campaign_id }} aria-label={`Open video from ${s.creator?.name}`} className="absolute left-1/2 top-1/2 grid size-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/40 bg-white/25 backdrop-blur transition hover:scale-105 hover:bg-white/40">
                <Play className="size-5 fill-white text-white" aria-hidden />
              </Link>
              <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2">
                <span className={PHOTO_PILL}>
                  {s.creator?.name}
                  {s.creator?.is_verified && <VerifiedBadge size={14} />}
                </span>
                {items.length > 1 && (
                  <div className="flex shrink-0 gap-2">
                    <button type="button" aria-label="Previous video" onClick={() => step(-1)} className={PHOTO_ROUND}>
                      <ArrowLeft className="size-5" strokeWidth={1.7} aria-hidden />
                    </button>
                    <button type="button" aria-label="Next video" onClick={() => step(1)} className={PHOTO_ROUND}>
                      <ArrowRight className="size-5" strokeWidth={1.7} aria-hidden />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      )}
    </section>
  )
}

// ---------- Stat cards ----------
function TopStats({ dashboard, className }) {
  const loading = dashboard.isLoading
  const d = dashboard.data
  const stats = [
    { icon: Eye, label: 'Views', value: formatCompact(d?.totals.views), delta: halfDelta(d?.series, 'views') },
    { icon: Film, label: 'Approved videos', value: d?.totals.approved_videos },
    { icon: Users, label: 'Creators', value: d?.totals.creators },
  ]
  return (
    <div className={cn('grid gap-4 sm:grid-cols-3 xl:grid-cols-1 xl:grid-rows-3', className)}>
      {stats.map((s, i) => (
        <FadeIn key={s.label} delay={loading ? 0 : i * 0.05} className="h-full">
          <MetricTile {...s} loading={loading} className="h-full" />
        </FadeIn>
      ))}
    </div>
  )
}

// ---------- Get started checklist (hidden once complete) ----------
function GetStarted({ dashboard }) {
  if (dashboard.isLoading) return null
  const checklist = dashboard.data.checklist
  const done = checklist.filter((s) => s.done).length
  const currentIdx = checklist.findIndex((s) => !s.done)
  if (currentIdx === -1) return null

  return (
    <FadeIn>
      <section aria-labelledby="get-started" className={cn(PANEL, 'p-5 sm:p-6')}>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 id="get-started" className="text-lg font-medium tracking-tight text-neutral-950">
              Get started
            </h3>
            <p className="text-xs text-neutral-500">
              {done} of {checklist.length} complete
            </p>
          </div>
          <ProgressBar value={done} max={checklist.length} className="max-w-xs" />
        </div>
        <ol className="divide-y divide-neutral-900/5">
          {checklist.map((step, i) => (
            <ChecklistRow key={step.key} step={step} index={i} current={i === currentIdx} />
          ))}
        </ol>
      </section>
    </FadeIn>
  )
}

function ChecklistRow({ step, index, current }) {
  return (
    <motion.li initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.04 }}>
      <Link to={step.href} aria-current={current ? 'step' : undefined} className="group -mx-2 flex items-center gap-4 rounded-inner px-2 py-3 transition hover:bg-white/60">
        <span
          className={cn(
            'grid size-9 shrink-0 place-items-center rounded-thumb text-sm font-medium',
            step.done && 'border border-neutral-300 text-neutral-900',
            current && 'bg-neutral-950 text-white',
            !step.done && !current && 'border border-neutral-300 text-neutral-500',
          )}
        >
          {step.done ? <Check className="size-4" strokeWidth={3} aria-hidden /> : index + 1}
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn('block text-[15px] font-medium', step.done ? 'text-neutral-400 line-through' : 'text-neutral-950')}>{step.title}</span>
          <span className="block text-[13px] text-neutral-500">{step.description}</span>
        </span>
        {step.done && <span className="sr-only">Done</span>}
        {current ? (
          <span className="inline-flex h-9 shrink-0 items-center rounded-full bg-blue-600 px-4 text-sm font-medium text-white transition group-hover:bg-blue-700">Continue</span>
        ) : (
          <ChevronRight className="size-4 text-neutral-400 opacity-0 transition group-hover:opacity-100" aria-hidden />
        )}
      </Link>
    </motion.li>
  )
}

// ---------- New submissions ----------
function NewSubmissions({ brand_id }) {
  const q = useQuery({ queryKey: ['submissions', { brand_id, status: 'in_review' }], queryFn: () => api.listSubmissions({ brand_id, status: 'in_review' }) })
  const items = q.data?.submissions.slice(0, 4) ?? []
  return (
    <WidgetCard title="New submissions" sub="Waiting for your review" action={<ViewAllLink to="/brand/submissions" />}>
      {q.isLoading ? (
        <RowsSkeleton rows={3} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : items.length === 0 ? (
        <MiniEmpty icon={CheckCheck} title="No submissions waiting" description="New creator videos will appear here." />
      ) : (
        <FadeIn>
          <ul>
            {items.map((s) => (
              <li key={s.id}>
                <Link to="/brand/submissions" search={{ campaign: s.campaign_id }} className="-mx-2 flex items-center gap-3 rounded-inner px-2 py-3 transition hover:bg-white/60">
                  <div className="w-11 shrink-0">
                    <VideoThumb seed={s.id} image={s.creator?.cover_url} aspect="3/4" className="rounded-thumb" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-neutral-950">{s.creator?.name}</p>
                    <p className="truncate text-xs text-neutral-500">{s.campaign?.title}</p>
                  </div>
                  <span className="shrink-0 text-xs text-neutral-500">{timeAgo(s.created_at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </FadeIn>
      )}
    </WidgetCard>
  )
}

// ---------- Messages ----------
function MessagesWidget({ brand_id }) {
  const q = useQuery({ queryKey: ['conversations', { role: 'brand', brand_id }], queryFn: () => api.listConversations({ role: 'brand', brand_id }) })
  const items = q.data?.conversations.slice(0, 4) ?? []
  return (
    <WidgetCard title="Messages" sub="Most recent first" action={<ViewAllLink to="/brand/messages" />}>
      {q.isLoading ? (
        <RowsSkeleton rows={3} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : items.length === 0 ? (
        <MiniEmpty icon={MessageSquare} title="No conversations yet" description="Message an applicant to start one." />
      ) : (
        <FadeIn>
          <ul>
            {items.map((c) => {
              const unread = c.unread_count > 0
              const sender = c.last_message?.sender_role === 'brand' ? 'You' : c.creator?.name?.split(' ')[0]
              return (
                <li key={c.id}>
                  <Link to="/brand/messages" search={{ conversation: c.id }} className="-mx-2 flex items-center gap-3 rounded-inner px-2 py-3 transition hover:bg-white/60">
                    <Avatar name={c.creator?.name} color={c.creator?.avatar_color} src={c.creator?.cover_url} size={38} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-neutral-950">{c.creator?.name}</span>
                      <span className={cn('block truncate text-[13px]', unread ? 'text-neutral-900' : 'text-neutral-500')}>
                        {c.last_message ? (
                          <>
                            <span className="font-medium">{sender}:</span> {c.last_message.body}
                          </>
                        ) : (
                          'No messages yet'
                        )}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <span className="text-xs text-neutral-500">{timeAgo(c.last_message?.created_at ?? c.updated_at)}</span>
                      {unread && <span className="grid min-w-5 place-items-center rounded-full bg-neutral-950 px-1.5 text-[11px] font-medium leading-5 text-white">{c.unread_count}</span>}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </FadeIn>
      )}
    </WidgetCard>
  )
}

// ---------- Right rail ----------
const ATTENTION_ICON = { application: UserPlus, submission: Film, messages: MessageSquare }

function NeedsAttention({ dashboard, brand_id }) {
  const convs = useQuery({ queryKey: ['conversations', { role: 'brand', brand_id }], queryFn: () => api.listConversations({ role: 'brand', brand_id }) })
  const unread = convs.data?.conversations.reduce((n, c) => n + c.unread_count, 0) ?? 0
  const items = [
    ...(unread ? [{ kind: 'messages', id: 'unread', title: 'Unread messages', subtitle: 'Creators are waiting on a reply', href: '/brand/messages', count: unread }] : []),
    ...(dashboard.data?.needs_attention ?? []),
  ]
  return (
    <WidgetCard title="Needs attention" sub={items.length ? `${items.length} item${items.length === 1 ? '' : 's'}` : undefined}>
      {dashboard.isLoading ? (
        <RowsSkeleton rows={3} />
      ) : items.length === 0 ? (
        <MiniEmpty icon={CheckCheck} title="You’re all caught up" description="Nothing needs you right now." className="py-8" />
      ) : (
        <FadeIn>
          <ul>
            {items.slice(0, 6).map((it) => {
              const Icon = ATTENTION_ICON[it.kind] ?? Bell
              return (
                <li key={`${it.kind}-${it.id}`}>
                  <Link to={it.href} className="group -mx-2 flex items-center gap-3 rounded-inner px-2 py-3 transition hover:bg-white/60">
                    <IconDot icon={Icon} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-neutral-900">{it.title}</span>
                      <span className="block truncate text-xs text-neutral-500">{it.subtitle}</span>
                    </span>
                    {it.count ? <span className="grid min-w-5 place-items-center rounded-full bg-neutral-950 px-1.5 text-[11px] font-medium leading-5 text-white">{it.count}</span> : null}
                    <ChevronRight className="size-4 shrink-0 text-neutral-400 transition group-hover:translate-x-0.5" aria-hidden />
                  </Link>
                </li>
              )
            })}
          </ul>
        </FadeIn>
      )}
    </WidgetCard>
  )
}

function RecentActivity({ dashboard }) {
  const items = dashboard.data?.recent_activity ?? []
  return (
    <WidgetCard title="Recent activity">
      {dashboard.isLoading ? (
        <RowsSkeleton rows={3} />
      ) : items.length === 0 ? (
        <MiniEmpty icon={Megaphone} title="No recent activity" className="py-8" />
      ) : (
        <FadeIn>
          <ol>
            {items.map((a, i) => (
              <li key={`${a.id}-${i}`} className="flex gap-3 py-3">
                <IconDot icon={/submitted/.test(a.text) ? Film : UserPlus} size="sm" className={i === 0 ? '' : 'text-neutral-500'} />
                <span className="min-w-0">
                  <span className="block text-[13px] leading-snug text-neutral-800">{a.text}</span>
                  <span className="text-xs text-neutral-500">{timeAgo(a.at)}</span>
                </span>
              </li>
            ))}
          </ol>
        </FadeIn>
      )}
    </WidgetCard>
  )
}
