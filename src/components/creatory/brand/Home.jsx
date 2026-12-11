// Brand dashboard Home: Get started checklist, Performance (tiles + chart), Needs attention,
// Recent activity, Top content, New submissions, Messages, and a campaigns snapshot.
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Activity,
  BadgeCheck,
  Bell,
  Check,
  CheckCheck,
  ChevronRight,
  Eye,
  Film,
  Info,
  Megaphone,
  MessageSquare,
  PlusCircle,
  ShieldCheck,
  TrendingUp,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { formatCompact, rateLabel, timeAgo } from '@/lib/creatory/format'
import { useSession } from '@/lib/creatory/session'
import { AppPage } from '@/components/creatory/shell'
import { Avatar, Button, ErrorState, Modal, PlatformIcon, ProgressBar, Skeleton, VideoThumb } from '@/components/creatory/ui'
import { FadeIn, halfDelta, MetricsChart, MetricTile, MiniEmpty, rangeLabel, RowsSkeleton, SectionHeader, ViewAllLink, WidgetCard } from './core/widgets'

const CHART_METRICS = [
  { key: 'views', label: 'Views', color: '#3B82F6' },
  { key: 'engagement', label: 'Engagement', color: '#F97316' },
]

export default function BrandHome() {
  const { user } = useSession()
  const brand_id = user.brand_id
  const dashboard = useQuery({ queryKey: ['dashboard', { brand_id }], queryFn: () => api.getBrandDashboard({ brand_id }), enabled: !!brand_id })
  const brand = useQuery({ queryKey: ['brand', { brand_id }], queryFn: () => api.getBrand({ brand_id }), enabled: !!brand_id })
  const firstName = user.name?.split(' ')[0]

  return (
    <AppPage
      title="Home"
      subtitle={`${firstName ? `Hi ${firstName}. ` : ''}What needs your attention, how campaigns are doing, and what to do next.`}
      actions={
        <Link to="/brand/campaigns/new" className="hidden sm:block">
          <Button variant="black" leftIcon={PlusCircle}>
            New campaign
          </Button>
        </Link>
      }
    >
      <div className="mx-auto max-w-[1240px] space-y-6">
        {brand.data && !brand.data.brand.is_verified && <VerifyBanner brand={brand.data.brand} />}
        {dashboard.isError ? (
          <ErrorState error={dashboard.error} onRetry={() => dashboard.refetch()} />
        ) : (
          <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 space-y-10">
              <GetStarted dashboard={dashboard} />
              <Performance dashboard={dashboard} />
              <div className="grid gap-6 lg:grid-cols-2">
                <TopContent brand_id={brand_id} />
                <NewSubmissions brand_id={brand_id} />
              </div>
              <div className="grid gap-6 lg:grid-cols-2">
                <MessagesWidget brand_id={brand_id} />
                <CampaignsSnapshot brand_id={brand_id} />
              </div>
            </div>
            <aside className="space-y-6 xl:sticky xl:top-0 xl:self-start">
              <NeedsAttention dashboard={dashboard} brand_id={brand_id} />
              <RecentActivity dashboard={dashboard} />
            </aside>
          </div>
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
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0, marginBottom: 0 }} className="flex flex-wrap items-center gap-3 rounded-xl border border-blue-100 bg-[#EEF4FF] px-4 py-3">
            <span className="grid size-9 place-items-center rounded-full bg-white text-green-600 shadow-sm">
              <ShieldCheck className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-neutral-950">Verify your brand</p>
              <p className="text-xs text-neutral-600">A verified badge helps creators trust your campaigns and apply faster.</p>
            </div>
            <Button size="sm" onClick={() => setOpen(true)}>
              Verify brand
            </Button>
            <button type="button" onClick={dismiss} aria-label="Dismiss" className="grid size-8 place-items-center rounded-full text-neutral-500 hover:bg-white/70">
              <X className="size-4" aria-hidden />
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
          <Button variant="black" onClick={() => setOpen(false)}>
            Got it
          </Button>
        }
      >
        <div className="flex items-start gap-3 rounded-xl bg-zinc-50 p-4 text-sm text-neutral-600">
          <BadgeCheck className="mt-0.5 size-5 shrink-0 text-blue-500" aria-hidden />
          <p>Verified brands get a blue check on every listing. Until then, your campaigns stay live and creators can still apply — they'll just see an “Unverified brand” tag.</p>
        </div>
      </Modal>
    </>
  )
}

// ---------- Get started checklist ----------
function GetStarted({ dashboard }) {
  if (dashboard.isLoading) {
    return (
      <section aria-busy="true">
        <Skeleton className="h-7 w-40 rounded-md" />
        <Skeleton className="mt-2 h-3 w-24 rounded-md" />
        <Skeleton className="mt-4 h-1.5 w-full rounded-full" />
        <div className="mt-4 space-y-3">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-[68px] w-full rounded-[14px]" />
          ))}
        </div>
      </section>
    )
  }
  const checklist = dashboard.data.checklist
  const done = checklist.filter((s) => s.done).length
  const currentIdx = checklist.findIndex((s) => !s.done)
  const allDone = currentIdx === -1

  return (
    <FadeIn>
      <section aria-labelledby="get-started">
        <h2 id="get-started" className="text-[22px] font-semibold tracking-tight text-neutral-950">
          {allDone ? 'You’re all set' : 'Get started'}
        </h2>
        <p className="text-xs text-neutral-500">
          {done} of {checklist.length} complete
        </p>
        <ProgressBar value={done} max={checklist.length} className="mt-3" />
        {!allDone && (
          <ol className="mt-4 space-y-2.5">
            {checklist.map((step, i) => (
              <ChecklistRow key={step.key} step={step} index={i} current={i === currentIdx} />
            ))}
          </ol>
        )}
      </section>
    </FadeIn>
  )
}

function ChecklistRow({ step, index, current }) {
  return (
    <motion.li initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.04 }}>
      <Link
        to={step.href}
        aria-current={current ? 'step' : undefined}
        className={cn(
          'group flex min-h-[68px] items-center gap-4 rounded-[14px] border px-4 py-3 transition',
          step.done && 'border-zinc-200 bg-zinc-100/80 hover:bg-zinc-100',
          current && 'border-2 border-blue-500 bg-white px-[15px] shadow-sm shadow-blue-500/10',
          !step.done && !current && 'border-zinc-200 bg-white hover:border-zinc-300',
        )}
      >
        <span
          className={cn(
            'grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold',
            step.done && 'bg-green-100 text-green-600',
            current && 'bg-blue-500 text-white',
            !step.done && !current && 'border border-zinc-300 text-neutral-500',
          )}
        >
          {step.done ? <Check className="size-4" strokeWidth={3} aria-hidden /> : index + 1}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold text-neutral-950">{step.title}</span>
          <span className="block text-[13px] text-neutral-500">{step.description}</span>
        </span>
        {step.done && <span className="sr-only">Done</span>}
        {current ? (
          <span className="inline-flex h-10 items-center rounded-[10px] bg-neutral-950 px-4 text-sm font-semibold text-white transition group-hover:bg-neutral-800">Continue</span>
        ) : (
          <ChevronRight className="size-4 text-neutral-400 opacity-0 transition group-hover:opacity-100" aria-hidden />
        )}
      </Link>
    </motion.li>
  )
}

// ---------- Performance ----------
function Performance({ dashboard }) {
  const loading = dashboard.isLoading
  const d = dashboard.data
  const tiles = [
    { icon: Eye, label: 'Views', tone: 'blue', value: formatCompact(d?.totals.views), delta: halfDelta(d?.series, 'views') },
    { icon: TrendingUp, label: 'Engagement', tone: 'orange', value: formatCompact(d?.totals.engagement), delta: halfDelta(d?.series, 'engagement') },
    { icon: Megaphone, label: 'Active campaigns', tone: 'violet', value: d?.totals.active_campaigns },
    { icon: Users, label: 'Creators', tone: 'green', value: d?.totals.creators },
    { icon: Film, label: 'Approved videos', tone: 'amber', value: d?.totals.approved_videos },
  ]
  return (
    <section aria-labelledby="performance">
      <SectionHeader title={<span id="performance">Performance</span>} sub={loading ? 'Loading…' : rangeLabel(d.series)} actions={<ViewAllLink to="/brand/analytics" />} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-5">
        {tiles.map((t, i) => (
          <FadeIn key={t.label} delay={loading ? 0 : i * 0.04}>
            <MetricTile {...t} loading={loading} compact className="h-full" />
          </FadeIn>
        ))}
      </div>
      <MetricsChart className="mt-4" data={d?.series ?? []} metrics={CHART_METRICS} loading={loading} />
    </section>
  )
}

// ---------- Top content ----------
function TopContent({ brand_id }) {
  const q = useQuery({ queryKey: ['submissions', { brand_id, status: 'approved' }], queryFn: () => api.listSubmissions({ brand_id, status: 'approved' }) })
  const items = q.data?.submissions.slice(0, 6) ?? []
  return (
    <section>
      <SectionHeader title="Top content" sub="Approved videos · newest first" actions={<ViewAllLink to="/brand/submissions" />} />
      <div className="min-h-[280px] rounded-2xl border border-zinc-200 bg-white p-4">
        {q.isLoading ? (
          <div className="grid grid-cols-3 gap-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="aspect-[9/16] w-full" />
            ))}
          </div>
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : items.length === 0 ? (
          <MiniEmpty icon={Film} title="No approved videos yet" description="Videos you approve will rank here." className="py-16" />
        ) : (
          <FadeIn className="grid grid-cols-3 gap-3">
            {items.map((s) => (
              <figure key={s.id} className="min-w-0">
                <VideoThumb seed={s.id} src={s.video_url} title={s.caption} />
                <figcaption className="mt-1.5 truncate text-xs font-medium text-neutral-700">{s.creator?.name}</figcaption>
              </figure>
            ))}
          </FadeIn>
        )}
      </div>
    </section>
  )
}

// ---------- New submissions ----------
function NewSubmissions({ brand_id }) {
  const q = useQuery({ queryKey: ['submissions', { brand_id, status: 'in_review' }], queryFn: () => api.listSubmissions({ brand_id, status: 'in_review' }) })
  const items = q.data?.submissions.slice(0, 4) ?? []
  return (
    <section>
      <SectionHeader title="New submissions" sub="Awaiting your review · newest first" actions={<ViewAllLink to="/brand/submissions" />} />
      <div className="min-h-[280px] rounded-2xl border border-zinc-200 bg-white p-2">
        {q.isLoading ? (
          <RowsSkeleton rows={4} />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : items.length === 0 ? (
          <MiniEmpty icon={CheckCheck} title="No submissions waiting" description="New creator videos will appear here." className="py-16" />
        ) : (
          <FadeIn>
            <ul>
              {items.map((s) => (
                <li key={s.id}>
                  <Link to="/brand/submissions" search={{ campaign: s.campaign_id }} className="flex items-center gap-3 rounded-xl p-2.5 transition hover:bg-zinc-50">
                    <div className="w-11 shrink-0">
                      <VideoThumb seed={s.id} aspect="3/4" className="rounded-lg" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-neutral-950">{s.creator?.name}</p>
                      <p className="truncate text-xs text-neutral-500">{s.campaign?.title}</p>
                    </div>
                    <span className="shrink-0 text-xs text-neutral-500">{timeAgo(s.created_at)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </FadeIn>
        )}
      </div>
    </section>
  )
}

// ---------- Messages ----------
function MessagesWidget({ brand_id }) {
  const q = useQuery({ queryKey: ['conversations', { role: 'brand', brand_id }], queryFn: () => api.listConversations({ role: 'brand', brand_id }) })
  const items = q.data?.conversations.slice(0, 6) ?? []
  return (
    <section>
      <SectionHeader title="Messages" sub="Most recent first" actions={<ViewAllLink to="/brand/messages" />} />
      <div className="rounded-2xl border border-zinc-200 bg-white p-2">
        {q.isLoading ? (
          <RowsSkeleton rows={3} />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : items.length === 0 ? (
          <MiniEmpty icon={MessageSquare} title="No conversations yet" description="Message an applicant to start one." />
        ) : (
          <FadeIn>
            <ul className="divide-y divide-zinc-100">
              {items.map((c) => {
                const unread = c.unread_count > 0
                const sender = c.last_message?.sender_role === 'brand' ? 'You' : c.creator?.name?.split(' ')[0]
                return (
                  <li key={c.id}>
                    <Link to="/brand/messages" search={{ conversation: c.id }} className="flex items-center gap-3 rounded-xl px-2.5 py-3 transition hover:bg-zinc-50">
                      <span className="relative">
                        <Avatar name={c.creator?.name} color={c.creator?.avatar_color} size={36} />
                        <span className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full bg-green-500 ring-2 ring-white" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-neutral-950">{c.creator?.name}</span>
                          <span className="text-[11px] font-medium text-neutral-400">Creator</span>
                        </span>
                        <span className={cn('block truncate text-[13px]', unread ? 'text-neutral-900' : 'text-neutral-500')}>
                          {c.last_message ? (
                            <>
                              <span className="font-semibold">{sender}:</span> {c.last_message.body}
                            </>
                          ) : (
                            'No messages yet'
                          )}
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <span className={cn('text-xs', unread ? 'font-semibold text-blue-600' : 'text-neutral-500')}>{timeAgo(c.last_message?.created_at ?? c.updated_at)}</span>
                        {unread && <span className="grid min-w-5 place-items-center rounded-full bg-blue-500 px-1.5 text-[11px] font-bold leading-5 text-white">{c.unread_count}</span>}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </FadeIn>
        )}
      </div>
    </section>
  )
}

// ---------- Campaigns snapshot ----------
function CampaignsSnapshot({ brand_id }) {
  const q = useQuery({ queryKey: ['campaigns', { brand_id, only_marketplace: false }], queryFn: () => api.listCampaigns({ brand_id, only_marketplace: false }) })
  const items = (q.data?.campaigns ?? []).filter((c) => c.status === 'active').slice(0, 4)
  return (
    <section>
      <SectionHeader title="Active campaigns" sub="Applicants waiting on each" actions={<ViewAllLink to="/brand/campaigns" />} />
      <div className="rounded-2xl border border-zinc-200 bg-white p-2">
        {q.isLoading ? (
          <RowsSkeleton rows={3} />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : items.length === 0 ? (
          <MiniEmpty
            icon={Megaphone}
            title="No active campaigns"
            description="Publish a campaign to start getting applicants."
            action={
              <Link to="/brand/campaigns/new">
                <Button variant="black" size="sm" leftIcon={PlusCircle}>
                  New campaign
                </Button>
              </Link>
            }
          />
        ) : (
          <FadeIn>
            <ul className="divide-y divide-zinc-100">
              {items.map((c) => (
                <li key={c.id}>
                  <Link to="/brand/campaigns/$campaignId" params={{ campaignId: c.id }} className="flex items-center gap-3 rounded-xl px-2.5 py-3 transition hover:bg-zinc-50">
                    <span className="flex -space-x-1.5">
                      {c.platforms.slice(0, 2).map((p) => (
                        <PlatformIcon key={p} platform={p} size={24} />
                      ))}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-neutral-950">{c.title}</span>
                      <span className="block text-xs text-neutral-500">{rateLabel(c.rate)}</span>
                    </span>
                    <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold', c.applicants_count ? 'bg-blue-50 text-blue-700' : 'bg-zinc-100 text-neutral-500')}>{c.applicants_count} new</span>
                  </Link>
                </li>
              ))}
            </ul>
          </FadeIn>
        )}
      </div>
    </section>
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
    <WidgetCard title="Needs attention" icon={Info}>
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
                  <Link to={it.href} className="group flex items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-zinc-50">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-zinc-100 text-neutral-600">
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-neutral-900">{it.title}</span>
                      <span className="block truncate text-xs text-neutral-500">{it.subtitle}</span>
                    </span>
                    {it.count ? <span className="grid min-w-5 place-items-center rounded-full bg-blue-500 px-1.5 text-[11px] font-bold leading-5 text-white">{it.count}</span> : null}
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
    <WidgetCard title="Recent activity" icon={Activity}>
      {dashboard.isLoading ? (
        <RowsSkeleton rows={3} />
      ) : items.length === 0 ? (
        <MiniEmpty icon={Bell} title="No recent activity" className="py-8" />
      ) : (
        <FadeIn>
          <ol className="relative space-y-1 px-1 py-1">
            {items.map((a, i) => (
              <li key={`${a.id}-${i}`} className="flex gap-3 rounded-xl px-2 py-2">
                <span className="relative mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-zinc-100 text-neutral-600">
                  {/submitted/.test(a.text) ? <Film className="size-3.5" aria-hidden /> : <UserPlus className="size-3.5" aria-hidden />}
                  {i === 0 && <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-blue-500 ring-2 ring-white" aria-hidden />}
                </span>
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
