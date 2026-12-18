// The one posting builder (Phase 3 card 4). A draft is created from a verified question
// ("Post it" on the Questions page) with an AI brief, then edited here and published.
// Once published only the deadline can move; status actions live in the side column.
// UI rules: full width, only main text and visuals, card rule.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams } from '@tanstack/react-router'
import { Pause, Play, Plus, Send, Sparkles, Square, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { errorToast } from '@/lib/creatory/error-toast'
import { ATTRIBUTE_LABELS, MATCH_ATTRIBUTES } from '@/lib/creatory/attributes'
import { api } from '@/lib/creatory/api'
import { useSession } from '@/lib/creatory/session'
import { cn } from '@/lib/utils'
import { isTermsOutdated, missingDocs } from '@/legal/legal'
import { LegalAcceptCard } from '../legal/LegalAccept'
import { AppPage } from '../shell'
import { Button, Counter, ErrorState, inputClass, Modal, Skeleton, Switch } from '../ui'

const CARD = 'rounded-card border border-white/80 bg-white/90 p-6 shadow-sm'
const DAY = 86_400_000

const money = (cents) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`
const feeOf = (cents) => Math.round(cents * 0.05) + 100
const dateInput = (iso) => (iso ? new Date(iso).toISOString().slice(0, 10) : '')
// A date picked as YYYY-MM-DD means the end of that day, local time.
const fromDateInput = (value) => (value ? new Date(`${value}T23:59:00`).toISOString() : null)

const STATUS = {
  draft: { label: 'Draft', className: 'bg-neutral-900/5 text-neutral-700' },
  open: { label: 'Open', className: 'bg-emerald-50 text-emerald-800' },
  full: { label: 'Full', className: 'bg-[#1269C1]/10 text-[#1269C1]' },
  picking: { label: 'Picking', className: 'bg-violet-50 text-violet-800' },
  paused: { label: 'Paused', className: 'bg-amber-50 text-amber-800' },
  completed: { label: 'Completed', className: 'bg-emerald-50 text-emerald-800' },
  closed: { label: 'Closed', className: 'bg-neutral-900/5 text-neutral-700' },
  cancelled: { label: 'Cancelled', className: 'bg-neutral-900/5 text-neutral-500' },
}

const formFrom = (p) => ({
  requirements: p.brief.requirements,
  shot_list: p.brief.shot_list,
  avoid: p.brief.avoid,
  match: p.match,
  requires_proof: p.requires_proof,
  price: String(p.price_cents / 100),
  answers_wanted: p.answers_wanted,
  submission_cap: p.submission_cap,
  deadline: dateInput(p.deadline_at),
})

const bodyFrom = (f) => ({
  brief: { requirements: f.requirements, shot_list: f.shot_list, avoid: f.avoid },
  match: f.match.filter((m) => m.attribute && m.value),
  requires_proof: f.requires_proof,
  price_cents: Math.round(Number(f.price) * 100),
  answers_wanted: f.answers_wanted,
  submission_cap: f.submission_cap,
  deadline_at: fromDateInput(f.deadline),
})

export default function PostingBuilder({ actions } = {}) {
  const { postingId } = useParams({ strict: false })
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['posting', postingId], queryFn: () => api.getPosting({ posting_id: postingId }) })
  const posting = q.data?.posting
  const [form, setForm] = useState(null)
  const [errors, setErrors] = useState({})
  const [confirm, setConfirm] = useState(null)
  const { user, refresh: refreshSession } = useSession()

  useEffect(() => {
    if (posting) setForm(formFrom(posting))
  }, [posting])

  const onError = (err) => {
    // Terms changed since this page loaded: reload them so the accept card shows.
    if (isTermsOutdated(err)) {
      refreshSession(user?.role)
      toast.error(err.message)
      return
    }
    const fe = err.field_errors ?? {}
    setErrors(fe)
    if (!Object.keys(fe).length) errorToast(err)
    else toast.error('Check the highlighted fields')
  }
  const refresh = (data) => {
    setErrors({})
    qc.setQueryData(['posting', postingId], (old) => ({ ...old, posting: data.posting }))
    qc.invalidateQueries({ queryKey: ['brand-questions'] })
  }

  const save = useMutation({
    mutationFn: () => api.updatePosting({ posting_id: postingId, ...bodyFrom(form) }),
    onSuccess: (data) => {
      refresh(data)
      toast.success('Draft saved')
    },
    onError,
  })
  const extend = useMutation({
    mutationFn: () => api.updatePosting({ posting_id: postingId, deadline_at: fromDateInput(form.deadline) }),
    onSuccess: (data) => {
      refresh(data)
      toast.success('Deadline moved')
    },
    onError,
  })
  const publish = useMutation({
    mutationFn: async () => {
      await api.updatePosting({ posting_id: postingId, ...bodyFrom(form) })
      return api.publishPosting({ posting_id: postingId })
    },
    onSuccess: (data) => {
      refresh(data)
      toast.success('Your posting is live')
    },
    onError,
  })
  const setStatus = useMutation({
    mutationFn: (action) => api.setPostingStatus({ posting_id: postingId, action }),
    onSuccess: (data) => {
      setConfirm(null)
      refresh(data)
    },
    onError: (err) => {
      setConfirm(null)
      toast.error(err.message)
    },
  })
  const redraft = useMutation({
    mutationFn: () => api.draftPostingBrief({ question_id: posting.question_id }),
    onSuccess: (d) => setForm((f) => ({ ...f, requirements: d.brief.requirements, shot_list: d.brief.shot_list, avoid: d.brief.avoid, match: d.match })),
    onError: (err) => toast.error(err.message),
  })

  if (q.isLoading || (posting && !form)) {
    return (
      <AppPage title="Posting">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          <Skeleton className="h-[640px] rounded-card bg-white/70" />
          <Skeleton className="h-96 rounded-card bg-white/70" />
        </div>
      </AppPage>
    )
  }
  if (q.isError) {
    return (
      <AppPage title="Posting">
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      </AppPage>
    )
  }

  const readOnly = !!q.data.read_only
  const draft = posting.status === 'draft' && !readOnly
  const live = (posting.status === 'open' || posting.status === 'paused') && !readOnly
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))
  const priceCents = Math.round(Number(form.price) * 100) || 0
  const perVideo = priceCents + feeOf(priceCents)
  const status = STATUS[posting.status] ?? STATUS.draft

  return (
    <AppPage title={draft ? 'New posting' : 'Posting'} actions={actions}>
      <div className="grid gap-4 pb-10 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <section className={cn(CARD, 'space-y-6')}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[22px] font-medium tracking-tight text-neutral-950">The brief</h2>
              {draft && (
                <Button variant="outline" leftIcon={Sparkles} loading={redraft.isPending} onClick={() => redraft.mutate()}>
                  Redraft with AI
                </Button>
              )}
            </div>
            <ListEditor title="What the video must show" items={form.requirements} onChange={set('requirements')} disabled={!draft} error={errors['brief.requirements']} max={8} />
            <ListEditor title="20-second shot list" items={form.shot_list} onChange={set('shot_list')} disabled={!draft} error={errors['brief.shot_list']} max={8} />
            <ListEditor title="Avoid" items={form.avoid} onChange={set('avoid')} disabled={!draft} error={errors['brief.avoid']} max={8} />
          </section>

          <section className={cn(CARD, 'space-y-5')}>
            <h2 className="text-[22px] font-medium tracking-tight text-neutral-950">Who can answer</h2>
            <MatchEditor rules={form.match} onChange={set('match')} disabled={!draft} error={errors.match} />
            <Switch label="Ask for proof they own it" checked={form.requires_proof} onChange={draft ? set('requires_proof') : () => {}} className="text-[16px]" />
          </section>

          <section className={cn(CARD, 'grid gap-6 sm:grid-cols-2')}>
            <label className="space-y-2">
              <span className="block text-[17px] font-medium text-neutral-950">Price per video</span>
              <div className="relative">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[16px] text-neutral-500">$</span>
                <input type="number" inputMode="decimal" min="20" step="1" value={form.price} onChange={(e) => set('price')(e.target.value)} disabled={!draft} aria-invalid={errors.price_cents ? true : undefined} className={cn(inputClass, 'h-12 pl-8 text-[17px]')} />
              </div>
              {errors.price_cents && <span className="block text-[15px] text-red-600">{errors.price_cents}</span>}
            </label>
            <label className="space-y-2">
              <span className="block text-[17px] font-medium text-neutral-950">Submissions close</span>
              <input type="date" value={form.deadline} min={dateInput(new Date(Date.now() + 3 * DAY).toISOString())} onChange={(e) => set('deadline')(e.target.value)} disabled={!draft && !live} aria-invalid={errors.deadline_at ? true : undefined} className={cn(inputClass, 'h-12 text-[17px]')} />
              {errors.deadline_at && <span className="block text-[15px] text-red-600">{errors.deadline_at}</span>}
            </label>
            <div className="space-y-2">
              <span className="block text-[17px] font-medium text-neutral-950">Answers you want</span>
              <Counter value={form.answers_wanted} min={1} max={10} label="Answers you want" onChange={(v) => setForm((f) => ({ ...f, answers_wanted: v, submission_cap: v * 5 }))} />
            </div>
            <div className="space-y-2">
              <span className="block text-[17px] font-medium text-neutral-950">Videos you'll review</span>
              <Counter value={form.submission_cap} min={form.answers_wanted} max={form.answers_wanted * 10} label="Videos you'll review" onChange={set('submission_cap')} />
              {errors.submission_cap && <span className="block text-[15px] text-red-600">{errors.submission_cap}</span>}
            </div>
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <section className={cn(CARD, 'space-y-4')}>
            {posting.product?.image_url && <img src={posting.product.image_url} alt="" className="aspect-[4/3] w-full rounded-inner bg-neutral-50 object-cover" />}
            <div className="flex items-center justify-between gap-3">
              <p className="text-[17px] font-medium text-neutral-950">{posting.product?.title}</p>
              <span className={cn('shrink-0 rounded-full px-3 py-1 text-[14px] font-medium', status.className)}>{status.label}</span>
            </div>
            <p className="text-[22px] font-medium leading-snug tracking-tight text-neutral-950">“{posting.question_text ?? q.data.question?.text}”</p>
          </section>

          <section className={cn(CARD, 'space-y-3 text-[16px]')}>
            <Row label="Creator gets" value={money(priceCents)} />
            <Row label="Creatory fee" value={money(feeOf(priceCents))} />
            <Row label="You pay per approved video" value={money(perVideo)} strong />
            <Row label={`Up to ${form.answers_wanted} ${form.answers_wanted === 1 ? 'video' : 'videos'}`} value={money(perVideo * form.answers_wanted)} strong />
          </section>

          <section className={cn(CARD, 'space-y-3')}>
            {draft && (
              <>
                {/* Publishing sets the brand's money aside: the current terms and brand agreement first (Phase 10 card 5). */}
                {q.data.can_publish &&
                  (missingDocs(user, ['terms', 'brand'], { brand_id: posting.brand_id }).length ? (
                    <LegalAcceptCard documents={['terms', 'brand']} brand_id={posting.brand_id} heading="Accept the terms to publish" nested />
                  ) : (
                    <Button variant="primary" size="lg" className="w-full" leftIcon={Send} loading={publish.isPending} onClick={() => publish.mutate()}>
                      Publish
                    </Button>
                  ))}
                <Button variant="outline" className="w-full" loading={save.isPending} onClick={() => save.mutate()}>
                  Save draft
                </Button>
                {q.data.can_publish && (
                  <Button variant="ghost" className="w-full" leftIcon={Trash2} onClick={() => setConfirm('cancel')}>
                    Discard draft
                  </Button>
                )}
              </>
            )}
            {live && (
              <>
                <Button variant="outline" className="w-full" loading={extend.isPending} disabled={form.deadline === dateInput(posting.deadline_at)} onClick={() => extend.mutate()}>
                  Move the deadline
                </Button>
                {q.data.can_publish && (
                  <>
                    {posting.status === 'open' ? (
                      <Button variant="outline" className="w-full" leftIcon={Pause} loading={setStatus.isPending && setStatus.variables === 'pause'} onClick={() => setStatus.mutate('pause')}>
                        Pause
                      </Button>
                    ) : (
                      <Button variant="outline" className="w-full" leftIcon={Play} loading={setStatus.isPending && setStatus.variables === 'resume'} onClick={() => setStatus.mutate('resume')}>
                        Resume
                      </Button>
                    )}
                    <Button variant="outline" className="w-full" leftIcon={Square} onClick={() => setConfirm('close')}>
                      Close submissions
                    </Button>
                    <Button variant="ghost" className="w-full" leftIcon={X} onClick={() => setConfirm('cancel')}>
                      Cancel posting
                    </Button>
                  </>
                )}
              </>
            )}
            {!draft && !live && <p className="text-center text-[17px] font-medium text-neutral-950">{status.label}</p>}
          </section>
        </aside>
      </div>

      <Modal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={confirm === 'close' ? 'Close submissions?' : draft ? 'Discard this draft?' : 'Cancel this posting?'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              Keep it
            </Button>
            <Button variant="danger" loading={setStatus.isPending} onClick={() => setStatus.mutate(confirm)}>
              {confirm === 'close' ? 'Close' : draft ? 'Discard' : 'Cancel posting'}
            </Button>
          </>
        }
      />
    </AppPage>
  )
}

function Row({ label, value, strong }) {
  return (
    <div className={cn('flex items-center justify-between gap-3', strong ? 'font-medium text-neutral-950' : 'text-neutral-700')}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  )
}

function ListEditor({ title, items, onChange, disabled, error, max }) {
  return (
    <div className="space-y-3">
      <h3 className="text-[17px] font-medium text-neutral-950">{title}</h3>
      <ul className="space-y-2">
        {items.map((item, i) => (
          <li key={i} className="flex gap-2">
            <input
              value={item}
              maxLength={200}
              disabled={disabled}
              aria-label={`${title} ${i + 1}`}
              onChange={(e) => onChange(items.map((v, j) => (j === i ? e.target.value : v)))}
              className={cn(inputClass, 'h-11 rounded-inner text-[16px]')}
            />
            {!disabled && (
              <button type="button" aria-label={`Remove ${title} ${i + 1}`} onClick={() => onChange(items.filter((_, j) => j !== i))} className="grid size-11 shrink-0 place-items-center rounded-full text-neutral-500 transition hover:bg-neutral-900/5 hover:text-neutral-900">
                <X className="size-4" aria-hidden />
              </button>
            )}
          </li>
        ))}
      </ul>
      {!disabled && items.length < max && (
        <Button size="sm" variant="ghost" leftIcon={Plus} onClick={() => onChange([...items, ''])}>
          Add
        </Button>
      )}
      {error && <p className="text-[15px] text-red-600">{error}</p>}
    </div>
  )
}

const ATTRIBUTES = MATCH_ATTRIBUTES.map((value) => ({ value, label: ATTRIBUTE_LABELS[value] }))

function MatchEditor({ rules, onChange, disabled, error }) {
  const update = (i, patch) => onChange(rules.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  return (
    <div className="space-y-3">
      {rules.length === 0 && disabled && <p className="text-[16px] text-neutral-700">Any owner</p>}
      {rules.map((r, i) => (
        <div key={i} className="flex flex-wrap gap-2 sm:flex-nowrap">
          <select value={r.attribute} disabled={disabled} onChange={(e) => update(i, { attribute: e.target.value })} aria-label="Attribute" className={cn(inputClass, 'h-11 w-full text-[16px] sm:w-56')}>
            {!ATTRIBUTES.some((a) => a.value === r.attribute) && r.attribute && <option value={r.attribute}>{r.attribute}</option>}
            {ATTRIBUTES.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </select>
          <select value={r.op} disabled={disabled} onChange={(e) => update(i, { op: e.target.value })} aria-label="Comparison" className={cn(inputClass, 'h-11 w-full text-[16px] sm:w-32')}>
            <option value=">=">at least</option>
            <option value="<=">at most</option>
            <option value="=">exactly</option>
          </select>
          <input value={r.value} disabled={disabled} maxLength={40} onChange={(e) => update(i, { value: e.target.value })} aria-label="Value" className={cn(inputClass, 'h-11 w-full text-[16px] sm:w-40')} />
          {!disabled && (
            <button type="button" aria-label="Remove rule" onClick={() => onChange(rules.filter((_, j) => j !== i))} className="grid size-11 shrink-0 place-items-center rounded-full text-neutral-500 transition hover:bg-neutral-900/5 hover:text-neutral-900">
              <X className="size-4" aria-hidden />
            </button>
          )}
        </div>
      ))}
      {!disabled && rules.length < 5 && (
        <Button size="sm" variant="ghost" leftIcon={Plus} onClick={() => onChange([...rules, { attribute: 'height_cm', op: '>=', value: '' }])}>
          Add a rule
        </Button>
      )}
      {error && <p className="text-[15px] text-red-600">{error}</p>}
    </div>
  )
}
