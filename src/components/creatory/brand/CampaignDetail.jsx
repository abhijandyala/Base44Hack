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
  Clapperboard,
  ExternalLink,
  Film,
  MapPin,
  MessageSquare,
  Rocket,
  SearchX,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react'
import { useState } from 'react'
import { api } from '@/lib/creatory/api'
import { bonusLabel, CONTENT_TYPE_LABELS, formatCompact, formatDate, platformLabel, rateLabel, timeAgo } from '@/lib/creatory/format'
import { useSession } from '@/lib/creatory/session'
import { AppPage } from '@/components/creatory/shell'
import { Avatar, Button, CoverImage, EmptyState, ErrorState, PlatformIcon, Pill, Skeleton, Switch, UnderlineTabs, VideoThumb } from '@/components/creatory/ui'
import { useCampaignActions } from './core/CampaignRow'
import { campaignStatus, countryName, MiniEmpty, RowsSkeleton } from './core/widgets'

const FIT_TONE = { great: 'green', good: 'blue', fair: 'orange' }
const SUB_STATUS = { in_review: { label: 'In review', tone: 'blue' }, approved: { label: 'Approved', tone: 'green' }, changes_requested: { label: 'Changes requested', tone: 'orange' } }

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
                <Button variant="black" leftIcon={ArrowLeft}>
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

  return (
    <AppPage
      title={campaign.title}
      subtitle={`${CONTENT_TYPE_LABELS[campaign.content_type] ?? 'Campaign'} · created ${timeAgo(campaign.created_at)}`}
      actions={
        <Link to="/campaigns/$campaignId" params={{ campaignId: campaign.id }} className="hidden sm:block">
          <Button variant="outline" leftIcon={ExternalLink}>
            View public listing
          </Button>
        </Link>
      }
    >
      <div className="mx-auto max-w-[1240px] space-y-6">
        <Link to="/brand/campaigns" className="inline-flex items-center gap-1.5 text-sm font-medium text-neutral-500 transition hover:text-neutral-900">
          <ArrowLeft className="size-4" aria-hidden /> All campaigns
        </Link>

        {/* Header card */}
        <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="overflow-hidden rounded-[20px] border border-zinc-200 bg-white">
          <CoverImage seed={campaign.cover_seed} className="h-28 sm:h-32">
            <div className="absolute bottom-3 left-4 flex gap-1">
              {campaign.platforms.map((p) => (
                <PlatformIcon key={p} platform={p} size={26} />
              ))}
            </div>
          </CoverImage>
          <div className="flex flex-wrap items-center gap-4 p-5">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-semibold tracking-tight text-neutral-950">{campaign.title}</h2>
                <Pill tone={status.tone}>{status.label}</Pill>
              </div>
              <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-neutral-500">
                <span className="font-semibold text-neutral-900">
                  {rateLabel(campaign.rate)}
                  {bonusLabel(campaign.rate) && <span className="font-normal text-neutral-500"> · {bonusLabel(campaign.rate)}</span>}
                </span>
                <span className="flex items-center gap-1.5">
                  <CalendarDays className="size-4" aria-hidden />
                  {formatDate(campaign.starts_at)} → {campaign.ends_at ? formatDate(campaign.ends_at) : 'Ongoing'}
                </span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {campaign.status === 'active' && (
                <div className="flex items-center gap-2 rounded-xl border border-zinc-200 px-3 py-1.5">
                  <Switch checked={campaign.is_on_marketplace} onChange={(v) => update({ is_on_marketplace: v }, v ? 'Listed on the marketplace' : 'Hidden from the marketplace')} label="On marketplace" />
                </div>
              )}
              {draft ? (
                <Button variant="black" leftIcon={Rocket} loading={actions.isPending} onClick={() => update({ status: 'active', is_on_marketplace: true }, 'Campaign published to the marketplace')}>
                  Publish
                </Button>
              ) : (
                <Button variant="outline" leftIcon={archived ? ArchiveRestore : Archive} disabled={actions.isPending} onClick={() => update({ status: archived ? 'active' : 'archived' }, archived ? 'Campaign restored' : 'Campaign archived')}>
                  {archived ? 'Unarchive' : 'Archive'}
                </Button>
              )}
              <Link to="/campaigns/$campaignId" params={{ campaignId: campaign.id }} className="sm:hidden">
                <Button variant="outline" leftIcon={ExternalLink}>
                  Public listing
                </Button>
              </Link>
            </div>
          </div>
          <dl className="grid grid-cols-3 border-t border-zinc-100">
            {[
              { label: 'Applicants', value: campaign.applicants_count, icon: UserPlus },
              { label: 'Creators', value: `${campaign.creators_count} / ${campaign.spots}`, icon: Users },
              { label: 'Videos per creator', value: (campaign.deliverables ?? []).reduce((s, d) => s + d.count, 0), icon: Film },
            ].map((s) => (
              <div key={s.label} className="flex items-center gap-3 border-r border-zinc-100 px-5 py-3 last:border-r-0">
                <s.icon className="hidden size-4 text-neutral-400 sm:block" aria-hidden />
                <div>
                  <dt className="text-xs text-neutral-500">{s.label}</dt>
                  <dd className="text-lg font-bold tabular-nums text-neutral-950">{s.value}</dd>
                </div>
              </div>
            ))}
          </dl>
        </motion.section>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-6">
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
    <section className="rounded-2xl border border-zinc-200 bg-white p-5">
      <h3 className="text-[15px] font-semibold text-neutral-950">Brief</h3>
      <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-neutral-700">{campaign.description || 'No brief yet.'}</p>
      {shots.length > 0 && (
        <>
          <h3 className="mt-5 text-[15px] font-semibold text-neutral-950">What to film</h3>
          <ol className="mt-2 space-y-1.5">
            {shots.map((s, i) => (
              <li key={i} className="flex gap-2.5 text-sm text-neutral-700">
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-zinc-100 text-[11px] font-bold text-neutral-600">{i + 1}</span>
                {s}
              </li>
            ))}
          </ol>
        </>
      )}
      <h3 className="mt-5 text-[15px] font-semibold text-neutral-950">Deliverables</h3>
      <ul className="mt-2 flex flex-wrap gap-2">
        {(campaign.deliverables ?? []).map((d) => (
          <li key={d.platform} className="flex items-center gap-2 rounded-xl border border-zinc-200 px-3 py-2 text-sm">
            <PlatformIcon platform={d.platform} size={20} />
            <span className="font-semibold">{d.count}</span>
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
    { icon: Sparkles, label: 'Rate shown on listing', value: [rateLabel(campaign.rate), bonusLabel(campaign.rate)].filter(Boolean).join(' · ') },
    { icon: CalendarDays, label: 'Dates', value: `${formatDate(campaign.starts_at)} → ${campaign.ends_at ? formatDate(campaign.ends_at) : 'Ongoing'}` },
    { icon: Users, label: 'Minimum followers', value: req.min_followers ? `${formatCompact(req.min_followers)}+` : 'Any' },
    { icon: MapPin, label: 'Locations', value: (req.locations ?? []).map(countryName).join(', ') || 'Anywhere' },
    { icon: UserCheck, label: 'Minimum age', value: req.age_min ? `${req.age_min}+` : 'Any' },
    { icon: Clapperboard, label: 'Creator spots', value: campaign.spots },
  ]
  return (
    <aside className="space-y-4 lg:sticky lg:top-0 lg:self-start">
      <section className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h3 className="text-[15px] font-semibold text-neutral-950">Details</h3>
        <dl className="mt-3 divide-y divide-zinc-100">
          {rows.map((r) => (
            <div key={r.label} className="flex items-start gap-3 py-2.5">
              <r.icon className="mt-0.5 size-4 shrink-0 text-neutral-400" aria-hidden />
              <dt className="flex-1 text-sm text-neutral-500">{r.label}</dt>
              <dd className="max-w-[55%] text-right text-sm font-semibold text-neutral-900">{r.value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 rounded-lg bg-zinc-50 px-3 py-2 text-xs text-neutral-500">The rate is listing info for creators. Creatory doesn’t process payments.</p>
      </section>
      <section className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h3 className="text-[15px] font-semibold text-neutral-950">Categories & platforms</h3>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {campaign.categories.map((c) => (
            <Pill key={c}>{c}</Pill>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {campaign.platforms.map((p) => (
            <span key={p} className="flex items-center gap-1.5 text-sm text-neutral-700">
              <PlatformIcon platform={p} size={18} /> {platformLabel(p)}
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
    <section className="rounded-2xl border border-zinc-200 bg-white">
      <UnderlineTabs tabs={tabs} value={tab} onChange={setTab} className="px-5 pt-3" />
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
    <div className="flex justify-end border-t border-zinc-100 px-2 pt-3">
      <Link to={to} search={search} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold text-blue-600 transition hover:bg-blue-50">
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
      <ul className="divide-y divide-zinc-100">
        {items.map((a) => (
          <li key={a.id} className="flex items-start gap-3 px-2 py-3">
            <Avatar name={a.creator?.name} color={a.creator?.avatar_color} size={40} platforms={a.creator?.platforms.map((p) => p.platform)} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-neutral-950">{a.creator?.name}</span>
                <span className="text-xs text-neutral-500">@{a.creator?.handle}</span>
                {a.status === 'invited' ? <Pill tone="purple">Invited</Pill> : <Pill tone={FIT_TONE[a.fit] ?? 'neutral'} className="capitalize">{a.fit} fit</Pill>}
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
    <ul className="divide-y divide-zinc-100">
      {items.map((a) => {
        const followers = a.creator?.platforms.reduce((s, p) => s + p.followers, 0) ?? 0
        return (
          <li key={a.id} className="flex items-center gap-3 px-2 py-3">
            <Avatar name={a.creator?.name} color={a.creator?.avatar_color} size={40} platforms={a.creator?.platforms.map((p) => p.platform)} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-neutral-950">{a.creator?.name}</p>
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
              <VideoThumb seed={s.id} src={s.video_url} title={s.caption} />
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="truncate text-xs font-semibold text-neutral-800">{s.creator?.name}</span>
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
      <div className="mx-auto max-w-[1240px] space-y-6" aria-busy="true">
        <Skeleton className="h-4 w-28 rounded-md" />
        <div className="overflow-hidden rounded-[20px] border border-zinc-200">
          <Skeleton className="h-32 rounded-none" />
          <div className="space-y-2 p-5">
            <Skeleton className="h-6 w-1/2 rounded-md" />
            <Skeleton className="h-4 w-1/3 rounded-md" />
          </div>
        </div>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      </div>
    </AppPage>
  )
}
