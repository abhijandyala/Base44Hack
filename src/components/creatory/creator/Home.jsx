// Creator Home: photo hero for the top job / recommendation, stat cards, "Get started" checklist,
// invitations, active jobs and recent messages as flat rows, then recommended campaigns.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, ArrowUpRight, Briefcase, Check, CheckCircle2, Mail, MessageSquare, Send, Store } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { bonusLabel, CONTENT_TYPE_LABELS, rateLabel, timeAgo } from '@/lib/creatory/format'
import { useSession } from '@/lib/creatory/session'
import { CampaignCard } from '../cards'
import { AppPage } from '../shell'
import { BrandLogo, Button, Card, CoverImage, EmptyState, ErrorState, PlatformIcon, ProgressBar, Skeleton, Stat, stagger, VerifiedBadge } from '../ui'
import { deliverableProgress, firstName, SubmissionPill, subsFor } from './shared'

export default function CreatorHome() {
  const { user } = useSession()
  const creator_id = user.creator_id
  const dash = useQuery({ queryKey: ['dashboard', 'creator', creator_id], queryFn: () => api.getCreatorDashboard({ creator_id }) })
  const d = dash.data

  return (
    <AppPage
      title={`Welcome back, ${firstName(user.name)}`}
      subtitle="Earn on the side making short videos for small brands, usually $10–$40 per video."
      actions={
        <Link to="/creator/marketplace" className="hidden sm:block">
          <Button variant="dark" leftIcon={Store}>
            Browse marketplace
          </Button>
        </Link>
      }
    >
      {dash.isError ? (
        <ErrorState error={dash.error} onRetry={() => dash.refetch()} />
      ) : (
        <div className="mx-auto max-w-[1240px] space-y-10">
          <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_300px]">
            <HeroTile dash={d} />
            <Stats dash={d} />
          </div>

          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_380px]">
            <div className="min-w-0 space-y-3">
              {d ? <GetStarted dash={d} /> : <Skeleton className="h-64 rounded-[28px]" />}
              <ActiveJobs dash={d} />
            </div>
            <aside className="min-w-0 space-y-3">
              <Invitations dash={d} creatorId={creator_id} />
              <MessagesPanel creatorId={creator_id} />
            </aside>
          </div>

          <Recommended dash={d} />
        </div>
      )}
    </AppPage>
  )
}

function PanelHead({ title, subtitle, action }) {
  return (
    <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-lg font-medium tracking-tight text-neutral-950">{title}</h2>
        {subtitle && <p className="text-[13px] text-neutral-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

function ViewAll({ to, children = 'View all' }) {
  return (
    <Link to={to}>
      <Button variant="soft" size="sm" rightIcon={ArrowUpRight}>
        {children}
      </Button>
    </Link>
  )
}

// ---------- Hero ----------
function heroSlides(d) {
  const seen = new Set()
  const slides = []
  const add = (campaign, kind, link) => {
    if (!campaign || seen.has(campaign.id)) return
    seen.add(campaign.id)
    slides.push({ campaign, kind, link })
  }
  for (const j of d.active_jobs) add(j.campaign, 'Active job', { to: '/creator/jobs/$campaignId', params: { campaignId: j.campaign_id } })
  for (const i of d.invitations) add(i.campaign, `${i.campaign?.brand?.name ?? 'A brand'} invited you`, { to: '/creator/marketplace/$campaignId', params: { campaignId: i.campaign_id } })
  for (const c of d.recommended) add(c, 'Recommended for you', { to: '/creator/marketplace/$campaignId', params: { campaignId: c.id } })
  return slides.slice(0, 6)
}

const photoPill = 'rounded-full border border-white/50 px-3 py-1 text-xs font-medium text-white backdrop-blur'
const photoRound = 'grid size-10 place-items-center rounded-2xl border border-white/40 bg-white/20 text-white backdrop-blur transition hover:bg-white/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white'

function HeroTile({ dash }) {
  const [index, setIndex] = useState(0)
  if (!dash) return <Skeleton className="h-[380px] rounded-[28px] sm:h-[420px]" />
  const slides = heroSlides(dash)
  if (!slides.length) {
    return (
      <Card className="grid h-[380px] place-items-center sm:h-[420px]">
        <EmptyState icon={Store} title="No campaigns yet" description="New listings from small brands show up here first." action={<ViewAll to="/creator/marketplace">Browse marketplace</ViewAll>} />
      </Card>
    )
  }
  const i = index % slides.length
  const { campaign: c, kind, link } = slides[i]
  const go = (delta) => setIndex((n) => (n + delta + slides.length) % slides.length)
  const tags = [CONTENT_TYPE_LABELS[c.content_type] ?? c.content_type, ...(c.categories ?? []).slice(0, 2)].filter(Boolean)

  return (
    <section aria-roledescription="carousel" aria-label="Featured campaigns" className="relative h-[380px] overflow-hidden rounded-[28px] bg-neutral-900 shadow-[0_18px_40px_-18px_rgba(40,30,80,0.35)] sm:h-[420px]">
      <AnimatePresence initial={false} mode="popLayout">
        <motion.div key={c.id} className="absolute inset-0" initial={{ opacity: 0, scale: 1.03 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.45, ease: 'easeOut' }}>
          <CoverImage seed={c.cover_seed} image={c.cover_url} className="absolute inset-0" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/30" />
        </motion.div>
      </AnimatePresence>

      <div className="relative flex h-full flex-col justify-between p-6 sm:p-7">
        <div className="flex items-start justify-between gap-3">
          <p className="text-[15px] font-medium text-white/90">{kind}</p>
          <Link to="/creator/marketplace" className="rounded-full border border-white/50 bg-white/25 px-4 py-1.5 text-xs font-medium text-white backdrop-blur transition hover:bg-white/40">
            View all
          </Link>
        </div>

        <div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={c.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }}>
              <Link {...link} className="group block max-w-xl">
                <h2 className="text-[28px] font-medium leading-[1.1] tracking-tight text-white drop-shadow-sm sm:text-[38px]">
                  {c.title}
                  <ArrowUpRight className="ml-2 inline size-6 opacity-0 transition group-hover:opacity-100" aria-hidden />
                </h2>
              </Link>
              <p className="mt-3 flex items-center gap-2 text-sm font-medium text-white/90">
                <BrandLogo brand={c.brand} size={24} />
                {c.brand?.name}
                {c.brand?.is_verified && <VerifiedBadge size={15} label="Verified brand" />}
              </p>
            </motion.div>
          </AnimatePresence>

          <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-white px-3.5 py-1.5 text-sm font-medium text-neutral-950 shadow-sm">
                {rateLabel(c.rate)}
                {bonusLabel(c.rate) && <span className="ml-1.5 text-xs text-neutral-500">{bonusLabel(c.rate)}</span>}
              </span>
              {tags.map((t) => (
                <span key={t} className={photoPill}>
                  {t}
                </span>
              ))}
              <span className="ml-1 flex -space-x-1.5">
                {c.platforms.map((p) => (
                  <PlatformIcon key={p} platform={p} size={26} />
                ))}
              </span>
            </div>
            {slides.length > 1 && (
              <div className="flex items-center gap-2">
                <span className="mr-1 text-xs font-medium tabular-nums text-white/75">
                  {i + 1} / {slides.length}
                </span>
                <button type="button" aria-label="Previous campaign" onClick={() => go(-1)} className={photoRound}>
                  <ArrowLeft className="size-5" strokeWidth={1.7} aria-hidden />
                </button>
                <button type="button" aria-label="Next campaign" onClick={() => go(1)} className={photoRound}>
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

// ---------- Stats ----------
function Stats({ dash }) {
  if (!dash)
    return (
      <div className="grid grid-cols-3 gap-2 sm:gap-3 xl:grid-cols-1">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-[132px] rounded-[28px]" />
        ))}
      </div>
    )
  return (
    <motion.div variants={stagger.container} initial="hidden" animate="show" className="grid grid-cols-3 gap-2 sm:gap-3 xl:grid-cols-1">
      <motion.div variants={stagger.item} className="flex">
        <Stat icon={Send} label="Applications" value={dash.totals.applied} className="flex-1" />
      </motion.div>
      <motion.div variants={stagger.item} className="flex">
        <Stat icon={Briefcase} label="Active jobs" value={dash.totals.active} className="flex-1" />
      </motion.div>
      <motion.div variants={stagger.item} className="flex">
        <Stat icon={CheckCircle2} label="Approved videos" value={dash.totals.approved_videos} className="flex-1" />
      </motion.div>
    </motion.div>
  )
}

// ---------- Get started ----------
function buildChecklist(d) {
  const c = d.creator
  const firstActive = d.active_jobs[0]?.campaign_id
  const jobHref = firstActive ? { to: '/creator/jobs/$campaignId', params: { campaignId: firstActive } } : { to: '/creator/jobs' }
  return [
    { key: 'profile', title: 'Complete your profile', description: 'Niches, platforms and a short bio so small brands can find you.', done: !!(c && c.bio && c.platforms?.length && c.categories?.length), link: { to: '/creator/profile' } },
    { key: 'apply', title: 'Apply to your first campaign', description: 'Pick a listing that fits and send a quick pitch.', done: d.applications.some((a) => a.status !== 'invited'), link: { to: '/creator/marketplace' } },
    { key: 'accepted', title: 'Get accepted', description: 'Brands review applicants and pick who films for them.', done: d.active_jobs.length > 0 || d.submissions.length > 0, link: { to: '/creator/jobs' } },
    { key: 'submit', title: 'Submit your first video', description: 'Upload your cut and a caption for the brand to review.', done: d.submissions.length > 0, link: jobHref },
    { key: 'approved', title: 'Get your first video approved', description: 'Approved videos build your track record on Creatory.', done: d.submissions.some((s) => s.status === 'approved'), link: { to: '/creator/jobs' } },
  ]
}

function GetStarted({ dash }) {
  const items = buildChecklist(dash)
  const doneCount = items.filter((i) => i.done).length
  const current = items.findIndex((i) => !i.done)
  if (current === -1) return null
  return (
    <Card as="section" aria-labelledby="get-started" className="p-5 sm:p-6">
      <PanelHead title={<span id="get-started">Get started</span>} subtitle={`${doneCount} of ${items.length} complete`} />
      <ProgressBar value={doneCount} max={items.length} className="mb-2" />
      <motion.ol variants={stagger.container} initial="hidden" animate="show" className="divide-y divide-neutral-900/5">
        {items.map((item, i) => {
          const state = item.done ? 'done' : i === current ? 'current' : 'todo'
          return (
            <motion.li key={item.key} variants={stagger.item} className="flex items-center gap-4 py-3.5">
              <span
                className={cn(
                  'grid size-9 shrink-0 place-items-center rounded-xl text-sm font-medium',
                  state === 'done' && 'bg-neutral-950 text-white',
                  state === 'current' && 'bg-blue-600 text-white',
                  state === 'todo' && 'border border-neutral-300/70 text-neutral-500',
                )}
              >
                {state === 'done' ? <Check className="size-4" aria-label="Done" /> : i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className={cn('text-[15px] font-medium', state === 'done' ? 'text-neutral-500 line-through decoration-neutral-300' : 'text-neutral-950')}>{item.title}</p>
                <p className="text-[13px] text-neutral-500">{item.description}</p>
              </div>
              {state === 'current' && (
                <Link {...item.link}>
                  <Button variant="black" size="sm">
                    Continue
                  </Button>
                </Link>
              )}
            </motion.li>
          )
        })}
      </motion.ol>
    </Card>
  )
}

// ---------- Invitations ----------
function Invitations({ dash, creatorId }) {
  const qc = useQueryClient()
  const accept = useMutation({
    mutationFn: (campaign_id) => api.applyToCampaign({ campaign_id, creator_id: creatorId }),
    onSuccess: ({ application }) => {
      toast.success(`You're on "${application.campaign?.title}". Check the brief and start filming.`)
      qc.invalidateQueries()
    },
    onError: (err) => toast.error(err.message),
  })
  if (!dash) return <Skeleton className="h-40 rounded-[28px]" />
  const invites = dash.invitations
  return (
    <Card as="section" className="p-5 sm:p-6">
      <PanelHead title="Invitations" subtitle="Brands that want you on their campaign" />
      {invites.length === 0 ? (
        <div className="flex items-start gap-3 py-1">
          <Mail className="size-6 shrink-0 text-neutral-900" strokeWidth={1.7} aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-neutral-900">No invites right now</p>
            <p className="text-[13px] text-neutral-500">Brands invite creators whose profiles match. A complete profile gets more invites.</p>
            <Link to="/creator/profile" className="mt-3 inline-block">
              <Button variant="outline" size="sm">
                Edit profile
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        <motion.ul variants={stagger.container} initial="hidden" animate="show" className="divide-y divide-neutral-900/5">
          {invites.map((inv) => {
            const c = inv.campaign
            return (
              <motion.li key={inv.id} variants={stagger.item} className="flex flex-col gap-3 py-3.5">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <CampaignThumb campaign={c} />
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-xs font-medium text-neutral-500">
                      {c.brand?.name} invited you
                      {c.brand?.is_verified && <VerifiedBadge size={13} label="Verified brand" />}
                    </p>
                    <p className="text-[15px] font-medium leading-snug text-neutral-950">{c.title}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[13px] text-neutral-500">
                      <span className="font-medium text-neutral-800">{rateLabel(c.rate)}</span>
                      <span>{CONTENT_TYPE_LABELS[c.content_type]}</span>
                      <span className="flex -space-x-1">
                        {c.platforms.map((p) => (
                          <PlatformIcon key={p} platform={p} size={18} />
                        ))}
                      </span>
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Link to="/creator/marketplace/$campaignId" params={{ campaignId: c.id }}>
                    <Button variant="outline" size="sm">
                      View
                    </Button>
                  </Link>
                  <Button variant="black" size="sm" loading={accept.isPending && accept.variables === c.id} disabled={accept.isPending} onClick={() => accept.mutate(c.id)}>
                    Accept invite
                  </Button>
                </div>
              </motion.li>
            )
          })}
        </motion.ul>
      )}
    </Card>
  )
}

function CampaignThumb({ campaign }) {
  return (
    <span className="relative shrink-0">
      <CoverImage seed={campaign.cover_seed} image={campaign.cover_url} className="size-14 rounded-2xl" />
      <BrandLogo brand={campaign.brand} size={22} className="absolute -bottom-1 -right-1 rounded-full ring-2 ring-white" />
    </span>
  )
}

// ---------- Active jobs ----------
function ActiveJobs({ dash }) {
  if (!dash) return <Skeleton className="h-40 rounded-[28px]" />
  const jobs = dash.active_jobs
  return (
    <Card as="section" className="p-5 sm:p-6">
      <PanelHead title="Active jobs" subtitle="Campaigns you're filming for" action={jobs.length > 0 && <ViewAll to="/creator/jobs" />} />
      {jobs.length === 0 ? (
        <EmptyState icon={Briefcase} title="No active jobs yet" description="Once a brand accepts you, the job lands here with its brief and upload form." action={<ViewAll to="/creator/marketplace">Find a campaign</ViewAll>} className="py-8" />
      ) : (
        <motion.ul variants={stagger.container} initial="hidden" animate="show" className="-mx-2 divide-y divide-neutral-900/5">
          {jobs.map((job) => {
            const c = job.campaign
            const subs = subsFor(dash.submissions, c.id)
            const latest = subs[0]
            const prog = deliverableProgress(c, subs)
            return (
              <motion.li key={job.id} variants={stagger.item}>
                <Link to="/creator/jobs/$campaignId" params={{ campaignId: c.id }} className="flex items-center gap-3 rounded-2xl px-2 py-3 transition hover:bg-white/70">
                  <CampaignThumb campaign={c} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-medium leading-snug text-neutral-950">{c.title}</p>
                    <p className="text-[13px] text-neutral-500">
                      {c.brand?.name} · {prog.approved}/{prog.total} videos approved
                    </p>
                  </div>
                  <div className="hidden text-right sm:block">{latest ? <SubmissionPill status={latest.status} /> : <span className="text-xs font-medium text-blue-600">Ready to film</span>}</div>
                  <ArrowRight className="size-5 shrink-0 text-neutral-500" strokeWidth={1.7} aria-hidden />
                </Link>
              </motion.li>
            )
          })}
        </motion.ul>
      )}
    </Card>
  )
}

// ---------- Messages ----------
function MessagesPanel({ creatorId }) {
  const q = useQuery({ queryKey: ['conversations', { role: 'creator', creator_id: creatorId }], queryFn: () => api.listConversations({ role: 'creator', creator_id: creatorId }) })
  const convs = (q.data?.conversations ?? []).slice(0, 6)
  return (
    <Card as="section" className="p-5 sm:p-6">
      <PanelHead title="Messages" subtitle="Most recent first" action={<ViewAll to="/creator/messages">Open inbox</ViewAll>} />
      {q.isPending ? (
        <div className="space-y-4 pt-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="size-9 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3 w-1/2" />
                <Skeleton className="h-3 w-4/5" />
              </div>
            </div>
          ))}
        </div>
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : convs.length === 0 ? (
        <EmptyState icon={MessageSquare} title="No messages yet" description="Brands you work with show up here." className="py-8" />
      ) : (
        <ul className="-mx-2 divide-y divide-neutral-900/5">
          {convs.map((c) => (
            <li key={c.id}>
              <Link to="/creator/messages" search={{ conversation: c.id }} className="flex items-center gap-3 rounded-2xl px-2 py-3 transition hover:bg-white/70">
                <BrandLogo brand={c.brand} size={36} className="rounded-full" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-neutral-950">{c.brand?.name}</span>
                  <span className={cn('block truncate text-[13px]', c.unread_count ? 'font-medium text-neutral-900' : 'text-neutral-500')}>
                    {c.last_message ? `${c.last_message.sender_role === 'creator' ? 'You' : c.brand?.name}: ${c.last_message.body}` : 'No messages yet'}
                  </span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <span className={cn('whitespace-nowrap text-[11px]', c.unread_count ? 'font-medium text-neutral-950' : 'text-neutral-400')}>{timeAgo(c.last_message?.created_at ?? c.updated_at)}</span>
                  {c.unread_count > 0 && <span className="grid min-w-[18px] place-items-center rounded-full bg-neutral-950 px-1 text-[10px] font-medium leading-[18px] text-white">{c.unread_count}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

// ---------- Recommended ----------
function Recommended({ dash }) {
  const list = dash?.recommended ?? []
  return (
    <section>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-medium tracking-tight text-neutral-950">Recommended for you</h2>
          <p className="text-[13px] text-neutral-500">Open campaigns from small brands that match your niches</p>
        </div>
        <ViewAll to="/creator/marketplace">Browse all</ViewAll>
      </div>
      {!dash ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[300px] rounded-[28px]" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <Card>
          <EmptyState icon={Store} title="You've seen everything" description="You've applied to every open campaign. New listings show up here first." className="py-10" />
        </Card>
      ) : (
        <motion.div variants={stagger.container} initial="hidden" animate="show" className="gap-3 sm:columns-2 xl:columns-3">
          {list.map((c) => (
            <motion.div key={c.id} variants={stagger.item} className="mb-3 break-inside-avoid">
              <CampaignCard campaign={c} to="/creator/marketplace/$campaignId" params={{ campaignId: c.id }} />
            </motion.div>
          ))}
        </motion.div>
      )}
    </section>
  )
}
