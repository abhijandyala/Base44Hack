// Brand Analytics: KPI cards, performance chart, top posts, top creators, audience by country,
// and a sticky right column with summary tiles + post-activity heatmap. No money metrics.
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowDown, ArrowUp, CalendarDays, CheckCircle2, Clock, Download, Eye, FileVideo, Film, Globe2, Info, Megaphone, Percent, TrendingUp, UserPlus, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { formatCompact, formatPercent, timeAgo } from '@/lib/creatory/format'
import { useSession } from '@/lib/creatory/session'
import { AppPage } from '@/components/creatory/shell'
import { Avatar, Button, ErrorState, Pill, SegmentedControl, Skeleton, VideoThumb } from '@/components/creatory/ui'
import { ActivityHeatmap, CountryBars, FadeIn, halfDelta, IconDot, MetricsChart, MetricTile, MiniEmpty, PANEL, rangeLabel, RowsSkeleton, WidgetCard } from './core/widgets'

const CHART_METRICS = [
  { key: 'views', label: 'Answer plays', color: '#2563EB' },
  { key: 'engagement', label: 'Engagement', color: '#171717' },
  { key: 'videos', label: 'Videos', color: '#171717', dash: true },
]

export default function BrandAnalytics() {
  const { user } = useSession()
  const brand_id = user.brand_id
  const dashboard = useQuery({ queryKey: ['brand-home', { brand_id }], queryFn: () => api.getBrandHome({ brand_id }), enabled: !!brand_id })
  const subs = useQuery({ queryKey: ['submissions', { brand_id }], queryFn: () => api.listSubmissions({ brand_id }), enabled: !!brand_id })
  const apps = useQuery({ queryKey: ['applications', { brand_id }], queryFn: () => api.listApplications({ brand_id }), enabled: !!brand_id })
  const camps = useQuery({ queryKey: ['campaigns', { brand_id, only_marketplace: false }], queryFn: () => api.listCampaigns({ brand_id, only_marketplace: false }), enabled: !!brand_id })

  // 30 days ending today: answer plays from the brand home (null until an answer goes live,
  // so the line only appears once there is real data); engagement isn't recorded yet.
  const d = useMemo(() => {
    if (!dashboard.data) return null
    const plays = new Map((dashboard.data.plays_7d ?? []).map((p) => [p.date, p.plays]))
    const series = Array.from({ length: 30 }, (_, i) => {
      const date = new Date(Date.now() - (29 - i) * 86_400_000).toISOString().slice(0, 10)
      return { date, views: plays.get(date) ?? 0, engagement: 0 }
    })
    return { series, totals: { views: series.reduce((t, r) => t + r.views, 0), engagement: 0, open_postings: dashboard.data.counts.postings_open } }
  }, [dashboard.data])
  const submissions = useMemo(() => subs.data?.submissions ?? [], [subs.data])
  const applications = useMemo(() => apps.data?.applications ?? [], [apps.data])
  const campaigns = camps.data?.campaigns ?? []

  // Daily series = dashboard views/engagement + videos submitted per day.
  const series = useMemo(() => {
    if (!d) return []
    const perDay = {}
    for (const s of submissions) perDay[s.created_at.slice(0, 10)] = (perDay[s.created_at.slice(0, 10)] ?? 0) + 1
    return d.series.map((row) => ({ ...row, videos: perDay[row.date] ?? 0 }))
  }, [d, submissions])

  // Views and engagement only appear once the API reports nonzero values (they aren't recorded in v1).
  const totalViews = d?.totals.views ?? 0
  const totalEngagement = d?.totals.engagement ?? 0
  const chartMetrics = useMemo(() => CHART_METRICS.filter((m) => m.key === 'videos' || series.some((r) => r[m.key] > 0)), [series])

  const approved = submissions.filter((s) => s.status === 'approved')
  const reviewed = submissions.filter((s) => s.status !== 'in_review')
  const accepted = applications.filter((a) => a.status === 'accepted')
  const pending = applications.filter((a) => a.status === 'applied')
  const openSpots = campaigns.filter((c) => c.status === 'active').reduce((s, c) => s + Math.max(0, (c.spots ?? 0) - (c.creators_count ?? 0)), 0)
  const loadingKpi = dashboard.isLoading || subs.isLoading || apps.isLoading

  const exportCsv = () => {
    const keys = chartMetrics.map((m) => m.key)
    const rows = [['date', ...keys], ...series.map((r) => [r.date, ...keys.map((k) => r[k])])]
    const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = Object.assign(document.createElement('a'), { href: url, download: 'creatory-analytics.csv' })
    a.click()
    URL.revokeObjectURL(url)
    toast.success('Exported the last 30 days as CSV')
  }

  const kpis = [
    totalViews > 0 && { icon: Eye, label: 'Answer plays', value: formatCompact(totalViews), delta: halfDelta(series, 'views') },
    totalEngagement > 0 && { icon: TrendingUp, label: 'Engagement', value: formatCompact(totalEngagement), delta: halfDelta(series, 'engagement') },
    { icon: Film, label: 'Videos submitted', value: submissions.length },
    { icon: CheckCircle2, label: 'Approved videos', value: approved.length },
    { icon: Users, label: 'Active creators', value: accepted.length },
    { icon: UserPlus, label: 'Applicants waiting', value: pending.length },
  ].filter(Boolean)

  const side = [
    totalViews > 0 && { icon: Eye, label: 'Answer plays', value: formatCompact(totalViews) },
    totalViews > 0 && approved.length > 0 && { icon: FileVideo, label: 'Plays per video', value: formatCompact(Math.round(totalViews / approved.length)) },
    { icon: Percent, label: 'Approval rate', value: reviewed.length ? formatPercent((approved.length / reviewed.length) * 100, 0) : '—' },
    { icon: Clock, label: 'Waiting review', value: submissions.length - reviewed.length },
    { icon: Megaphone, label: 'Open postings', value: d?.totals.open_postings ?? 0 },
    { icon: Users, label: 'Open spots', value: openSpots },
  ].filter(Boolean)

  const error = dashboard.error || subs.error || apps.error

  return (
    <AppPage title="Analytics" subtitle="Views, videos and creators across your campaigns — no ad spend required.">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" leftIcon={Download} onClick={exportCsv} disabled={!series.length}>
            Export
          </Button>
          <Link to="/brand/postings">
            <Button variant="outline" leftIcon={Megaphone}>
              Campaigns
            </Button>
          </Link>
          <span className="ml-auto inline-flex h-10 items-center gap-2 rounded-full border border-white/80 bg-white/70 px-4 text-sm font-medium text-neutral-800 shadow-sm backdrop-blur">
            <CalendarDays className="size-4 text-neutral-500" aria-hidden />
            {d ? rangeLabel(d.series) : 'Last 30 days'}
          </span>
        </div>

        {error ? (
          <div className="mt-6">
            <ErrorState
              error={error}
              onRetry={() => {
                dashboard.refetch()
                subs.refetch()
                apps.refetch()
              }}
            />
          </div>
        ) : (
          <div className="mt-6 grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
            <div className="min-w-0 space-y-4">
              <section className="space-y-4" aria-label="Performance">
                <div className={cn('grid gap-4 sm:grid-cols-2', kpis.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3')}>
                  {kpis.map((k, i) => (
                    <FadeIn key={k.label} delay={loadingKpi ? 0 : i * 0.04}>
                      <MetricTile {...k} loading={loadingKpi} className="h-full" />
                    </FadeIn>
                  ))}
                </div>
                <MetricsChart key={chartMetrics.map((m) => m.key).join()} title="Performance" sub="Last 30 days · all campaigns" data={series} metrics={chartMetrics} loading={dashboard.isLoading || subs.isLoading} height={300} emptyTitle="No videos yet" emptyIcon={Film} />
              </section>

              <TopPosts loading={subs.isLoading} approved={approved} />
              <TopCreators loading={apps.isLoading || subs.isLoading} applications={applications} submissions={submissions} />
              <Audience loading={apps.isLoading} applications={applications} />
            </div>

            <aside className="space-y-4 xl:sticky xl:top-4 xl:self-start">
              <WidgetCard title="Summary">
                <dl className="divide-y divide-neutral-900/5">
                  {side.map((s, i) => (
                    <FadeIn key={s.label} delay={loadingKpi ? 0 : 0.1 + i * 0.03} className="flex items-center gap-3 py-3">
                      <IconDot icon={s.icon} size="sm" />
                      <dt className="min-w-0 flex-1 text-sm text-neutral-600">{s.label}</dt>
                      {loadingKpi ? <Skeleton className="h-5 w-10 rounded-md bg-white/80" /> : <dd className="text-lg font-medium tabular-nums text-neutral-950">{s.value}</dd>}
                    </FadeIn>
                  ))}
                </dl>
              </WidgetCard>
              <section className={cn(PANEL, 'p-5 sm:p-6')}>
                <h3 className="mb-4 flex items-center gap-1.5 text-lg font-medium tracking-tight">
                  Post activity
                  <span title="Videos submitted per day across your campaigns." className="text-neutral-400">
                    <Info className="size-4" aria-label="Videos submitted per day across your campaigns." />
                  </span>
                </h3>
                {subs.isLoading ? <Skeleton className="h-28 w-full rounded-inner bg-white/80" /> : <ActivityHeatmap dates={submissions.map((s) => s.created_at)} weeks={18} />}
                <div className="mt-3 flex items-center justify-end gap-1.5 text-[11px] text-neutral-500">
                  Fewer
                  {['bg-neutral-900/[0.06]', 'bg-blue-200', 'bg-blue-400', 'bg-blue-600'].map((c) => (
                    <span key={c} className={cn('size-2.5 rounded-sm', c)} aria-hidden />
                  ))}
                  More
                </div>
              </section>
              <section className={cn(PANEL, 'flex items-center gap-3 p-5 sm:p-6')}>
                <IconDot icon={CheckCircle2} />
                <div className="min-w-0">
                  <p className="text-sm font-medium">Data is up to date</p>
                  <p className="text-xs text-neutral-500">{dashboard.dataUpdatedAt ? `Refreshed ${timeAgo(new Date(dashboard.dataUpdatedAt).toISOString())}` : 'Refreshing…'}</p>
                </div>
              </section>
            </aside>
          </div>
        )}
      </div>
    </AppPage>
  )
}

function TopPosts({ loading, approved }) {
  const [order, setOrder] = useState('newest')
  const items = [...approved].sort((a, b) => (order === 'newest' ? b.created_at.localeCompare(a.created_at) : a.created_at.localeCompare(b.created_at)))
  return (
    <WidgetCard
      title="Top posts"
      sub="Approved videos from your creators"
      action={
          <SegmentedControl
            size="sm"
            value={order}
            onChange={setOrder}
            options={[
              { value: 'newest', label: 'Newest' },
              { value: 'oldest', label: 'Oldest' },
            ]}
          />
        }
    >
        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="aspect-[9/16] rounded-inner bg-white/80" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <MiniEmpty icon={FileVideo} title="No posts yet" description="Videos appear here once you approve your first submission." action={<Link to="/brand/submissions"><Button variant="outline" size="sm">Go to submissions</Button></Link>} />
        ) : (
          <motion.ul layout className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <AnimatePresence>
              {items.map((s) => (
                <motion.li key={s.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="min-w-0">
                  <VideoThumb seed={s.id} src={s.video_url} image={s.creator?.cover_url} title={s.caption} className="rounded-inner" />
                  <p className="mt-1.5 truncate text-xs font-medium text-neutral-800">{s.creator?.name}</p>
                  <p className="truncate text-[11px] text-neutral-500">{s.campaign?.title}</p>
                </motion.li>
              ))}
            </AnimatePresence>
          </motion.ul>
        )}
    </WidgetCard>
  )
}

const COLS = [
  { key: 'views', label: 'Views' },
  { key: 'engagement', label: 'Engagement' },
  { key: 'videos', label: 'Videos' },
  { key: 'approved', label: 'Approved' },
]

function TopCreators({ loading, applications, submissions }) {
  const [sortState, setSort] = useState(null)
  const rows = useMemo(() => {
    const map = new Map()
    for (const a of applications) {
      if (!['accepted', 'applied'].includes(a.status) || !a.creator) continue
      const prev = map.get(a.creator_id)
      if (!prev || a.status === 'accepted') map.set(a.creator_id, { creator: a.creator, status: a.status, campaigns: (prev?.campaigns ?? 0) + 1 })
      else prev.campaigns += 1
    }
    return [...map.values()].map((r) => {
      const mine = submissions.filter((s) => s.creator_id === r.creator.id)
      return { ...r, views: r.creator.stats?.views ?? 0, engagement: r.creator.stats?.engagement_rate ?? 0, videos: mine.length, approved: mine.filter((s) => s.status === 'approved').length }
    })
  }, [applications, submissions])
  // Views / engagement aren't recorded in v1: the columns only appear when a creator record has them.
  const cols = COLS.filter((c) => !['views', 'engagement'].includes(c.key) || rows.some((r) => r[c.key] > 0))
  const sort = sortState && cols.some((c) => c.key === sortState.key) ? sortState : { key: cols[0].key, dir: 'desc' }
  const sorted = [...rows].sort((a, b) => (sort.dir === 'desc' ? b[sort.key] - a[sort.key] : a[sort.key] - b[sort.key]))
  const toggle = (key) => setSort({ key, dir: sort.key === key && sort.dir === 'desc' ? 'asc' : 'desc' })

  return (
    <WidgetCard title="Top creators" sub="Creators working on or applying to your campaigns" bodyClassName="-mx-4">
        {loading ? (
          <RowsSkeleton rows={4} className="px-4" />
        ) : rows.length === 0 ? (
          <MiniEmpty icon={Users} title="No creators yet" description="Creator performance shows up once creators apply to your campaigns." action={<Link to="/brand/discover"><Button variant="outline" size="sm">Find creators</Button></Link>} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-neutral-900/5 text-left text-xs text-neutral-500">
                  <th scope="col" className="w-14 px-4 py-3 font-medium">Rank</th>
                  <th scope="col" className="px-4 py-3 font-medium">Creator</th>
                  {cols.map((c) => {
                    const active = sort.key === c.key
                    const Arrow = active && sort.dir === 'asc' ? ArrowUp : ArrowDown
                    return (
                      <th key={c.key} scope="col" aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'} className="px-4 py-3 text-right font-medium">
                        <button type="button" onClick={() => toggle(c.key)} className={cn('inline-flex items-center gap-1 hover:text-neutral-900', active && 'text-neutral-900')}>
                          {c.label}
                          <Arrow className={cn('size-3.5', !active && 'opacity-30')} aria-hidden />
                        </button>
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody>
                {sorted.map((r, i) => (
                  <motion.tr key={r.creator.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="border-b border-neutral-900/5 last:border-0 hover:bg-white/60">
                    <td className="px-4 py-3 font-medium text-neutral-500">#{i + 1}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={r.creator.name} color={r.creator.avatar_color} src={r.creator.cover_url} size={36} />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-neutral-950">{r.creator.name}</p>
                          <p className="truncate text-xs text-neutral-500">@{r.creator.handle}</p>
                        </div>
                        <Pill tone={r.status === 'accepted' ? 'dark' : 'neutral'}>{r.status === 'accepted' ? 'Active' : 'Applied'}</Pill>
                      </div>
                    </td>
                    {cols.some((c) => c.key === 'views') && <td className="px-4 py-3 text-right font-medium tabular-nums">{r.views > 0 ? formatCompact(r.views) : ''}</td>}
                    {cols.some((c) => c.key === 'engagement') && <td className="px-4 py-3 text-right tabular-nums">{r.engagement > 0 ? formatPercent(r.engagement) : ''}</td>}
                    <td className="px-4 py-3 text-right tabular-nums">{r.videos}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{r.approved}</td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
    </WidgetCard>
  )
}

function Audience({ loading, applications }) {
  const { rows, basis } = useMemo(() => {
    const accepted = applications.filter((a) => a.status === 'accepted' && a.creator)
    const pool = accepted.length ? accepted : applications.filter((a) => a.status === 'applied' && a.creator)
    const weights = {}
    let total = 0
    const seen = new Set()
    for (const a of pool) {
      if (seen.has(a.creator_id)) continue
      seen.add(a.creator_id)
      const followers = a.creator.platforms.reduce((s, p) => s + (p.followers ?? 0), 0) || 1
      for (const c of a.creator.audience?.countries ?? []) {
        weights[c.code] = (weights[c.code] ?? 0) + (c.share / 100) * followers
      }
      total += followers
    }
    const rows = Object.entries(weights)
      .map(([code, w]) => ({ code, share: (w / total) * 100 }))
      .sort((a, b) => b.share - a.share)
      .slice(0, 6)
    return { rows, basis: accepted.length ? 'your active creators' : 'your applicants' }
  }, [applications])

  return (
    <WidgetCard title="Audience by country" sub={rows.length ? `Based on ${basis}` : 'Where your creators’ viewers are'}>
        {loading ? (
          <RowsSkeleton rows={3} />
        ) : rows.length === 0 ? (
          <MiniEmpty icon={Globe2} title="No audience data yet" description="Audience data appears once creators join your campaigns." />
        ) : (
          <>
            <CountryBars rows={rows} />
            <p className="mt-4 border-t border-neutral-900/5 pt-3 text-xs text-neutral-500">{rows.length} countries tracked</p>
          </>
        )}
    </WidgetCard>
  )
}
