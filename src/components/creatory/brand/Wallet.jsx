// Brand wallet (Phase 8 card 2): money available, money set aside for postings, recent
// movements, and adding money. Stripe Checkout (bank transfer or card) once Stripe is
// connected; until then, on staging and localhost only, "Add test funds", clearly
// labelled as test money. Card 5: what each movement was about, paging, receipts. UI rules: full width, main text and
// visuals only, card rule.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowUpRight, Banknote, CreditCard, ExternalLink, FlaskConical, Hourglass, Lock, Plus, Printer, Receipt, Wallet as WalletIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/creatory/api'
import { useSession } from '@/lib/creatory/session'
import { cn } from '@/lib/utils'
import { PixelBubbles } from '../landing/ui'
import { AppPage } from '../shell'
import { Button, Chip, ErrorState, inputClass, Modal, Skeleton } from '../ui'
import { LegalAcceptCard } from '../legal/LegalAccept'
import { isTermsOutdated, missingDocs } from '@/legal/legal'

const CARD = 'rounded-card border border-white/80 bg-white/90 p-6 shadow-sm'
const usd = (cents, { sign = false } = {}) => {
  const s = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Math.abs(cents) / 100)
  return sign ? `${cents < 0 ? '−' : '+'}${s}` : cents < 0 ? `−${s}` : s
}
const when = (iso) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

const KIND = {
  topup: { label: 'Money added', icon: ArrowDownLeft },
  reserve: { label: 'Set aside for a posting', icon: Lock },
  approval: { label: 'Video approved', icon: ArrowUpRight },
  release: { label: 'Returned from a posting', icon: ArrowDownLeft },
  refund_start: { label: 'Refund to your bank', icon: ArrowUpRight },
  refund_failed: { label: 'Refund returned', icon: ArrowDownLeft },
  // A founder refunded an approved video (admin_refund_to_wallet): price + fee come back.
  reversal: { label: 'Video refunded to your wallet', icon: ArrowDownLeft },
}

export default function BrandWallet() {
  const { user } = useSession()
  const brand_id = user.brand_id
  const q = useInfiniteQuery({
    queryKey: ['wallet', { brand_id }],
    queryFn: ({ pageParam }) => api.getWallet({ brand_id, ...(pageParam ? { cursor: pageParam } : {}) }),
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: !!brand_id,
  })
  const [receiptFor, setReceiptFor] = useState(null)

  // Back from Stripe Checkout.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const status = params.get('status')
    if (!params.get('topup') || !status) return
    if (status === 'success') toast.success('Payment sent. It shows here as soon as Stripe confirms it.')
    if (status === 'cancelled') toast('Top-up cancelled. Nothing was charged.')
    window.history.replaceState(null, '', window.location.pathname)
  }, [])

  const w = q.data?.pages[0]
  const transactions = q.data?.pages.flatMap((p) => p.transactions) ?? []
  return (
    <AppPage title="Wallet">
      <div className="space-y-4 pb-10">
        {q.isError ? (
          <ErrorState error={q.error} onRetry={q.refetch} />
        ) : !w ? (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
            <Skeleton className="h-48 rounded-card" />
            <Skeleton className="h-48 rounded-card" />
          </div>
        ) : (
          <>
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
              <Balance w={w} />
              {w.can_add_money ? <AddMoney brand_id={brand_id} w={w} /> : <NoAdd w={w} />}
            </div>

            {w.pending_topups.length > 0 && (
              <div className={CARD}>
                <h2 className="text-lg font-semibold text-neutral-950">On the way</h2>
                <ul className="mt-4 space-y-2">
                  {w.pending_topups.map((t) => (
                    <li key={t.id} className="flex items-center gap-3 rounded-inner bg-neutral-50 px-4 py-3">
                      <Hourglass className="h-5 w-5 text-vc-900" aria-hidden />
                      <span className="flex-1 font-medium text-neutral-950">{t.method === 'ach' ? 'Bank transfer' : 'Card'} · {t.status === 'processing' ? 'arriving in a few days' : 'waiting for payment'}</span>
                      <span className="font-semibold tabular-nums text-neutral-950">{usd(t.amount_cents)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
              <div className={CARD}>
                <h2 className="text-lg font-semibold text-neutral-950">Activity</h2>
                {transactions.length === 0 ? (
                  <p className="mt-4 text-base text-neutral-600">No money has moved yet.</p>
                ) : (
                  <ul className="mt-4 divide-y divide-neutral-100">
                    {transactions.map((t) => (
                      <ActivityRow key={t.id} t={t} onReceipt={() => setReceiptFor(t)} />
                    ))}
                  </ul>
                )}
                {q.hasNextPage && (
                  <Button variant="secondary" className="mt-4" loading={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>
                    Show more
                  </Button>
                )}
              </div>
              <div className={CARD}>
                <h2 className="text-lg font-semibold text-neutral-950">Set aside</h2>
                {w.by_posting.length === 0 ? (
                  <p className="mt-4 text-base text-neutral-600">Nothing is set aside.</p>
                ) : (
                  <ul className="mt-4 space-y-2">
                    {w.by_posting.map((p) => (
                      <li key={p.posting_id} className="flex items-center gap-3 rounded-inner bg-neutral-50 px-4 py-3">
                        <span className="line-clamp-2 flex-1 font-medium text-neutral-950">{p.question || p.product || 'Posting'}</span>
                        <span className="font-semibold tabular-nums text-neutral-950">{usd(p.reserved_cents)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </>
        )}
      </div>
      <ReceiptModal brand_id={brand_id} t={receiptFor} onClose={() => setReceiptFor(null)} />
    </AppPage>
  )
}

const METHOD = { ach: 'Bank transfer', card: 'Card', test: 'Test money' }

function ActivityRow({ t, onReceipt }) {
  const k = KIND[t.kind] ?? { label: t.kind, icon: WalletIcon }
  const amount = t.wallet_cents || t.reserved_cents
  const Icon = k.icon
  const about = t.about?.question || t.about?.product
  const label = t.kind === 'topup' ? `${k.label} · ${METHOD[t.method] ?? 'Top-up'}` : t.kind === 'approval' && t.about?.creator ? `${t.about.creator}'s video approved` : k.label
  return (
    <li className="flex items-center gap-4 py-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-thumb bg-vc-50 text-vc-900">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-neutral-950">{label}</span>
        {about && <span className="block truncate text-neutral-600">{about}</span>}
      </span>
      {t.receipt && (
        <Button variant="ghost" size="sm" leftIcon={Receipt} onClick={onReceipt}>
          Receipt
        </Button>
      )}
      <span className="hidden text-neutral-600 sm:block">{when(t.at)}</span>
      <span className={cn('w-28 text-right font-semibold tabular-nums', t.wallet_cents > 0 ? 'text-emerald-700' : 'text-neutral-950')}>
        {usd(amount, { sign: t.wallet_cents !== 0 })}
      </span>
    </li>
  )
}

function ReceiptModal({ brand_id, t, onClose }) {
  const q = useQuery({ queryKey: ['receipt', { brand_id, id: t?.id }], queryFn: () => api.getReceipt({ brand_id, transaction_id: t.id }), enabled: !!t })
  const r = q.data
  return (
    <Modal
      open={!!t}
      onClose={onClose}
      title="Receipt"
      footer={
        r && (
          <>
            {r.receipt_url && (
              <a href={r.receipt_url} target="_blank" rel="noreferrer">
                <Button variant="secondary" rightIcon={ExternalLink}>
                  Stripe receipt
                </Button>
              </a>
            )}
            <Button leftIcon={Printer} onClick={() => window.print()}>
              Print
            </Button>
          </>
        )
      }
    >
      {q.isError ? (
        <ErrorState error={q.error} onRetry={q.refetch} />
      ) : !r ? (
        <Skeleton className="h-40 rounded-inner" />
      ) : (
        <div className="space-y-5">
          <div className="flex items-start justify-between gap-4">
            <p className="text-4xl font-semibold tabular-nums tracking-tight text-neutral-950">{usd(r.amount_cents)}</p>
            {r.test && (
              <span className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-amber-300 px-4 py-2 font-semibold text-amber-950">
                <FlaskConical className="h-4 w-4" aria-hidden /> Test money
              </span>
            )}
          </div>
          <dl className="divide-y divide-neutral-100 rounded-inner bg-neutral-50 px-4">
            {[
              ['Added to', r.brand.name],
              ['Paid by', METHOD[r.method] ?? r.method],
              ['Date', new Date(r.paid_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })],
              ['Reference', r.topup_id],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-4 py-3">
                <dt className="text-neutral-600">{k}</dt>
                <dd className="truncate font-medium text-neutral-950">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </Modal>
  )
}

function Balance({ w }) {
  return (
    <div className="relative overflow-hidden rounded-card bg-vc-900 p-6 text-white shadow-sm">
      <PixelBubbles seed={23} block={8} className="absolute inset-0 size-full opacity-70" />
      <div className="absolute inset-0 bg-gradient-to-r from-vc-950/70 via-vc-950/35 to-vc-950/10" aria-hidden />
      <div className="relative flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-white/90">Available</h2>
          <p className="mt-2 text-5xl font-semibold tabular-nums tracking-tight">{usd(w.available_cents)}</p>
        </div>
        {w.test_money && (
          <span className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-amber-300 px-4 py-2 font-semibold text-amber-950">
            <FlaskConical className="h-4 w-4" aria-hidden /> Test money
          </span>
        )}
      </div>
      <div className="relative mt-8 flex flex-wrap gap-x-10 gap-y-4">
        <div>
          <p className="font-medium text-white/80">Set aside for postings</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{usd(w.reserved_cents)}</p>
        </div>
        <div>
          <p className="font-medium text-white/80">Total</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{usd(w.available_cents + w.reserved_cents)}</p>
        </div>
      </div>
    </div>
  )
}

function NoAdd({ w }) {
  return (
    <div className={cn(CARD, 'flex flex-col justify-center')}>
      <h2 className="text-lg font-semibold text-neutral-950">Add money</h2>
      <p className="mt-2 text-base text-neutral-600">
        {w.demo ? 'Demo brands can’t add money.' : w.mode === 'unavailable' ? 'Adding money isn’t available here yet.' : 'Only brand admins can add money.'}
      </p>
    </div>
  )
}

function AddMoney({ brand_id, w }) {
  const qc = useQueryClient()
  const { user, refresh } = useSession()
  const [method, setMethod] = useState(w.methods.includes('ach') ? 'ach' : 'card')
  const [dollars, setDollars] = useState('500')
  const m = useMutation({
    mutationFn: (p) => api.createTopup({ brand_id, ...p }),
    onSuccess: (out) => {
      if (out.checkout_url) {
        window.location.assign(out.checkout_url)
        return
      }
      toast.success('Test funds added.')
      qc.invalidateQueries({ queryKey: ['wallet', { brand_id }] })
      qc.invalidateQueries({ queryKey: ['brand-home'] })
    },
    onError: (e) => {
      // Terms changed since this page loaded: reload them so the accept card shows.
      if (isTermsOutdated(e)) refresh(user?.role)
      toast.error(e.message)
    },
  })

  // Every top-up needs the current terms and brand agreement (Phase 10 card 5).
  if (missingDocs(user, ['terms', 'brand'], { brand_id }).length) {
    return <LegalAcceptCard documents={['terms', 'brand']} brand_id={brand_id} heading="Accept the terms to add money" />
  }

  if (w.methods.includes('test')) {
    return (
      <div className={CARD}>
        <h2 className="text-lg font-semibold text-neutral-950">Add test funds</h2>
        <div className="mt-4 grid grid-cols-2 gap-2">
          {[10_000, 50_000].map((cents) => (
            <Button key={cents} variant="secondary" leftIcon={Plus} loading={m.isPending && m.variables?.amount_cents === cents} disabled={m.isPending} onClick={() => m.mutate({ amount_cents: cents, method: 'test' })}>
              {usd(cents).replace('.00', '')}
            </Button>
          ))}
        </div>
      </div>
    )
  }
  if (!w.methods.length) return <NoAdd w={w} />

  const cents = Math.round(Number(dollars) * 100)
  const valid = Number.isFinite(cents) && cents >= w.limits.min_cents && cents <= w.limits.max_cents
  return (
    <form
      className={CARD}
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) m.mutate({ amount_cents: cents, method })
      }}
    >
      <h2 className="text-lg font-semibold text-neutral-950">Add money</h2>
      <div className="mt-4 flex gap-2" role="radiogroup" aria-label="How to pay">
        {w.methods.includes('ach') && (
          <Chip selected={method === 'ach'} icon={Banknote} onClick={() => setMethod('ach')} role="radio" aria-checked={method === 'ach'} className="h-10 px-4">
            Bank transfer
          </Chip>
        )}
        {w.methods.includes('card') && (
          <Chip selected={method === 'card'} icon={CreditCard} onClick={() => setMethod('card')} role="radio" aria-checked={method === 'card'} className="h-10 px-4">
            Card
          </Chip>
        )}
      </div>
      <label className="mt-4 block">
        <span className="sr-only">Amount in dollars</span>
        <div className="relative">
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg font-semibold text-neutral-600">$</span>
          <input className={cn(inputClass, 'pl-9 text-lg font-semibold tabular-nums')} inputMode="decimal" value={dollars} onChange={(e) => setDollars(e.target.value.replace(/[^0-9.]/g, ''))} aria-invalid={!valid} />
        </div>
      </label>
      <Button type="submit" className="mt-4 w-full" loading={m.isPending} disabled={!valid}>
        Continue to payment
      </Button>
      {!valid && dollars !== '' && <p className="mt-2 text-sm text-rose-700">Enter {usd(w.limits.min_cents).replace('.00', '')} to {usd(w.limits.max_cents).replace('.00', '')}.</p>}
    </form>
  )
}
