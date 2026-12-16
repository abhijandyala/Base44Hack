// Creator Home: one page instead of separate boxes (docs/design/creator-home-references.md).
// Greeting → money band (big number + Tally-style chart) → one "do this next" line →
// jobs by stage beside a plain inbox → jobs for things you own. Money comes from lib/creatory/earnings.js.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { motion } from 'framer-motion'
import { ArrowRight, ArrowUpRight, Check, Plus, Store } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { jobLedger, money, moneySeries, moneySummary } from '@/lib/creatory/earnings'
import { timeAgo } from '@/lib/creatory/format'
import { useSession } from '@/lib/creatory/session'
import { CampaignCard } from '../cards'
import { PixelBubbles } from '../landing/ui'
import { AppPage } from '../shell'
import { BrandLogo, Button, Card, CoverImage, EmptyState, ErrorState, Skeleton, stagger } from '../ui'
import { firstName } from './shared'

export default function CreatorHome() {
  const { user } = useSession()
  const creator_id = user.creator_id
  const dash = useQuery({ queryKey: ['dashboard', 'creator', creator_id], queryFn: () => api.getCreatorDashboard({ creator_id }) })
  const d = dash.data
  const ledger = useMemo(() => (d ? jobLedger(d) : []), [d])
  const sum = useMemo(() => moneySummary(ledger), [ledger])

  return (
    <AppPage
      title={<Greeting name={firstName(user.name)} coming={d ? sum.coming : null} />}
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
        <div className="space-y-10">
          <MoneyBand dash={d} ledger={ledger} sum={sum} />
          <NextUp dash={d} ledger={ledger} />
          <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_360px]">
            <JobStages dash={d} ledger={ledger} />
            <Inbox dash={d} creatorId={creator_id} />
          </div>
          <Recommended dash={d} />
        </div>
      )}
      <ProfilePill missing={user.method === 'demo' ? [] : user.creator_missing ?? []} />
    </AppPage>
  )
}

// ---------- Greeting (Nomio: one sentence, mixed weights) ----------
function Greeting({ name, coming }) {
  return (
    <span className="font-light text-neutral-600">
      Welcome back <span className="font-medium text-neutral-950">{name}</span>
      {coming > 0 ? (
        <>
          , <span className="font-medium text-neutral-950">{money(coming)}</span> is coming your way.
        </>
      ) : (
        <>, here’s how things stand.</>
      )}
    </span>
  )
}

// ---------- Money band (Nixtio band + Tally chart) ----------
function MoneyBand({ dash, ledger, sum }) {
  const [range, setRange] = useState('2w')
  const points = useMemo(() => moneySeries(ledger, range), [ledger, range])
  if (!dash) return <Skeleton className="h-[420px] rounded-card lg:h-[380px]" />
  const headline = sum.coming > 0 ? sum.coming : sum.approved
  const next = nextMoney(ledger)
  return (
    <section aria-label="Your money" className="relative overflow-hidden rounded-card bg-vc-800 text-white">
      <PixelBubbles seed={11} block={8} className="absolute inset-0 size-full opacity-70" />
      <div className="absolute inset-0 bg-gradient-to-r from-vc-950/70 via-vc-950/35 to-vc-950/10" aria-hidden />
      <div className="relative grid gap-8 p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)] lg:gap-12">
        <div className="flex min-w-0 flex-col">
          <h2 className="text-lg font-medium text-white/85">{sum.coming > 0 ? 'Coming your way' : 'Earned so far'}</h2>
          <BigMoney value={headline} />
          <dl className="mt-6 divide-y divide-white/15 border-y border-white/15">
            <LegendRow mark="solid" label="Approved" value={sum.approved} />
            <LegendRow mark="soft" label="In review" value={sum.inReview} />
            <LegendRow mark="dashed" label="Still to film" value={sum.toFilm} />
          </dl>
          {next && (
            <Link {...next.link} className="group mt-auto flex items-center gap-3 pt-6">
              <BrandLogo brand={next.brand} size={32} className="rounded-full ring-2 ring-white/30" />
              <span className="min-w-0 flex-1 text-[15px] leading-snug">
                <span className="font-medium">Next {money(next.amount)}</span> <span className="text-white/75">{next.text}</span>
              </span>
              <ArrowRight className="size-5 shrink-0 transition group-hover:translate-x-0.5" aria-hidden />
            </Link>
          )}
        </div>
        <div className="flex min-w-0 flex-col">
          <div className="mb-4 flex justify-end">
            <RangeSwitch value={range} onChange={setRange} />
          </div>
          <MoneyChart points={points} range={range} empty={sum.approved + sum.inReview === 0} />
        </div>
      </div>
    </section>
  )
}

function BigMoney({ value }) {
  const [whole, cents] = money(value, { cents: true }).split('.')
  return (
    <p className="mt-1 text-[56px] font-medium leading-none tracking-tight sm:text-[72px]">
      {whole}
      <span className="text-white/40">.{cents}</span>
    </p>
  )
}

function LegendRow({ mark, label, value }) {
  return (
    <div className="flex items-center gap-3 py-3">
      <span
        className={cn(
          'size-3 shrink-0 rounded-full',
          mark === 'solid' && 'bg-white',
          mark === 'soft' && 'bg-vc-200',
          mark === 'dashed' && 'border-[1.5px] border-dashed border-white',
        )}
        aria-hidden
      />
      <dt className="flex-1 text-[15px] text-white/85">{label}</dt>
      <dd className="text-[15px] font-medium tabular-nums">{money(value)}</dd>
    </div>
  )
}

function RangeSwitch({ value, onChange }) {
  const opts = [
    { value: '2w', label: '2 weeks' },
    { value: '3m', label: '3 months' },
  ]
  return (
    <div role="tablist" aria-label="Chart range" className="inline-flex rounded-full border border-white/25 bg-white/10 p-1 backdrop-blur">
      {opts.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn('h-8 rounded-full px-3.5 text-sm font-medium transition', value === o.value ? 'bg-white text-vc-900' : 'text-white/80 hover:text-white')}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

const DAY_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

// Lollipop chart: each stem is cumulative money from videos sent by that day/week (past and today only).
function MoneyChart({ points, range, empty }) {
  const max = Math.max(1, ...points.map((p) => p.value))
  const H = 200
  return (
    <div className="relative flex-1">
      {empty && <p className="absolute inset-x-0 top-16 text-center text-lg font-medium text-white/90">Your first approved video shows up here.</p>}
      <div className="flex items-end justify-between gap-1" style={{ height: H + 44 }}>
        {points.map((p) => {
          const h = empty ? 0 : Math.round((p.value / max) * (H - 16))
          return (
            <div key={p.i} className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end">
              {p.today && !empty && (
                <span className="absolute z-10 whitespace-nowrap rounded-full bg-white px-2.5 py-1 text-[13px] font-medium text-vc-900 shadow-lg" style={{ bottom: h + 44 + 24 }}>
                  {money(p.value)}
                </span>
              )}
              <span
                className={cn(
                  'relative z-[1] shrink-0 rounded-full',
                  p.value === 0 || empty ? 'size-2 bg-white/35' : p.filmed > p.approved && p.today ? 'size-4 bg-white ring-4 ring-white/25' : 'size-3.5 bg-white',
                )}
              />
              <span className="w-0 shrink-0 border-l-2 border-white/45" style={{ height: h }} />
              <span
                className={cn(
                  'mt-3 grid h-6 w-full max-w-8 place-items-center rounded-full text-[11px] font-medium sm:h-8 sm:text-[13px]',
                  p.today ? 'bg-white text-vc-900' : 'text-white/85 sm:bg-white/10',
                )}
              >
                {range === '2w' ? DAY_LETTER[p.date.getDay()] : p.date.getDate()}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function nextMoney(ledger) {
  const review = ledger.find((j) => j.inReview.length)
  if (review) return { amount: review.per, brand: review.campaign.brand, text: `when ${review.campaign.brand?.name ?? 'the brand'} approves your video`, link: jobLink(review) }
  const filming = ledger.find((j) => j.toFilm > 0)
  if (filming) return { amount: filming.per, brand: filming.campaign.brand, text: `when you film your next ${filming.campaign.title} video`, link: jobLink(filming) }
  return null
}

const jobLink = (j) => ({ to: '/creator/jobs/$campaignId', params: { campaignId: j.campaign.id } })

// ---------- Do this next ----------
function profileParts(c) {
  const parts = [c?.display_name || c?.name, c?.handle, c?.bio, c?.location, c?.platforms?.length, c?.categories?.length]
  return { done: parts.filter(Boolean).length, total: parts.length }
}

function pickNext(dash, ledger) {
  const fix = ledger.find((j) => j.changes.length)
  if (fix) return { text: `Fix your ${fix.campaign.title} video`, cta: 'Open job', link: jobLink(fix), campaign: fix.campaign }
  const film = ledger.find((j) => j.toFilm > 0)
  if (film) return { text: `Film your next ${film.campaign.brand?.name ?? 'job'} video`, cta: 'Upload', link: jobLink(film), campaign: film.campaign }
  const invite = dash.invitations[0]
  if (invite) return { text: `${invite.campaign?.brand?.name ?? 'A brand'} invited you to film`, cta: 'See invite', link: { to: '/creator/marketplace/$campaignId', params: { campaignId: invite.campaign_id } }, campaign: invite.campaign }
  const p = profileParts(dash.creator)
  if (p.done < p.total) return { text: 'Finish your profile so brands can find you', cta: 'Finish profile', link: { to: '/creator/profile' } }
  if (!ledger.length) return { text: 'Apply to your first job', cta: 'Find a job', link: { to: '/creator/marketplace' } }
  return { text: 'Find another job while brands decide', cta: 'Browse jobs', link: { to: '/creator/marketplace' } }
}

function NextUp({ dash, ledger }) {
  if (!dash) return <Skeleton className="h-16 rounded-card" />
  const next = pickNext(dash, ledger)
  return (
    <section aria-label="Do this next" className="flex flex-wrap items-center gap-4 border-b border-neutral-900/10 pb-10">
      {next.campaign && <CampaignThumb campaign={next.campaign} />}
      <h2 className="min-w-[12rem] flex-1 text-2xl font-medium tracking-tight text-neutral-950 sm:text-[28px]">{next.text}</h2>
      <Link {...next.link} className="w-full sm:w-auto">
        <Button size="lg" rightIcon={ArrowRight} className="w-full sm:w-auto">
          {next.cta}
        </Button>
      </Link>
    </section>
  )
}

function CampaignThumb({ campaign, size = 'size-14' }) {
  return (
    <span className="relative shrink-0">
      <CoverImage seed={campaign.cover_seed} image={campaign.cover_url} className={cn(size, 'rounded-thumb')} />
      <BrandLogo brand={campaign.brand} size={22} className="absolute -bottom-1 -right-1 rounded-full ring-2 ring-white" />
    </span>
  )
}

// ---------- Jobs by stage ----------
const STAGES = [
  { key: 'applied', label: 'Applied' },
  { key: 'filming', label: 'Filming' },
  { key: 'review', label: 'In review' },
  { key: 'approved', label: 'Approved' },
]

function statusLine(j) {
  const brand = j.campaign.brand?.name ?? 'The brand'
  if (j.stage === 'applied') return `Waiting on ${brand}`
  if (j.stage === 'review') return `${brand} is reviewing your video`
  if (j.stage === 'approved') return `Approved, ${money(j.approved.length * j.per)} earned`
  if (j.changes.length) return `${brand} asked for a quick fix`
  return `${j.toFilm} ${j.toFilm === 1 ? 'video' : 'videos'} left, ${money(j.per)} each`
}

function JobStages({ dash, ledger }) {
  return (
    <section aria-labelledby="your-jobs" className="min-w-0">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 id="your-jobs" className="text-2xl font-medium tracking-tight text-neutral-950">
          Your jobs
        </h2>
        <Link to="/creator/jobs">
          <Button variant="soft" size="sm" rightIcon={ArrowUpRight}>
            View all
          </Button>
        </Link>
      </div>
      {!dash ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {STAGES.map((s) => (
            <Skeleton key={s.key} className="h-56 rounded-card" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {STAGES.map((s, si) => {
            const jobs = ledger.filter((j) => j.stage === s.key)
            return (
              <div key={s.key} className="min-w-0">
                <div className="mb-3 flex items-center gap-2 text-[15px] font-medium text-neutral-950">
                  <span>{s.label}</span>
                  <span className="grid h-6 min-w-6 place-items-center rounded-full bg-neutral-900/5 px-1.5 text-[13px] text-neutral-600">{jobs.length}</span>
                  {si < STAGES.length - 1 && <ArrowRight className="ml-auto hidden size-4 text-neutral-300 lg:block" aria-hidden />}
                </div>
                <motion.ul variants={stagger.container} initial="hidden" animate="show" className="space-y-4">
                  {jobs.map((j) => (
                    <motion.li key={j.app.id} variants={stagger.item}>
                      <JobTile job={j} />
                    </motion.li>
                  ))}
                  {jobs.length === 0 && (
                    <li>
                      {s.key === 'applied' && ledger.length === 0 ? (
                        <Link to="/creator/marketplace" className="grid h-[150px] place-items-center rounded-card border-2 border-dashed border-vc-300 sm:h-[200px] text-center text-[15px] font-medium text-vc-700 transition hover:bg-vc-50">
                          <span className="flex flex-col items-center gap-2">
                            <Plus className="size-6" aria-hidden />
                            Apply to your first job
                          </span>
                        </Link>
                      ) : (
                        <div className="h-[150px] rounded-card border-2 border-dashed border-neutral-900/10 sm:h-[200px]" aria-hidden />
                      )}
                    </li>
                  )}
                </motion.ul>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

function JobTile({ job }) {
  const c = job.campaign
  const link = job.stage === 'applied' ? { to: '/creator/marketplace/$campaignId', params: { campaignId: c.id } } : jobLink(job)
  return (
    <Link {...link} className="group block rounded-card border border-white/80 bg-white/70 p-2 shadow-sm backdrop-blur transition hover:bg-white">
      <span className="relative block">
        <CoverImage seed={c.cover_seed} image={c.cover_url} className="aspect-[4/3] w-full rounded-inner" />
        <BrandLogo brand={c.brand} size={28} className="absolute bottom-2 left-2 rounded-full ring-2 ring-white" />
      </span>
      <span className="block px-2 pb-2 pt-3">
        <span className="block text-[15px] font-medium leading-snug text-neutral-950">{c.title}</span>
        <span className="mt-1 block text-sm text-neutral-600">{statusLine(job)}</span>
      </span>
    </Link>
  )
}

// ---------- Inbox: invites + messages in one list ----------
function Inbox({ dash, creatorId }) {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['conversations', { role: 'creator', creator_id: creatorId }], queryFn: () => api.listConversations({ role: 'creator', creator_id: creatorId }) })
  const accept = useMutation({
    mutationFn: (campaign_id) => api.applyToCampaign({ campaign_id, creator_id: creatorId }),
    onSuccess: ({ application }) => {
      toast.success(`You're on "${application.campaign?.title}". Check the brief and start filming.`)
      qc.invalidateQueries()
    },
    onError: (err) => toast.error(err.message),
  })
  const invites = dash?.invitations ?? []
  const convs = (q.data?.conversations ?? []).slice(0, 6)
  return (
    <aside aria-labelledby="inbox" className="min-w-0 xl:border-l xl:border-neutral-900/10 xl:pl-8">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 id="inbox" className="text-2xl font-medium tracking-tight text-neutral-950">
          Inbox
        </h2>
        <Link to="/creator/messages">
          <Button variant="soft" size="sm" rightIcon={ArrowUpRight}>
            Open
          </Button>
        </Link>
      </div>
      {!dash || q.isPending ? (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="size-10 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3 w-1/2" />
                <Skeleton className="h-3 w-4/5" />
              </div>
            </div>
          ))}
        </div>
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : invites.length + convs.length === 0 ? (
        <p className="py-6 text-[15px] text-neutral-500">Brands you work with show up here.</p>
      ) : (
        <ul className="divide-y divide-neutral-900/10">
          {invites.map((inv) => (
            <li key={inv.id} className="flex items-center gap-3 py-4">
              <BrandLogo brand={inv.campaign?.brand} size={40} className="rounded-full" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium text-neutral-950">{inv.campaign?.brand?.name} invited you</span>
                <span className="block truncate text-sm text-neutral-600">{inv.campaign?.title}</span>
              </span>
              <Button size="sm" loading={accept.isPending && accept.variables === inv.campaign_id} disabled={accept.isPending} onClick={() => accept.mutate(inv.campaign_id)}>
                Accept
              </Button>
            </li>
          ))}
          {convs.map((c) => (
            <li key={c.id}>
              <Link to="/creator/messages" search={{ conversation: c.id }} className="-mx-2 flex items-center gap-3 rounded-inner px-2 py-4 transition hover:bg-white/70">
                <BrandLogo brand={c.brand} size={40} className="rounded-full" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium text-neutral-950">{c.brand?.name}</span>
                  <span className={cn('block truncate text-sm', c.unread_count ? 'font-medium text-neutral-900' : 'text-neutral-600')}>
                    {c.last_message ? `${c.last_message.sender_role === 'creator' ? 'You' : c.brand?.name}: ${c.last_message.body}` : 'No messages yet'}
                  </span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <span className={cn('whitespace-nowrap text-[13px]', c.unread_count ? 'font-medium text-neutral-950' : 'text-neutral-500')}>{timeAgo(c.last_message?.created_at ?? c.updated_at)}</span>
                  {c.unread_count > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-vc-700 px-1 text-[11px] font-medium leading-5 text-white">{c.unread_count}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </aside>
  )
}

// ---------- Jobs for things you own ----------
function Recommended({ dash }) {
  const list = dash?.recommended ?? []
  return (
    <section aria-labelledby="for-you" className="border-t border-neutral-900/10 pt-10">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 id="for-you" className="text-2xl font-medium tracking-tight text-neutral-950">
          Jobs for things you own
        </h2>
        <Link to="/creator/marketplace">
          <Button variant="soft" size="sm" rightIcon={ArrowUpRight}>
            Browse all
          </Button>
        </Link>
      </div>
      {!dash ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[300px] rounded-card" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <Card>
          <EmptyState icon={Store} title="You've seen everything" className="py-10" />
        </Card>
      ) : (
        <motion.div variants={stagger.container} initial="hidden" animate="show" className="gap-4 sm:columns-2 xl:columns-3">
          {list.map((c) => (
            <motion.div key={c.id} variants={stagger.item} className="mb-4 break-inside-avoid">
              <CampaignCard campaign={c} to="/creator/marketplace/$campaignId" params={{ campaignId: c.id }} />
            </motion.div>
          ))}
        </motion.div>
      )}
    </section>
  )
}

// ---------- Profile-complete pill (Contra): photo, intro video, one owned item ----------
const PROFILE_PARTS = [
  { key: 'photo', label: 'Photo' },
  { key: 'intro', label: 'Intro video' },
  { key: 'owned_item', label: 'One thing you own' },
]

function ProfilePill({ missing }) {
  const [open, setOpen] = useState(false)
  if (!missing.length) return null
  const done = PROFILE_PARTS.length - missing.length
  const pct = Math.round((done / PROFILE_PARTS.length) * 100)
  const r = 15
  const C = 2 * Math.PI * r
  return (
    <div className="fixed bottom-6 right-6 z-30 flex flex-col items-end gap-2">
      {open && (
        <ul className="w-64 space-y-1 rounded-card border border-white/80 bg-white/95 p-3 shadow-lg backdrop-blur">
          {PROFILE_PARTS.map((p) => {
            const ok = !missing.includes(p.key)
            return (
              <li key={p.key} className="flex items-center gap-3 rounded-inner px-3 py-2 text-[16px] font-medium text-neutral-900">
                <span className={cn('grid size-6 place-items-center rounded-full', ok ? 'bg-[#1269C1] text-white' : 'border-2 border-neutral-300')}>{ok && <Check className="size-3.5" aria-hidden />}</span>
                {p.label}
              </li>
            )
          })}
        </ul>
      )}
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex items-center gap-3 rounded-full border border-white/80 bg-white/90 py-2 pl-2 pr-5 text-[15px] font-medium text-neutral-950 shadow-lg backdrop-blur transition hover:bg-white">
        <svg viewBox="0 0 36 36" className="size-9 -rotate-90" aria-hidden>
          <circle cx="18" cy="18" r={r} fill="none" stroke="currentColor" strokeWidth="3" className="text-neutral-200" />
          <circle cx="18" cy="18" r={r} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(pct / 100) * C} ${C}`} className="text-vc-600" />
        </svg>
        Profile {pct}%
      </button>
    </div>
  )
}
