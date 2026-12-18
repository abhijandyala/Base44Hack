// Money tab (admin_money): pause payouts or top-ups for everyone, creator payout holds,
// failed and stuck payouts, money still set aside for postings that aren't live (Give
// back), the money check, refunds to card and the latest refunds.
// What each finding means and what to do: docs/build/money-runbook.md.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleCheck, CircleAlert, CreditCard, Pause, Play, RefreshCw, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/creatory/api'
import {
  brandOptions,
  dollarsToCents,
  findingText,
  giveBackConfirm,
  giveBackPayload,
  holdConfirm,
  holdPayload,
  newRefundKey,
  REASON_MAX,
  refundToCardConfirm,
  refundToCardDone,
  refundToCardPayload,
  refundUnconfirmed,
  STUCK_LABELS,
  SWITCH_LABELS,
  switchConfirm,
  switchPayload,
  usd,
  when,
} from '@/lib/creatory/admin'
import { cn } from '@/lib/utils'
import { Button, EmptyState, ErrorState, inputClass, Pill, Skeleton } from '../ui'
import { ConfirmModal, INNER, REFRESH_MS, Section, useConfirm } from './shared'

export const moneyQuery = { queryKey: ['admin-money'], queryFn: () => api.adminMoney({ action: 'overview' }), refetchInterval: REFRESH_MS, retry: 1 }

export default function MoneyTab() {
  const qc = useQueryClient()
  const q = useQuery(moneyQuery)
  const { confirm, ask, close } = useConfirm()
  const after = (message) => {
    toast.success(message)
    close()
    qc.invalidateQueries({ queryKey: ['admin-money'] })
    qc.invalidateQueries({ queryKey: ['admin-queue'] })
  }
  const onError = (err) => toast.error(err.message)
  const money = useMutation({ mutationFn: (p) => api.adminMoney(p), onSuccess: (_r, p) => after(DONE[p.action] ?? 'Done'), onError })
  const hold = useMutation({ mutationFn: (p) => api.adminSetPayoutHold(p), onSuccess: () => after('Hold released'), onError })

  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />
  if (q.isLoading) return <Skeleton className="h-96 rounded-card" />
  const m = q.data ?? {}
  const switches = m.switches ?? {}
  const busy = money.isPending || hold.isPending

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Section title="Switches" action={m.payments_mode && <Pill tone={m.payments_mode === 'simulated' ? 'orange' : 'blue'} className="px-3 py-1 text-[15px] capitalize">{m.payments_mode}</Pill>}>
        <div className="grid gap-4 sm:grid-cols-2">
          {['payouts', 'topups'].map((key) => {
            const s = switches[key] ?? {}
            const paused = !!s.paused
            return (
              <div key={key} className={cn(INNER, 'space-y-3', paused && 'bg-red-50')}>
                <p className="text-[18px] font-medium text-neutral-950">{`${SWITCH_LABELS[key]} ${paused ? 'paused' : 'on'}`}</p>
                {paused && s.reason && <p className="text-[16px] text-neutral-900">{s.reason}</p>}
                <Button
                  variant={paused ? 'primary' : 'danger'}
                  leftIcon={paused ? Play : Pause}
                  disabled={busy}
                  onClick={() =>
                    ask({
                      title: paused ? `Turn ${SWITCH_LABELS[key].toLowerCase()} back on?` : `Pause ${SWITCH_LABELS[key].toLowerCase()}?`,
                      what: switchConfirm(key, !paused),
                      label: paused ? 'Turn on' : 'Pause',
                      needsNote: true,
                      noteMax: REASON_MAX,
                      run: (reason) => money.mutate(switchPayload(key, !paused, reason)),
                    })
                  }
                >
                  {paused ? 'Turn on' : `Pause ${SWITCH_LABELS[key].toLowerCase()}`}
                </Button>
              </div>
            )
          })}
        </div>
      </Section>

      <Section
        title="Money check"
        action={
          <Button variant="outline" leftIcon={RefreshCw} loading={money.isPending && money.variables?.action === 'run_check'} onClick={() => money.mutate({ action: 'run_check' })}>
            Run money check now
          </Button>
        }
      >
        <LastCheck check={m.last_check} />
      </Section>

      <Section title="Payout holds">
        <List items={m.holds} empty="No creators on hold">
          {(h) => (
            <li key={h.creator_id} className={cn(INNER, 'flex flex-wrap items-center justify-between gap-3')}>
              <div className="min-w-0">
                <p className="text-[17px] font-medium text-neutral-950">{h.creator_name ?? h.creator_id}</p>
                <p className="text-[16px] text-neutral-700">{[h.reason, when(h.set_at)].filter(Boolean).join(' · ')}</p>
              </div>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() =>
                  ask({
                    title: 'Release this hold?',
                    what: holdConfirm(h.creator_name, false),
                    label: 'Release',
                    needsNote: true,
                    noteMax: REASON_MAX,
                    run: (reason) => hold.mutate(holdPayload(h.creator_id, false, reason)),
                  })
                }
              >
                Release
              </Button>
            </li>
          )}
        </List>
      </Section>

      <Section title="Payouts that need a look">
        <List items={[...(m.failed_payouts ?? []).map((p) => ({ ...p, kind: 'failed' })), ...(m.stuck_payouts ?? []).map((p) => ({ ...p, kind: 'stuck' }))]} empty="Nothing failed or stuck">
          {(p) => (
            <li key={`${p.kind}-${p.id}`} className={cn(INNER, 'flex flex-wrap items-center justify-between gap-3')}>
              <div className="min-w-0">
                <p className="text-[17px] font-medium text-neutral-950">{p.creator_name ?? p.creator_id}</p>
                <p className="text-[16px] text-neutral-700">{[p.kind === 'failed' ? p.failure || 'Failed' : STUCK_LABELS[p.status] ?? 'Stuck over a day', when(p.at)].filter(Boolean).join(' · ')}</p>
              </div>
              <span className="text-[18px] font-medium tabular-nums text-neutral-950">{usd(p.amount_cents)}</span>
            </li>
          )}
        </List>
      </Section>

      <Section title="Set aside for postings that aren't live">
        <List items={m.reservations} empty="Nothing set aside outside live postings">
          {(r) => (
            <li key={r.posting_id} className={cn(INNER, 'flex flex-wrap items-center justify-between gap-3')}>
              <div className="min-w-0">
                <p className="text-[17px] font-medium text-neutral-950">{r.posting?.title ?? r.posting_id}</p>
                <p className="text-[16px] capitalize text-neutral-700">{[r.brand_name ?? r.brand_id, r.posting?.status].filter(Boolean).join(' · ')}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-[18px] font-medium tabular-nums text-neutral-950">{usd(r.cents)}</span>
                {r.can_give_back && (
                  <Button
                    variant="danger"
                    leftIcon={Undo2}
                    disabled={busy}
                    onClick={() => ask({ title: 'Give this money back?', what: giveBackConfirm(r), label: 'Give back', run: () => money.mutate(giveBackPayload(r)) })}
                  >
                    Give back
                  </Button>
                )}
              </div>
            </li>
          )}
        </List>
      </Section>

      <RefundToCard busy={busy} brands={brandOptions(m)} onDone={() => qc.invalidateQueries({ queryKey: ['admin-money'] })} />

      <Section id={REFUNDS_ID} title="Refunds">
        <List items={m.refunds} empty="No refunds yet">
          {(r) => (
            <li key={r.id} className={cn(INNER, 'flex flex-wrap items-center justify-between gap-3')}>
              <div className="min-w-0">
                <p className="text-[17px] font-medium text-neutral-950">{r.brand_name ?? r.brand_id}</p>
                <p className="text-[16px] text-neutral-700">{[r.test && 'Test money', r.status === 'failed' && r.failure, when(r.created_at)].filter(Boolean).join(' · ')}</p>
              </div>
              <div className="flex items-center gap-3">
                <Pill tone={r.status === 'settled' ? 'green' : r.status === 'failed' ? 'red' : 'orange'} className="px-3 py-1 text-[15px] capitalize">{r.status}</Pill>
                <span className="text-[18px] font-medium tabular-nums text-neutral-950">{usd(r.amount_cents)}</span>
              </div>
            </li>
          )}
        </List>
      </Section>

      <ConfirmModal confirm={confirm} onClose={close} loading={busy} />
    </div>
  )
}

const DONE = { set_switch: 'Switch changed', run_check: 'Money check done', give_back: 'Money given back' }
const REFUNDS_ID = 'admin-refunds'

function List({ items, empty, children }) {
  if (!items?.length) return <p className="text-[17px] text-neutral-700">{empty}</p>
  return <ul className="space-y-3">{items.map(children)}</ul>
}

function LastCheck({ check }) {
  if (!check) return <EmptyState icon={CircleCheck} title="No money check yet" className="py-6" />
  const findings = Array.isArray(check.findings) ? check.findings : []
  return (
    <div className="space-y-3">
      <p className={cn('flex items-center gap-2 text-[18px] font-medium', check.ok ? 'text-green-700' : 'text-red-700')}>
        {check.ok ? <CircleCheck className="size-5" aria-hidden /> : <CircleAlert className="size-5" aria-hidden />}
        {`${check.ok ? 'Everything matches' : check.status === 'error' ? "The money check didn't finish" : findings.length === 1 ? "1 thing doesn't match" : `${findings.length || 'Some'} things don't match`} · ${when(check.ran_at)}`}
      </p>
      {findings.length > 0 && (
        <ul className="space-y-2">
          {findings.map((f, i) => (
            <li key={`${f.check}-${i}`} className={cn(INNER, 'text-[16px]', f.severity === 'critical' ? 'bg-red-50 text-red-900' : 'text-neutral-900')}>
              {findingText(f)}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// Refund to card: one idempotency key per confirm dialog, sent on every retry of that
// dialog, so a retry after a timeout is the same refund, never a second one.
function RefundToCard({ busy, brands, onDone }) {
  const [brandId, setBrandId] = useState('')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [notice, setNotice] = useState(null)
  const { confirm, ask, close } = useConfirm()
  const cents = dollarsToCents(amount)
  const brand = brands.find((b) => b.id === brandId.trim())
  const ready = brandId.trim() && cents && reason.trim()
  const showRefunds = () => {
    close()
    document.getElementById(REFUNDS_ID)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const refund = useMutation({
    mutationFn: (p) => api.adminMoney(p),
    onSuccess: (out) => {
      toast.success(refundToCardDone(out))
      close()
      setNotice(null)
      setAmount('')
      setReason('')
      onDone()
    },
    onError: (err) => {
      if (!refundUnconfirmed(err)) return toast.error(err.message)
      // It may have gone through: say so, refresh the refunds list and point to it.
      setNotice(err.message)
      onDone()
      toast.error(err.message, { action: { label: 'See refunds', onClick: showRefunds } })
    },
  })
  return (
    <Section title="Refund to card">
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!ready) return
          const payload = refundToCardPayload({ brand_id: brandId, cents, reason, idempotency_key: newRefundKey() })
          setNotice(null)
          ask({
            title: `Refund ${usd(cents)}?`,
            what: refundToCardConfirm(brand?.name, cents),
            label: 'Refund',
            run: () => refund.mutate(payload),
          })
        }}
      >
        <input
          list="admin-refund-brands"
          value={brandId}
          onChange={(e) => setBrandId(e.target.value)}
          placeholder="Brand id"
          aria-label="Brand"
          className={cn(inputClass, 'text-[16px]')}
        />
        <datalist id="admin-refund-brands">
          {brands.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </datalist>
        <input
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          inputMode="decimal"
          placeholder="Amount in dollars"
          aria-label="Amount in dollars"
          aria-invalid={amount && !cents ? true : undefined}
          className={cn(inputClass, 'text-[16px]')}
        />
        <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={REASON_MAX} placeholder="Reason" aria-label="Reason" className={cn(inputClass, 'text-[16px] sm:col-span-2')} />
        <Button type="submit" variant="danger" leftIcon={CreditCard} disabled={!ready || busy || refund.isPending} className="sm:w-fit">
          Refund to card
        </Button>
      </form>
      <ConfirmModal
        confirm={confirm}
        onClose={() => {
          close()
          setNotice(null)
        }}
        loading={refund.isPending}
        notice={notice}
      />
    </Section>
  )
}
