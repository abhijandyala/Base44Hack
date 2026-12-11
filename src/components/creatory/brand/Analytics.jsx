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
import { ActivityHeatmap, CountryBars, FadeIn, halfDelta, MetricsChart, MetricTile, MiniEmpty, rangeLabel, RowsSkeleton, SectionHeader } from './core/widgets'

const CHART_METRICS = [
  { key: 'views', label: 'Views', color: '#3B82F6' },
  { key: 'engagement', label: 'Engagement', color: '#F97316' },
  { key: 'videos', label: 'Videos', color: '#8B5CF6' },
]

export default function BrandAnalytics() {
  const { user } = useSession()
  const brand_id = user.brand_id
  const dashboard = useQuery({ queryKey: ['dashboard', { brand_id }], queryFn: () => api.getBrandDashboard({ brand_id }), enabled: !!brand_id })
  const subs = useQuery({ queryKey: ['submissions', { brand_id }], queryFn: () => api.listSubmissions({ brand_id }), enabled: !!brand_id })
  const apps = useQuery({ queryKey: ['applications', { brand_id }], queryFn: () => api.listApplications({ brand_id }), enabled: !!brand_id })
  const camps = useQuery({ queryKey: ['campaigns', { brand_id, only_marketplace: false }], queryFn: () => api.listCampaigns({ brand_id, only_marketplace: false }), enabled: !!brand_id })

  const d = dashboard.data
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

  const approved = submissions.filter((s) => s.status === 'approved')
  const reviewed = submissions.filter((s) => s.status !== 'in_review')
  const accepted = applications.filter((a) => a.status === 'accepted')
  const pending = applications.filter((a) => a.status === 'applied')
  const openSpots = campaigns.filter((c) => c.status === 'active').reduce((s, c) => s + Math.max(0, (c.spots ?? 0) - (c.creators_count ?? 0)), 0)
  const loadingKpi = dashboard.isLoading || subs.isLoading || apps.isLoading

  const exportCsv = () => {
    const rows = [['date', 'views', 'engagement', 'videos'], ...series.map((r) => [r.date, r.views, r.engagement, r.videos])]
    const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = Object.assign(document.createElement('a'), { href: url, download: 'creatory-analytics.csv' })
    a.click()
    URL.revokeObjectURL(url)
    toast.success('Exported the last 30 days as CSV')
  }

  const kpis = [
    { icon: Eye, label: 'Views', tone: 'blue', value: formatCompact(d?.totals.views ?? 0), delta: halfDelta(series, 'views') },
    { icon: TrendingUp, label: 'Engagement', tone: 'orange', value: formatCompact(d?.totals.engagement ?? 0), delta: halfDelta(series, 'engagement') },
    { icon: Film, label: 'Videos submitted', tone: 'violet', value: submissions.length },
    { icon: CheckCircle2, label: 'Approved videos', tone: 'green', value: approved.length },
    { icon: Users, label: 'Active creators', tone: 'amber', value: accepted.length },
    { icon: UserPlus, label: 'Applicants waiting', tone: 'red', value: pending.length },
  ]

  const side = [
    { icon: Eye, label: 'Total views', value: formatCompact(d?.totals.views ?? 0) },
    { icon: FileVideo, label: 'Avg views/video', value: approved.length ? formatCompact(Math.round((d?.totals.views ?? 0) / approved.length)) : '—' },
    { icon: Percent, label: 'Approval rate', value: reviewed.length ? formatPercent((approved.length / reviewed.length) * 100, 0) : '—' },
    { icon: Clock, label: 'Waiting review', value: submissions.length - reviewed.length },
    { icon: Megaphone, label: 'Active campaigns', value: d?.totals.active_campaigns ?? 0 },
    { icon: Users, label: 'Open spots', value: openSpots },
  ]

  const error = dashboard.error || subs.error || apps.error

  return (
    <AppPage title="Analytics" subtitle="How your campaigns, creators and videos are performing">
      <div className="mx-auto max-w-[1240px]">
        <div className="flex flex-wrap items-center gap-2 border-b border-zinc-100 pb-5">
          <Button variant="black" leftIcon={Download} onClick={exportCsv} disabled={!series.length}>
            Export
          </Button>
          <Link to="/brand/campaigns">
            <Button variant="outline" leftIcon={Megaphone}>
              Campaigns
            </Button>
          </Link>
          <span className="ml-auto inline-flex h-10 items-center gap-2 rounded-[10px] border border-zinc-200 bg-white px-3.5 text-sm font-medium text-neutral-800">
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
          <div className="mt-6 grid gap-8 xl:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 space-y-10">
              <section>
                <SectionHeader title="Performance" sub="Last 30 days · all campaigns" />
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {kpis.map((k, i) => (
                    <FadeIn key={k.label} delay={loadingKpi ? 0 : i * 0.04}>
                      <MetricTile {...k} loading={loadingKpi} className="h-full" />
                    </FadeIn>
                  ))}
                </div>
                <MetricsChart className="mt-4" data={series} metrics={CHART_METRICS} loading={dashboard.isLoading || subs.isLoading} height={300} />
              </section>

              <TopPosts loading={subs.isLoading} approved={approved} />
              <TopCreators loading={apps.isLoading || subs.isLoading} applications={applications} submissions={submissions} />
              <Audience loading={apps.isLoading} applications={applications} />
            </div>

            <aside className="space-y-4 xl:sticky xl:top-0 xl:self-start">
              <div className="grid grid-cols-2 gap-3">
                {side.map((s, i) => (
                  <FadeIn key={s.label} delay={loadingKpi ? 0 : 0.1 + i * 0.03}>
                    <div className="flex h-full items-center gap-2.5 rounded-2xl border border-zinc-200 bg-white p-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-zinc-200 text-neutral-700">
                        <s.icon className="size-4" aria-hidden />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[11px] text-neutral-500">{s.label}</p>
                        {loadingKpi ? <Skeleton className="mt-1 h-5 w-10 rounded" /> : <p className="text-lg font-bold leading-tight tabular-nums">{s.value}</p>}
                      </div>
                    </div>
                  </FadeIn>
                ))}
              </div>
              <section className="rounded-2xl border border-zinc-200 bg-white p-4">
                <h3 className="mb-3 flex items-center gap-1.5 text-[15px] font-semibold">
                  Post activity
                  <span title="Videos submitted per day across your campaigns." className="text-neutral-400">
                    <Info className="size-4" aria-label="Videos submitted per day across your campaigns." />
                  </span>
                </h3>
                {subs.isLoading ? <Skeleton className="h-28 w-full" /> : <ActivityHeatmap dates={submissions.map((s) => s.created_at)} weeks={18} />}
                <div className="mt-3 flex items-center justify-end gap-1.5 text-[11px] text-neutral-500">
                  Fewer
                  {['bg-zinc-100', 'bg-blue-200', 'bg-blue-400', 'bg-blue-600'].map((c) => (
                    <span key={c} className={cn('size-2.5 rounded-[3px]', c)} aria-hidden />
                  ))}
                  More
                </div>
              </section>
              <section className="flex items-center gap-3 rounded-2xl border border-zinc-200 bg-white p-4">
                <span className="grid size-9 place-items-center rounded-full bg-green-50 text-green-600">
                  <CheckCircle2 className="size-4" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold">Data is up to date</p>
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
    <section>
      <SectionHeader
        title="Top posts"
        sub="Approved videos from your creators"
        actions={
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
      />
      <div className="rounded-2xl border border-zinc-200 bg-white p-4">
        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="aspect-[9/16]" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <MiniEmpty icon={FileVideo} title="No posts yet" description="Videos appear here once you approve your first submission." action={<Link to="/brand/submissions"><Button variant="outline" size="sm">Go to submissions</Button></Link>} />
        ) : (
          <motion.ul layout className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <AnimatePresence>
              {items.map((s) => (
                <motion.li key={s.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="min-w-0">
                  <VideoThumb seed={s.id} src={s.video_url} title={s.caption} />
                  <p className="mt-1.5 truncate text-xs font-semibold text-neutral-800">{s.creator?.name}</p>
                  <p className="truncate text-[11px] text-neutral-500">{s.campaign?.title}</p>
                </motion.li>
              ))}
            </AnimatePresence>
          </motion.ul>
        )}
      </div>
    </section>
  )
}

const COLS = [
  { key: 'views', label: 'Views' },
  { key: 'engagement', label: 'Engagement' },
  { key: 'videos', label: 'Videos' },
  { key: 'approved', label: 'Approved' },
]

function TopCreators({ loading, applications, submissions }) {
  const [sort, setSort] = useState({ key: 'views', dir: 'desc' })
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
      return { ...r, views: r.creator.stats.views, engagement: r.creator.stats.engagement_rate, videos: mine.length, approved: mine.filter((s) => s.status === 'approved').length }
    })
  }, [applications, submissions])
  const sorted = [...rows].sort((a, b) => (sort.dir === 'desc' ? b[sort.key] - a[sort.key] : a[sort.key] - b[sort.key]))
  const toggle = (key) => setSort((s) => ({ key, dir: s.key === key && s.dir === 'desc' ? 'asc' : 'desc' }))

  return (
    <section>
      <SectionHeader title="Top creators" sub="Creators working on or applying to your campaigns" />
      <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white">
        {loading ? (
          <RowsSkeleton rows={4} className="p-4" />
        ) : rows.length === 0 ? (
          <MiniEmpty icon={Users} title="No creators yet" description="Creator performance shows up once creators apply to your campaigns." action={<Link to="/brand/discover"><Button variant="outline" size="sm">Find creators</Button></Link>} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-zinc-100 text-left text-xs text-neutral-500">
                  <th scope="col" className="w-14 px-4 py-3 font-medium">Rank</th>
                  <th scope="col" className="px-4 py-3 font-medium">Creator</th>
                  {COLS.map((c) => {
                    const active = sort.key === c.key
                    const Arrow = active && sort.dir === 'asc' ? ArrowUp : ArrowDown
                    return (
                      <th key={c.key} scope="col" aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'} className="px-4 py-3 text-right font-medium">
                        <button type="button" onClick={() => toggle(c.key)} className={cn('inline-flex items-center gap-1 hover:text-neutral-900', active && 'font-semibold text-neutral-900')}>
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
                  <motion.tr key={r.creator.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50">
                    <td className="px-4 py-3 font-semibold text-neutral-500">#{i + 1}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={r.creator.name} color={r.creator.avatar_color} size={32} />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-neutral-950">{r.creator.name}</p>
                          <p className="truncate text-xs text-neutral-500">@{r.creator.handle}</p>
                        </div>
                        <Pill tone={r.status === 'accepted' ? 'green' : 'blue'}>{r.status === 'accepted' ? 'Active' : 'Applied'}</Pill>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatCompact(r.views)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatPercent(r.engagement)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{r.videos}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{r.approved}</td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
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
      const followers = a.creator.platforms.reduce((s, p) => s + p.followers, 0) || 1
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
    <section>
      <SectionHeader title="Audience by country" sub={rows.length ? `Follower-weighted, based on ${basis}` : 'Where your creators’ viewers are'} />
      <div className="rounded-2xl border border-zinc-200 bg-white p-5">
        {loading ? (
          <RowsSkeleton rows={3} />
        ) : rows.length === 0 ? (
          <MiniEmpty icon={Globe2} title="No audience data yet" description="Audience data appears once creators join your campaigns." />
        ) : (
          <>
            <CountryBars rows={rows} />
            <p className="mt-4 border-t border-zinc-100 pt-3 text-xs text-neutral-500">{rows.length} countries tracked</p>
          </>
        )}
      </div>
    </section>
  )
}
