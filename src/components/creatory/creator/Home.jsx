// Creator Home (Phase 4 card 6): one page from get_creator_home, real records only.
// Greeting → money band (expected money; clearing and paid stay $0 until Phase 8) →
// one "do this next" line → jobs by stage beside the inbox → open jobs for things you own.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { motion } from 'framer-motion'
import { ArrowRight, ArrowUpRight, Bell, FlaskConical, Package, Plus, Store } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { errorToast } from '@/lib/creatory/error-toast'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { timeAgo } from '@/lib/creatory/format'
import { useSession } from '@/lib/creatory/session'
import { PixelBubbles } from '../landing/ui'
import { JobCard } from '../public/Jobs'
import { AppPage } from '../shell'
import { Button, Card, EmptyState, ErrorState, Skeleton, stagger } from '../ui'
import { firstName } from './shared'

const money = (cents, { cents: withCents = false } = {}) =>
  (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: withCents ? 2 : 0, maximumFractionDigits: withCents ? 2 : 0 })

export default function CreatorHome() {
  usePayoutReturn()
  const { user } = useSession()
  const q = useQuery({ queryKey: ['creator-home', user.creator_id], queryFn: () => api.getCreatorHome(user.method === 'demo' ? { creator_id: user.creator_id } : {}) })
  const d = q.data
  return (
    <AppPage
      title={<Greeting name={d?.creator?.first_name ?? firstName(user.name)} coming={d ? d.earnings.expected + d.earnings.clearing : null} />}
      actions={
        <Link to="/creator/marketplace" className="hidden sm:block">
          <Button variant="dark" leftIcon={Store}>
            Browse jobs
          </Button>
        </Link>
      }
    >
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <div className="space-y-10">
          <MoneyBand d={d} />
          <NextUp d={d} />
          <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_360px]">
            <JobStages d={d} />
            <Inbox d={d} />
          </div>
          <ForMyItems d={d} />
        </div>
      )}
      <ProfilePill missing={d?.missing ?? user.creator_missing ?? []} />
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

// ---------- Money band ----------
const DAY = 86_400_000
const allJobs = (d) => Object.values(d?.jobs_by_stage ?? {}).flat()

// Running total of expected money by the day each video was sent: one point per day
// (2 weeks) or per week (3 months), ending today.
function expectedSeries(jobs, range) {
  const steps = range === '2w' ? 14 : 13
  const span = range === '2w' ? DAY : 7 * DAY
  const end = new Date()
  end.setHours(23, 59, 59, 999)
  const counted = jobs.filter((j) => j.status !== 'uploading' && j.sent_at)
  return Array.from({ length: steps }, (_, k) => {
    const date = new Date(end.getTime() - (steps - 1 - k) * span)
    const value = counted.filter((j) => Date.parse(j.sent_at) <= date.getTime()).reduce((n, j) => n + j.price_cents, 0)
    return { i: k, date, value, today: k === steps - 1 }
  })
}

export const STAGE_LINE = {
  uploading: () => 'Finish your upload',
  processing: () => 'Processing your video',
  checking: () => 'Checking your video',
  ready: (b) => `${b} is reviewing your video`,
  changes_requested: (b) => `${b} asked for a quick fix`,
  approved: () => 'Approved',
  failed_check: () => "Didn't pass the check · try again",
  declined: (b) => `${b} didn't approve it`,
  not_picked: () => 'Not picked this time',
  withdrawn: () => 'You withdrew it',
  upload_expired: () => 'The upload ran out of time',
}

function MoneyBand({ d }) {
  const [range, setRange] = useState('2w')
  const jobs = useMemo(() => allJobs(d), [d])
  const points = useMemo(() => expectedSeries(jobs, range), [jobs, range])
  if (!d) return <Skeleton className="h-[420px] rounded-card lg:h-[380px]" />
  const e = d.earnings
  const next = jobs.find((j) => j.status === 'ready') ?? jobs.find((j) => j.status === 'checking' || j.status === 'processing')
  return (
    <section aria-label="Your money" className="relative overflow-hidden rounded-card bg-vc-800 text-white">
      <PixelBubbles seed={11} block={8} className="absolute inset-0 size-full opacity-70" />
      <div className="absolute inset-0 bg-gradient-to-r from-vc-950/70 via-vc-950/35 to-vc-950/10" aria-hidden />
      <div className="relative grid gap-8 p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)] lg:gap-12">
        <div className="flex min-w-0 flex-col">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-medium text-white/85">{e.paid > 0 ? 'Paid so far' : 'Coming your way'}</h2>
            {e.test_money && e.expected + e.clearing + e.paid > 0 && (
              <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-amber-300 px-3 py-1 text-sm font-semibold text-amber-950">
                <FlaskConical className="size-4" aria-hidden /> Test money
              </span>
            )}
          </div>
          <Link to="/creator/earnings" className="block w-fit rounded-inner focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
            <BigMoney value={e.paid > 0 ? e.paid : e.expected + e.clearing} />
          </Link>
          <dl className="mt-6 divide-y divide-white/15 border-y border-white/15">
            <LegendRow mark="dashed" label="Expected" value={e.expected} />
            <LegendRow mark="soft" label="Clearing" value={e.clearing} />
            <LegendRow mark="solid" label="Paid" value={e.paid} />
          </dl>
          {next && (
            <Link to="/creator/marketplace/$campaignId" params={{ campaignId: next.posting_id }} className="group mt-auto flex items-center gap-3 pt-6">
              {next.brand?.logo_url ? <img src={next.brand.logo_url} alt="" className="size-8 rounded-full object-cover ring-2 ring-white/30" /> : <span className="size-8 rounded-full bg-white/20" aria-hidden />}
              <span className="min-w-0 flex-1 text-[15px] leading-snug">
                <span className="font-medium">Next {money(next.price_cents)}</span> <span className="text-white/75">when {next.brand?.name ?? 'the brand'} approves your video</span>
              </span>
              <ArrowRight className="size-5 shrink-0 transition group-hover:translate-x-0.5" aria-hidden />
            </Link>
          )}
        </div>
        <div className="flex min-w-0 flex-col">
          <div className="mb-4 flex justify-end">
            <RangeSwitch value={range} onChange={setRange} />
          </div>
          <MoneyChart points={points} range={range} empty={e.expected + e.clearing + e.paid === 0} />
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
      {empty && <p className="absolute inset-x-0 top-16 text-center text-lg font-medium text-white/90">Your first video's pay shows up here.</p>}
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
                  p.value === 0 || empty ? 'size-2 bg-white/35' : p.today ? 'size-4 bg-white ring-4 ring-white/25' : 'size-3.5 bg-white',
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


// ---------- Do this next ----------
function nextText(n, d) {
  const brand = n.brand?.name ?? 'the brand'
  switch (n.kind) {
    case 'fix_video':
      return { text: `${brand} asked for a quick fix`, cta: 'Open job' }
    case 'finish_upload':
      return { text: `Finish your ${n.product?.title ?? brand} upload`, cta: 'Open job' }
    case 'add_item':
      return { text: 'Add something you own to match with jobs', cta: 'Add it' }
    case 'prove_item':
      return { text: n.product ? `Verify your ${n.product.title} to apply` : 'Verify something you own', cta: 'Verify it' }
    case 'apply':
      return { text: `${money(n.price_cents)} to film your ${n.product?.title ?? brand}`, cta: 'See the job' }
    case 'set_up_payouts':
      return { text: n.status === 'pending' ? 'Finish setting up payouts' : `Set up payouts to get your ${money(n.owed_cents)}`, cta: 'Set up payouts' }
    case 'finish_profile':
      return { text: d.missing.includes('photo') ? 'Add a photo so brands know you' : 'Record a 15-second hello', cta: 'Finish profile' }
    default:
      return { text: 'Find a job for something you own', cta: 'Browse jobs' }
  }
}

function NextUp({ d }) {
  if (!d) return <Skeleton className="h-16 rounded-card" />
  const n = d.next_action
  const t = nextText(n, d)
  return (
    <section aria-label="Do this next" className="flex flex-wrap items-center gap-4 border-b border-neutral-900/10 pb-10">
      {n.product?.image_url && <img src={n.product.image_url} alt="" className="size-14 shrink-0 rounded-thumb object-cover" />}
      <h2 className="min-w-[12rem] flex-1 text-2xl font-medium tracking-tight text-neutral-950 sm:text-[28px]">{t.text}</h2>
      {n.kind === 'set_up_payouts' ? (
        <PayoutButton label={t.cta} />
      ) : (
        <Link to={n.href} className="w-full sm:w-auto">
          <Button size="lg" rightIcon={ArrowRight} className="w-full sm:w-auto">
            {t.cta}
          </Button>
        </Link>
      )}
    </section>
  )
}

// Opens Stripe's payout setup (or, with test money, sets payouts up at once and comes back).
function PayoutButton({ label }) {
  const go = useMutation({
    mutationFn: () => api.startPayoutSetup(),
    onSuccess: (out) => window.location.assign(out.onboarding_url),
    onError: (err) => errorToast(err),
  })
  return (
    <Button size="lg" rightIcon={ArrowRight} className="w-full sm:w-auto" loading={go.isPending} onClick={() => go.mutate()}>
      {label}
    </Button>
  )
}

// Back from payout setup: say how it went, once, and refresh the home.
function usePayoutReturn() {
  const qc = useQueryClient()
  useEffect(() => {
    const url = new URL(window.location.href)
    const state = url.searchParams.get('payouts')
    if (state !== 'ready' && state !== 'returned') return
    toast.success(state === 'ready' ? 'Payouts are set up' : 'Thanks. Stripe is checking your details.')
    url.searchParams.delete('payouts')
    window.history.replaceState(null, '', url.pathname + url.search)
    qc.invalidateQueries({ queryKey: ['creator-home'] })
  }, [qc])
}

// ---------- Jobs by stage ----------
const STAGES = [
  { key: 'checking', label: 'Checking' },
  { key: 'ready', label: 'With the brand' },
  { key: 'changes_requested', label: 'Needs a fix' },
  { key: 'approved', label: 'Approved' },
]

function JobStages({ d }) {
  const none = d && allJobs(d).length === 0
  return (
    <section aria-labelledby="your-jobs" className="min-w-0">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 id="your-jobs" className="text-2xl font-medium tracking-tight text-neutral-950">
          Your videos
        </h2>
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {STAGES.map((s, si) => {
          if (!d) return <Skeleton key={s.key} className="h-56 rounded-card" />
          const jobs = d.jobs_by_stage[s.key] ?? []
          return (
            <div key={s.key} className="min-w-0">
              <div className="mb-3 flex items-center gap-2 text-[15px] font-medium text-neutral-950">
                <span>{s.label}</span>
                <span className="grid h-6 min-w-6 place-items-center rounded-full bg-neutral-900/5 px-1.5 text-[13px] text-neutral-600">{jobs.length}</span>
                {si < STAGES.length - 1 && <ArrowRight className="ml-auto hidden size-4 text-neutral-300 lg:block" aria-hidden />}
              </div>
              <motion.ul variants={stagger.container} initial="hidden" animate="show" className="space-y-4">
                {jobs.map((j) => (
                  <motion.li key={j.submission_id} variants={stagger.item}>
                    <JobTile job={j} />
                  </motion.li>
                ))}
                {jobs.length === 0 && (
                  <li>
                    {si === 0 && none ? (
                      <Link to="/creator/marketplace" className="grid h-[150px] place-items-center rounded-card border-2 border-dashed border-vc-300 text-center text-[15px] font-medium text-vc-700 transition hover:bg-vc-50 sm:h-[200px]">
                        <span className="flex flex-col items-center gap-2">
                          <Plus className="size-6" aria-hidden />
                          Film your first job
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
    </section>
  )
}

export function JobTile({ job }) {
  const line = (STAGE_LINE[job.status] ?? (() => ''))(job.brand?.name ?? 'The brand')
  return (
    <Link to="/creator/jobs/$campaignId" params={{ campaignId: job.posting_id }} className="group block rounded-card border border-white/80 bg-white/70 p-2 shadow-sm backdrop-blur transition hover:bg-white">
      <span className="relative block">
        {job.product?.image_url ? (
          <img src={job.product.image_url} alt="" className="aspect-[4/3] w-full rounded-inner object-cover" />
        ) : (
          <span className="grid aspect-[4/3] w-full place-items-center rounded-inner bg-neutral-100 text-neutral-400">
            <Package className="size-8" aria-hidden />
          </span>
        )}
        <span className="absolute left-2 top-2 rounded-full bg-white px-2.5 py-1 text-[14px] font-medium text-neutral-950 shadow-sm">{money(job.price_cents)}</span>
      </span>
      <span className="block px-2 pb-2 pt-3">
        <span className="line-clamp-2 block text-[15px] font-medium leading-snug text-neutral-950">{job.question_text ?? job.product?.title}</span>
        <span className="mt-1 block text-sm text-neutral-600">{line}</span>
      </span>
    </Link>
  )
}

// ---------- Inbox ----------
function Inbox({ d }) {
  return (
    <section aria-labelledby="inbox" className="min-w-0 xl:border-l xl:border-neutral-900/10 xl:pl-10">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 id="inbox" className="text-2xl font-medium tracking-tight text-neutral-950">
          Inbox
        </h2>
        <Link to="/creator/inbox">
          <Button variant="soft" size="sm" rightIcon={ArrowUpRight}>
            All
          </Button>
        </Link>
      </div>
      {!d ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-16 rounded-inner" />
          ))}
        </div>
      ) : d.inbox.length === 0 ? (
        <p className="text-[17px] text-neutral-700">Nothing new.</p>
      ) : (
        <ul className="divide-y divide-neutral-900/10">
          {d.inbox.map((n) => {
            const body = (
              <span className="flex items-start gap-3 py-3">
                <span className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-[#1269C1]')} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-medium leading-snug text-neutral-950">{n.title}</span>
                  <span className="mt-0.5 block text-sm text-neutral-500">{timeAgo(n.created_at)}</span>
                </span>
                {n.link && <ArrowRight className="mt-1 size-4 shrink-0 text-neutral-400" aria-hidden />}
              </span>
            )
            return <li key={n.id}>{n.link?.startsWith('/') ? <Link to={n.link} className="block rounded-inner transition hover:bg-white/60">{body}</Link> : body}</li>
          })}
        </ul>
      )}
    </section>
  )
}

// ---------- Jobs for things you own ----------
function ForMyItems({ d }) {
  const list = d?.jobs_for_my_items ?? []
  return (
    <section aria-labelledby="for-you" className="border-t border-neutral-900/10 pt-10">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 id="for-you" className="text-2xl font-medium tracking-tight text-neutral-950">
          Jobs for things you own
        </h2>
        <Link to="/creator/marketplace" search={{ mine: true }}>
          <Button variant="soft" size="sm" rightIcon={ArrowUpRight}>
            See all
          </Button>
        </Link>
      </div>
      {!d ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[300px] rounded-card" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <Card>
          <EmptyState icon={Bell} title="No open jobs for what you own yet" className="py-10" />
        </Card>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((job) => (
            <li key={job.id}>
              <JobCard job={job} creator />
            </li>
          ))}
        </ul>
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
