// Brand view of one campaign: status + actions, overview, and Applicants / Creators / Submissions tabs.
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ExternalLink,
  Film,
  MessageSquare,
  Rocket,
  SearchX,
  UserPlus,
  Users,
} from 'lucide-react'
import { useState } from 'react'
import { api } from '@/lib/creatory/api'
import { bonusLabel, CONTENT_TYPE_LABELS, formatCompact, formatDate, platformLabel, rateLabel, timeAgo } from '@/lib/creatory/format'
import { useSession } from '@/lib/creatory/session'
import { AppPage } from '@/components/creatory/shell'
import { Avatar, Button, CoverImage, EmptyState, ErrorState, PlatformIcon, Pill, SegmentedControl, Skeleton, Switch, VideoThumb } from '@/components/creatory/ui'
import { useCampaignActions } from './core/CampaignRow'
import { campaignStatus, countryName, MiniEmpty, RowsSkeleton } from './core/widgets'

const FIT_TONE = { great: 'dark', good: 'neutral', fair: 'neutral' }
const SUB_STATUS = { in_review: { label: 'In review', tone: 'neutral' }, approved: { label: 'Approved', tone: 'dark' }, changes_requested: { label: 'Changes requested', tone: 'neutral' } }

export default function BrandCampaignDetail() {
  const { campaignId } = useParams({ strict: false })
  const { user } = useSession()
  const q = useQuery({ queryKey: ['campaign', { campaign_id: campaignId }], queryFn: () => api.getCampaign({ campaign_id: campaignId }) })
  const campaign = q.data?.campaign

  if (q.isLoading) return <DetailSkeleton />
  if (q.isError || !campaign || campaign.brand_id !== user.brand_id) {
    return (
      <AppPage title="Campaign" subtitle="Campaign details">
        {q.isError && q.error?.code !== 'not_found' ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : (
          <EmptyState
            icon={SearchX}
            title="Campaign not found"
            description="It may have been removed, or it belongs to another brand."
            action={
              <Link to="/brand/campaigns">
                <Button variant="outline" leftIcon={ArrowLeft}>
                  Back to campaigns
                </Button>
              </Link>
            }
          />
        )}
      </AppPage>
    )
  }
  return <Detail campaign={campaign} />
}

function Detail({ campaign }) {
  const actions = useCampaignActions()
  const status = campaignStatus(campaign)
  const update = (patch, message) => actions.mutate({ campaign_id: campaign.id, patch, message })
  const archived = campaign.status === 'archived'
  const draft = campaign.status === 'draft'
  const tags = [CONTENT_TYPE_LABELS[campaign.content_type] ?? 'Campaign', ...campaign.platforms.map(platformLabel), ...(campaign.categories ?? [])]
  const stats = [
    { label: 'Applicants', value: campaign.applicants_count },
    { label: 'Creators', value: `${campaign.creators_count}/${campaign.spots}` },
    { label: 'Videos each', value: (campaign.deliverables ?? []).reduce((s, d) => s + d.count, 0) },
  ]

  return (
    <AppPage
      title={campaign.title}
      subtitle={`${CONTENT_TYPE_LABELS[campaign.content_type] ?? 'Campaign'} · created ${timeAgo(campaign.created_at)}`}
      actions={
        <>
          {campaign.status === 'active' && (
            <span className="flex h-10 items-center rounded-full border border-white/80 bg-white/70 px-4 shadow-sm backdrop-blur">
              <Switch checked={campaign.is_on_marketplace} onChange={(v) => update({ is_on_marketplace: v }, v ? 'Listed on the marketplace' : 'Hidden from the marketplace')} label="On marketplace" />
            </span>
          )}
          {draft ? (
            <Button variant="primary" leftIcon={Rocket} loading={actions.isPending} onClick={() => update({ status: 'active', is_on_marketplace: true }, 'Campaign published to the marketplace')}>
              Publish
            </Button>
          ) : (
            <Button variant="outline" leftIcon={archived ? ArchiveRestore : Archive} disabled={actions.isPending} onClick={() => update({ status: archived ? 'active' : 'archived' }, archived ? 'Campaign restored' : 'Campaign archived')}>
              {archived ? 'Unarchive' : 'Archive'}
            </Button>
          )}
          <Link to="/campaigns/$campaignId" params={{ campaignId: campaign.id }}>
            <Button variant="outline" leftIcon={ExternalLink}>
              Public listing
            </Button>
          </Link>
        </>
      }
    >
      <div className="mx-auto max-w-[1240px] space-y-3">
        {/* Photo header */}
        <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="relative isolate overflow-hidden rounded-[28px] bg-neutral-900 text-white shadow-[0_18px_40px_-18px_rgba(40,30,80,0.45)]">
          <CoverImage seed={campaign.cover_seed ?? campaign.id} image={campaign.cover_url} className="absolute inset-0 -z-10">
            <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/15 to-black/70" />
          </CoverImage>
          <div className="flex min-h-[300px] flex-col gap-6 p-6 sm:min-h-[340px]">
            <div className="flex items-start justify-between gap-3">
              <Link to="/brand/campaigns" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/40 bg-white/20 px-3.5 text-sm font-medium backdrop-blur transition hover:bg-white/35">
                <ArrowLeft className="size-4" aria-hidden /> All campaigns
              </Link>
              <span className="inline-flex items-center rounded-full border border-white/50 px-3 py-1 text-xs font-medium backdrop-blur">{status.label}</span>
            </div>
            <div className="mt-auto flex flex-wrap items-end justify-between gap-6">
              <div className="min-w-0">
                <p className="text-sm text-white/80">Rate shown to creators</p>
                <p className="mt-1 text-[40px] font-medium leading-none tracking-tight">{rateLabel(campaign.rate)}</p>
                <p className="mt-2 flex items-center gap-1.5 text-sm text-white/80">
                  <CalendarDays className="size-4" aria-hidden />
                  {formatDate(campaign.starts_at)} → {campaign.ends_at ? formatDate(campaign.ends_at) : 'Ongoing'}
                  {bonusLabel(campaign.rate) && <span>· {bonusLabel(campaign.rate)}</span>}
                </p>
                <ul className="mt-4 flex flex-wrap gap-1.5">
                  {tags.map((t) => (
                    <li key={t} className="rounded-full border border-white/50 px-3 py-1 text-xs font-medium backdrop-blur">
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
              <dl className="flex gap-6 sm:gap-8">
                {stats.map((s) => (
                  <div key={s.label} className="flex flex-col-reverse text-right">
                    <dt className="text-xs text-white/75">{s.label}</dt>
                    <dd className="text-[32px] font-medium leading-none tabular-nums tracking-tight">{s.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </motion.section>

        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-3">
            <Overview campaign={campaign} />
            <PeopleTabs campaign={campaign} />
          </div>
          <Details campaign={campaign} />
        </div>
      </div>
    </AppPage>
  )
}

function Overview({ campaign }) {
  const shots = campaign.shot_list ?? []
  return (
    <section className="rounded-[28px] border border-white/80 bg-white/70 shadow-[0_10px_30px_-12px_rgba(40,30,80,0.12)] backdrop-blur-xl p-6">
      <h3 className="text-lg font-medium tracking-tight text-neutral-950">Brief</h3>
      <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-neutral-700">{campaign.description || 'No brief yet.'}</p>
      {shots.length > 0 && (
        <>
          <h3 className="mt-6 text-lg font-medium tracking-tight text-neutral-950">What to film</h3>
          <ol className="mt-2 space-y-1.5">
            {shots.map((s, i) => (
              <li key={i} className="flex gap-2.5 text-sm text-neutral-700">
                <span className="w-5 shrink-0 text-sm font-semibold tabular-nums text-neutral-950">{i + 1}.</span>
                {s}
              </li>
            ))}
          </ol>
        </>
      )}
      <h3 className="mt-6 text-lg font-medium tracking-tight text-neutral-950">Deliverables</h3>
      <ul className="mt-2 flex flex-wrap gap-2">
        {(campaign.deliverables ?? []).map((d) => (
          <li key={d.platform} className="flex items-center gap-2 rounded-full border border-neutral-300/70 bg-white/60 py-1 pl-1 pr-3.5 text-sm">
            <PlatformIcon platform={d.platform} size={26} />
            <span className="font-medium">{d.count}</span>
            <span className="text-neutral-500">
              {platformLabel(d.platform)} video{d.count === 1 ? '' : 's'}
            </span>
          </li>
        ))}
        {!(campaign.deliverables ?? []).length && <li className="text-sm text-neutral-500">No deliverables set.</li>}
      </ul>
    </section>
  )
}

function Details({ campaign }) {
  const req = campaign.requirements ?? {}
  const rows = [
    { label: 'Rate shown on listing', value: [rateLabel(campaign.rate), bonusLabel(campaign.rate)].filter(Boolean).join(' · ') },
    { label: 'Dates', value: `${formatDate(campaign.starts_at)} → ${campaign.ends_at ? formatDate(campaign.ends_at) : 'Ongoing'}` },
    { label: 'Minimum followers', value: req.min_followers ? `${formatCompact(req.min_followers)}+` : 'Any' },
    { label: 'Locations', value: (req.locations ?? []).map(countryName).join(', ') || 'Anywhere' },
    { label: 'Minimum age', value: req.age_min ? `${req.age_min}+` : 'Any' },
    { label: 'Creator spots', value: campaign.spots },
  ]
  return (
    <aside className="space-y-3 lg:sticky lg:top-4 lg:self-start">
      <section className="rounded-[28px] border border-white/80 bg-white/70 shadow-[0_10px_30px_-12px_rgba(40,30,80,0.12)] backdrop-blur-xl p-6">
        <h3 className="text-lg font-medium tracking-tight text-neutral-950">Details</h3>
        <dl className="mt-2 divide-y divide-neutral-900/5">
          {rows.map((r) => (
            <div key={r.label} className="flex items-start gap-3 py-3">
              <dt className="flex-1 text-sm text-neutral-500">{r.label}</dt>
              <dd className="max-w-[60%] text-right text-sm font-medium text-neutral-900">{r.value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-xs text-neutral-500">The rate is listing info for creators. Creatory doesn’t process payments.</p>
      </section>
      <section className="rounded-[28px] border border-white/80 bg-white/70 shadow-[0_10px_30px_-12px_rgba(40,30,80,0.12)] backdrop-blur-xl p-6">
        <h3 className="text-lg font-medium tracking-tight text-neutral-950">Categories & platforms</h3>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {campaign.categories.map((c) => (
            <Pill key={c}>{c}</Pill>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {campaign.platforms.map((p) => (
            <span key={p} className="flex items-center gap-2 text-sm text-neutral-700">
              <PlatformIcon platform={p} size={28} /> {platformLabel(p)}
            </span>
          ))}
        </div>
      </section>
    </aside>
  )
}

function PeopleTabs({ campaign }) {
  const [tab, setTab] = useState('applicants')
  const apps = useQuery({ queryKey: ['applications', { campaign_id: campaign.id }], queryFn: () => api.listApplications({ campaign_id: campaign.id }) })
  const subs = useQuery({ queryKey: ['submissions', { campaign_id: campaign.id }], queryFn: () => api.listSubmissions({ campaign_id: campaign.id }) })
  const all = apps.data?.applications ?? []
  const applicants = all.filter((a) => a.status === 'applied' || a.status === 'invited')
  const accepted = all.filter((a) => a.status === 'accepted')
  const submissions = subs.data?.submissions ?? []
  const tabs = [
    { value: 'applicants', label: 'Applicants', icon: UserPlus, count: apps.isLoading ? null : applicants.length },
    { value: 'creators', label: 'Creators', icon: Users, count: apps.isLoading ? null : accepted.length },
    { value: 'submissions', label: 'Submissions', icon: Film, count: subs.isLoading ? null : submissions.length },
  ]
  const loading = tab === 'submissions' ? subs.isLoading : apps.isLoading
  const error = tab === 'submissions' ? subs.error : apps.error

  return (
    <section className="rounded-[28px] border border-white/80 bg-white/70 shadow-[0_10px_30px_-12px_rgba(40,30,80,0.12)] backdrop-blur-xl">
      <div className="overflow-x-auto px-5 pt-5">
        <SegmentedControl options={tabs} value={tab} onChange={setTab} />
      </div>
      <div className="p-3">
        {loading ? (
          <RowsSkeleton rows={3} />
        ) : error ? (
          <ErrorState error={error} onRetry={() => (tab === 'submissions' ? subs.refetch() : apps.refetch())} />
        ) : (
          <AnimatePresence mode="wait">
            <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
              {tab === 'applicants' && <ApplicantsList campaign={campaign} items={applicants} />}
              {tab === 'creators' && <CreatorsList items={accepted} />}
              {tab === 'submissions' && <SubmissionsGrid campaign={campaign} items={submissions} />}
            </motion.div>
          </AnimatePresence>
        )}
      </div>
    </section>
  )
}

function FooterLink({ to, search, children }) {
  return (
    <div className="flex justify-end px-2 pt-2">
      <Link to={to} search={search} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-neutral-950 px-4 text-sm font-medium text-white transition hover:bg-neutral-800">
        {children} <ArrowRight className="size-4" aria-hidden />
      </Link>
    </div>
  )
}

function ApplicantsList({ campaign, items }) {
  if (!items.length) {
    return (
      <MiniEmpty
        icon={UserPlus}
        title="No applicants yet"
        description={campaign.status === 'active' && campaign.is_on_marketplace ? 'Creators who apply from the marketplace show up here.' : 'List the campaign on the marketplace so creators can apply.'}
        action={
          <Link to="/brand/discover">
            <Button variant="outline" size="sm">
              Find creators
            </Button>
          </Link>
        }
      />
    )
  }
  return (
    <>
      <ul className="divide-y divide-neutral-900/5">
        {items.map((a) => (
          <li key={a.id} className="flex items-start gap-3 px-2 py-3">
            <Avatar name={a.creator?.name} color={a.creator?.avatar_color} src={a.creator?.cover_url} size={40} platforms={a.creator?.platforms.map((p) => p.platform)} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-neutral-950">{a.creator?.name}</span>
                <span className="text-xs text-neutral-500">@{a.creator?.handle}</span>
                {a.status === 'invited' ? <Pill tone="neutral">Invited</Pill> : <Pill tone={FIT_TONE[a.fit] ?? 'neutral'} className="capitalize">{a.fit} fit</Pill>}
              </div>
              {a.pitch && <p className="mt-1 line-clamp-2 text-sm text-neutral-600">“{a.pitch}”</p>}
            </div>
            <span className="shrink-0 text-xs text-neutral-500">{timeAgo(a.created_at)}</span>
          </li>
        ))}
      </ul>
      <FooterLink to="/brand/applicants" search={{ campaign: campaign.id }}>
        Review applicants
      </FooterLink>
    </>
  )
}

function CreatorsList({ items }) {
  if (!items.length) return <MiniEmpty icon={Users} title="No creators yet" description="Creators you accept appear here." />
  return (
    <ul className="divide-y divide-neutral-900/5">
      {items.map((a) => {
        const followers = a.creator?.platforms.reduce((s, p) => s + p.followers, 0) ?? 0
        return (
          <li key={a.id} className="flex items-center gap-3 px-2 py-3">
            <Avatar name={a.creator?.name} color={a.creator?.avatar_color} src={a.creator?.cover_url} size={40} platforms={a.creator?.platforms.map((p) => p.platform)} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-neutral-950">{a.creator?.name}</p>
              <p className="text-xs text-neutral-500">
                {formatCompact(followers)} followers · {a.creator?.location}
              </p>
            </div>
            <Link to="/brand/messages" search={{ creator: a.creator_id }}>
              <Button variant="outline" size="sm" leftIcon={MessageSquare}>
                Message
              </Button>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

function SubmissionsGrid({ campaign, items }) {
  if (!items.length) return <MiniEmpty icon={Film} title="No videos yet" description="Videos from accepted creators land here for review." />
  return (
    <>
      <ul className="grid grid-cols-2 gap-3 p-2 sm:grid-cols-3 md:grid-cols-4">
        {items.map((s) => {
          const st = SUB_STATUS[s.status] ?? { label: s.status, tone: 'neutral' }
          return (
            <li key={s.id} className="min-w-0">
              <VideoThumb seed={s.id} src={s.video_url} image={s.creator?.cover_url} title={s.caption} className="rounded-2xl" />
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="truncate text-xs font-medium text-neutral-800">{s.creator?.name}</span>
                <Pill tone={st.tone} className="px-2 text-[10px]">
                  {st.label}
                </Pill>
              </div>
            </li>
          )
        })}
      </ul>
      <FooterLink to="/brand/submissions" search={{ campaign: campaign.id }}>
        Review submissions
      </FooterLink>
    </>
  )
}

function DetailSkeleton() {
  return (
    <AppPage title="Campaign" subtitle="Loading…">
      <div className="mx-auto max-w-[1240px] space-y-3" aria-busy="true">
        <Skeleton className="h-[320px] rounded-[28px] bg-white/70" />
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
          <Skeleton className="h-64 rounded-[28px] bg-white/70" />
          <Skeleton className="h-64 rounded-[28px] bg-white/70" />
        </div>
      </div>
    </AppPage>
  )
}
