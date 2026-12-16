// Creator earnings and payouts (Phase 8 card 5). Expected comes from videos still with the
// brand; clearing, ready, on its way and paid from Railway's ledger. The next payout is
// only shown when payouts are set up. Test money is labelled on staging and localhost.
// UI rules: full width, main text and visuals only, card rule.
import { useInfiniteQuery, useMutation } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowRight, CalendarClock, CircleCheck, FlaskConical, Hourglass, Send, Settings2 } from 'lucide-react'
import { api } from '@/lib/creatory/api'
import { errorToast } from '@/lib/creatory/error-toast'
import { useSession } from '@/lib/creatory/session'
import { cn } from '@/lib/utils'
import { PixelBubbles } from '../landing/ui'
import { AppPage } from '../shell'
import { Button, EmptyState, ErrorState, Skeleton } from '../ui'

const CARD = 'rounded-card border border-white/80 bg-white/90 p-6 shadow-sm'
const usd = (cents) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format((cents ?? 0) / 100)
const day = (iso, opts = { month: 'short', day: 'numeric' }) => new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString(undefined, opts)

export default function CreatorEarnings() {
  const { user } = useSession()
  const demo = user.method === 'demo'
  const q = useInfiniteQuery({
    queryKey: ['earnings', user.creator_id],
    queryFn: ({ pageParam }) => api.getEarnings({ ...(demo ? { creator_id: user.creator_id } : {}), ...(pageParam ? { cursor: pageParam } : {}) }),
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  })
  const e = q.data?.pages[0]
  const items = q.data?.pages.flatMap((p) => p.items) ?? []
  return (
    <AppPage title="Earnings">
      <div className="space-y-4 pb-10">
        {q.isError ? (
          <ErrorState error={q.error} onRetry={q.refetch} />
        ) : !e ? (
          <>
            <Skeleton className="h-56 rounded-card" />
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-card" />)}
            </div>
          </>
        ) : (
          <>
            <NextPayout e={e} />
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Stat icon={Hourglass} label="Expected" value={e.expected_cents} />
              <Stat icon={CalendarClock} label="Clearing" value={e.clearing_cents} />
              <Stat icon={CircleCheck} label="Ready for payday" value={e.available_cents} />
              <Stat icon={Send} label={e.in_transit_cents > 0 ? 'Paid and on its way' : 'Paid'} value={e.paid_cents + e.in_transit_cents} />
            </div>
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
              <div className={CARD}>
                <h2 className="text-lg font-semibold text-neutral-950">Approved videos</h2>
                {items.length === 0 ? (
                  <EmptyState title="No approved videos yet" action={<Link to="/creator/marketplace"><Button rightIcon={ArrowRight}>Browse jobs</Button></Link>} />
                ) : (
                  <ul className="mt-4 divide-y divide-neutral-100">
                    {items.map((i) => <ItemRow key={i.submission_id} i={i} />)}
                  </ul>
                )}
                {q.hasNextPage && (
                  <Button variant="secondary" className="mt-4" loading={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>
                    Show more
                  </Button>
                )}
              </div>
              <div className="space-y-4">
                <Payouts e={e} />
                {e.waiting.length > 0 && (
                  <div className={CARD}>
                    <h2 className="text-lg font-semibold text-neutral-950">With the brand</h2>
                    <ul className="mt-4 space-y-2">
                      {e.waiting.map((w) => (
                        <li key={w.submission_id}>
                          <Link to="/creator/marketplace/$campaignId" params={{ campaignId: w.posting_id }} className="flex items-center gap-3 rounded-inner bg-neutral-50 px-4 py-3 hover:bg-neutral-100">
                            <span className="line-clamp-2 flex-1 font-medium text-neutral-950">{w.product || w.question || 'Your video'}</span>
                            <span className="font-semibold tabular-nums text-neutral-950">{usd(w.price_cents)}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </AppPage>
  )
}

function TestPill() {
  return (
    <span className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-amber-300 px-4 py-2 font-semibold text-amber-950">
      <FlaskConical className="h-4 w-4" aria-hidden /> Test money
    </span>
  )
}

function NextPayout({ e }) {
  const setup = useMutation({
    mutationFn: () => api.startPayoutSetup(),
    onSuccess: (out) => window.location.assign(out.onboarding_url),
    onError: (err) => errorToast(err),
  })
  const ready = e.payout_status === 'ready'
  const owed = e.clearing_cents + e.available_cents
  const heading = e.next_payout
    ? `Next payout ${day(e.next_payout.date, { weekday: 'short', month: 'short', day: 'numeric' })}`
    : e.payout_status === 'on_hold'
      ? 'Payouts are paused'
      : !ready && owed > 0
        ? 'Set up payouts to get paid'
        : 'Nothing to pay out yet'
  const big = e.next_payout ? e.next_payout.amount_cents : owed
  return (
    <section aria-label="Next payout" className="relative overflow-hidden rounded-card bg-vc-800 text-white shadow-sm">
      <PixelBubbles seed={31} block={8} className="absolute inset-0 size-full opacity-70" />
      <div className="absolute inset-0 bg-gradient-to-r from-vc-950/70 via-vc-950/35 to-vc-950/10" aria-hidden />
      <div className="relative flex flex-wrap items-end justify-between gap-6 p-6 sm:p-8">
        <div className="min-w-0">
          <h2 className="text-lg font-medium text-white/85">{heading}</h2>
          <p className="mt-1 text-[56px] font-medium leading-none tracking-tight tabular-nums sm:text-[72px]">{usd(big)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {e.test_money && <TestPill />}
          {!e.demo && e.payout_status !== 'on_hold' && (
            <Button
              size="lg"
              variant={ready ? 'secondary' : 'primary'}
              leftIcon={ready ? Settings2 : undefined}
              rightIcon={ready ? undefined : ArrowRight}
              loading={setup.isPending}
              onClick={() => setup.mutate()}
              className={cn(!ready && 'bg-white text-vc-900 hover:bg-white/90')}
            >
              {ready ? (e.mode === 'stripe' ? 'Manage payouts' : 'Payouts are on') : e.payout_status === 'pending' ? 'Finish payout setup' : 'Set up payouts'}
            </Button>
          )}
        </div>
      </div>
    </section>
  )
}

function Stat({ icon: Icon, label, value }) {
  return (
    <div className={CARD}>
      <Icon className="h-6 w-6 text-vc-700" aria-hidden />
      <p className="mt-4 text-3xl font-semibold tabular-nums tracking-tight text-neutral-950">{usd(value)}</p>
      <p className="mt-1 font-medium text-neutral-700">{label}</p>
    </div>
  )
}

const STATE = {
  clearing: (i) => `Clearing until ${day(i.clears_at)}`,
  cleared: () => 'Cleared',
  paid: () => 'Paid',
}

function ItemRow({ i }) {
  return (
    <li className="flex items-center gap-4 py-3">
      {i.product_image ? (
        <img src={i.product_image} alt="" className="size-12 shrink-0 rounded-thumb object-cover" />
      ) : (
        <span className="size-12 shrink-0 rounded-thumb bg-vc-50" aria-hidden />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-neutral-950">{i.product || i.question || 'Approved video'}</span>
        <span className="block truncate text-neutral-600">{[i.brand, (STATE[i.state] ?? STATE.cleared)(i)].filter(Boolean).join(' · ')}</span>
      </span>
      <span className="font-semibold tabular-nums text-neutral-950">{usd(i.price_cents)}</span>
    </li>
  )
}

const PAYOUT = { pending: 'Sending', in_transit: 'On its way', paid: 'Paid', failed: 'Bounced back' }

function Payouts({ e }) {
  return (
    <div className={CARD}>
      <h2 className="text-lg font-semibold text-neutral-950">Payouts</h2>
      {e.payouts.length === 0 ? (
        <p className="mt-4 text-base text-neutral-600">{e.payout_status === 'ready' ? 'Payouts go out every Friday.' : 'No payouts yet.'}</p>
      ) : (
        <ul className="mt-4 space-y-2">
          {e.payouts.map((p) => (
            <li key={p.id} className="flex items-center gap-3 rounded-inner bg-neutral-50 px-4 py-3">
              <span className="flex-1">
                <span className="block font-medium text-neutral-950">{day(p.paid_at ?? p.scheduled_for)}</span>
                <span className={cn('block', p.status === 'failed' ? 'text-red-700' : 'text-neutral-600')}>{PAYOUT[p.status] ?? p.status}</span>
              </span>
              <span className="font-semibold tabular-nums text-neutral-950">{usd(p.amount_cents)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
