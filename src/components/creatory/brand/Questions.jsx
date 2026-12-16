// Brand Questions (Phase 3 card 3): each product with the shopper questions about it.
// Brands type questions by hand now; discovery (Phase 9) fills times asked and example
// quotes, which show here only when a question really has them. Demo sessions are
// read-only. UI rules: full width, only main text and visuals, card rule.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Check, FileUp, MessageCircleQuestion, Package, Pencil, RotateCcw, Send, Store, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/creatory/api'
import { useSession } from '@/lib/creatory/session'
import { cn } from '@/lib/utils'
import { AppPage } from '../shell'
import { Button, Chip, ErrorState, inputClass, Skeleton } from '../ui'

const CARD = 'rounded-card border border-white/80 bg-white/90 shadow-sm'
const BRAND_WIDE = 'brand'

const STATUS = {
  suggested: { label: 'Suggested', className: 'bg-amber-50 text-amber-800' },
  verified: { label: 'Verified', className: 'bg-[#1269C1]/10 text-[#1269C1]' },
  posted: { label: 'Posted', className: 'bg-violet-50 text-violet-800' },
  answered: { label: 'Answered', className: 'bg-emerald-50 text-emerald-800' },
  rejected: { label: 'Rejected', className: 'bg-neutral-900/5 text-neutral-600' },
}

// Reads every page (a brand has at most a few hundred in Phase 3).
async function readAll(fetchPage) {
  const items = []
  let cursor
  for (let i = 0; i < 10; i += 1) {
    const page = await fetchPage(cursor)
    items.push(...page.items)
    if (!page.next_cursor) break
    cursor = page.next_cursor
  }
  return items
}

export default function BrandQuestions() {
  const { user } = useSession()
  const brand_id = user.brand_id
  const readOnly = user.method === 'demo'
  const [tab, setTab] = useState('active')

  const products = useQuery({
    queryKey: ['brand-products', { brand_id, status: 'active', all: true }],
    queryFn: () => readAll((cursor) => api.listBrandProducts({ brand_id, status: 'active', ...(cursor ? { cursor } : {}) })),
    enabled: !!brand_id,
  })
  const questions = useQuery({
    queryKey: ['brand-questions', { brand_id, tab }],
    queryFn: () => readAll((cursor) => api.listBrandQuestions({ brand_id, ...(tab === 'rejected' ? { status: 'rejected' } : {}), ...(cursor ? { cursor } : {}) })),
    enabled: !!brand_id,
  })

  const byProduct = new Map()
  for (const q of questions.data ?? []) {
    const key = q.product_id ?? BRAND_WIDE
    if (!byProduct.has(key)) byProduct.set(key, [])
    byProduct.get(key).push(q)
  }
  // Active products, then any product a question points at that's now archived, then the whole brand.
  const groups = [...(products.data ?? []).map((p) => ({ key: p.id, product: p }))]
  for (const q of questions.data ?? []) {
    if (q.product && !groups.some((g) => g.key === q.product.id)) groups.push({ key: q.product.id, product: { ...q.product, archived: true } })
  }
  groups.push({ key: BRAND_WIDE, product: null })
  // A card is only worth showing if it has questions or a box to add one.
  const shown = groups.filter((g) => byProduct.has(g.key) || (!readOnly && tab === 'active' && !g.product?.archived))

  const loading = products.isLoading || questions.isLoading
  const failed = products.error ?? questions.error

  return (
    <AppPage title="Questions">
      <div className="space-y-4 pb-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
        <div role="tablist" aria-label="Question status" className="flex gap-2">
          {[
            { value: 'active', label: 'Active' },
            { value: 'rejected', label: 'Rejected' },
          ].map((t) => (
            <Chip key={t.value} role="tab" aria-selected={tab === t.value} selected={tab === t.value} onClick={() => setTab(t.value)} className="h-10 px-5 text-sm shadow-sm">
              {t.label}
            </Chip>
          ))}
        </div>
          {!readOnly && <CsvImport brand_id={brand_id} />}
        </div>

        {loading ? (
          Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-56 rounded-card bg-white/70" />)
        ) : failed ? (
          <ErrorState error={failed} onRetry={() => (products.refetch(), questions.refetch())} />
        ) : shown.length === 0 ? (
          <div className={cn(CARD, 'flex flex-col items-center gap-4 p-6 py-16')}>
            <MessageCircleQuestion className="size-12 text-[#1269C1]/40" aria-hidden />
            <p className="text-[22px] font-medium tracking-tight text-neutral-950">{tab === 'rejected' ? 'Nothing rejected' : 'No questions yet'}</p>
          </div>
        ) : (
          shown.map((g) => (
            <ProductQuestions
              key={g.key}
              brand_id={brand_id}
              product={g.product}
              questions={byProduct.get(g.key) ?? []}
              canAdd={!readOnly && tab === 'active' && !g.product?.archived}
              readOnly={readOnly}
            />
          ))
        )}
      </div>
    </AppPage>
  )
}

function ProductQuestions({ brand_id, product, questions, canAdd, readOnly }) {
  return (
    <section className={cn(CARD, 'grid gap-6 p-6 lg:grid-cols-[360px_minmax(0,1fr)]')} aria-label={product ? product.title : 'Whole brand'}>
      <div className="flex items-center gap-4 lg:flex-col lg:items-stretch">
        {product ? (
          product.image_url ? (
            <img src={product.image_url} alt="" loading="lazy" className="size-20 shrink-0 rounded-inner bg-neutral-50 object-cover lg:aspect-[4/3] lg:size-auto lg:w-full" />
          ) : (
            <div className="grid size-20 shrink-0 place-items-center rounded-inner bg-[#1269C1]/5 lg:aspect-[4/3] lg:size-auto lg:w-full">
              <Package className="size-10 text-[#1269C1]/40" aria-hidden />
            </div>
          )
        ) : (
          <div className="grid size-20 shrink-0 place-items-center rounded-inner bg-[#1269C1]/5 lg:aspect-[4/3] lg:size-auto lg:w-full">
            <Store className="size-10 text-[#1269C1]/40" aria-hidden />
          </div>
        )}
        <h2 className="text-[20px] font-medium leading-snug tracking-tight text-neutral-950">{product ? product.title : 'Whole brand'}</h2>
      </div>

      <div className="min-w-0 space-y-3">
        {questions.length > 0 && (
          <ul className="space-y-3">
            {questions.map((q) => (
              <QuestionRow key={q.id} question={q} readOnly={readOnly} />
            ))}
          </ul>
        )}
        {canAdd && <AddQuestion brand_id={brand_id} product_id={product?.id ?? null} />}
      </div>
    </section>
  )
}

function QuestionRow({ question: q, readOnly }) {
  const qc = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(q.text)
  const [error, setError] = useState(null)
  const update = useMutation({
    mutationFn: (body) => api.updateQuestion({ question_id: q.id, ...body }),
    onSuccess: () => {
      setEditing(false)
      setError(null)
      qc.invalidateQueries({ queryKey: ['brand-questions'] })
    },
    onError: (err) => (editing ? setError(err.field_errors?.text ?? err.message) : toast.error(err.message)),
  })
  const navigate = useNavigate()
  // "Post it": the AI drafts a brief, a draft posting is saved, and the builder opens.
  const post = useMutation({
    mutationFn: async () => {
      const d = await api.draftPostingBrief({ question_id: q.id })
      const { posting } = await api.createPosting({
        brand_id: q.brand_id,
        question_id: q.id,
        brief: d.brief,
        match: d.match,
        price_cents: d.suggested_price_cents,
        deadline_at: new Date(Date.now() + 14 * 86_400_000).toISOString(),
      })
      return posting
    },
    onSuccess: (posting) => navigate({ to: '/brand/postings/$postingId', params: { postingId: posting.id } }),
    onError: (err) => toast.error(err.message),
  })
  const status = STATUS[q.status] ?? STATUS.suggested
  const locked = q.status === 'posted' || q.status === 'answered'
  const pending = update.isPending ? update.variables?.action : null

  return (
    <li className="rounded-inner bg-neutral-900/[0.03] p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1 space-y-2">
          {editing ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                update.mutate({ action: 'edit', text })
              }}
              className="flex flex-col gap-2 sm:flex-row"
            >
              <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} autoFocus aria-label="Question" aria-invalid={error ? true : undefined} className={cn(inputClass, 'h-11 text-[16px]')} />
              <div className="flex gap-2">
                <Button type="submit" variant="primary" loading={pending === 'edit'} disabled={text.trim().length < 5}>
                  Save
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setEditing(false)
                    setText(q.text)
                    setError(null)
                  }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          ) : (
            <p className="text-[17px] font-medium leading-snug text-neutral-950">{q.text}</p>
          )}
          {error && <p className="text-[15px] text-red-600">{error}</p>}
          {/* Filled by discovery and the widget (Phase 9); empty for typed questions. */}
          {q.examples.length > 0 && (
            <ul className="space-y-1.5">
              {q.examples.map((e, i) => (
                <li key={i} className="border-l-2 border-[#1269C1]/30 pl-3 text-[15px] italic text-neutral-700">
                  “{e.quote}”
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {q.times_asked > 0 && <span className="text-[15px] font-medium text-neutral-950">Asked {q.times_asked.toLocaleString()}×</span>}
          <span className={cn('rounded-full px-3 py-1 text-[14px] font-medium', status.className)}>{status.label}</span>
        </div>
      </div>

      {!readOnly && !locked && !editing && (
        <div className="mt-3 flex flex-wrap gap-2">
          {q.status === 'verified' && q.product_id && (
            <Button size="sm" variant="primary" leftIcon={Send} loading={post.isPending} onClick={() => post.mutate()}>
              {post.isPending ? 'Drafting the brief' : 'Post it'}
            </Button>
          )}
          {q.status === 'suggested' && (
            <Button size="sm" variant="primary" leftIcon={Check} loading={pending === 'verify'} onClick={() => update.mutate({ action: 'verify' })}>
              Verify
            </Button>
          )}
          {q.status === 'rejected' ? (
            <Button size="sm" variant="outline" leftIcon={RotateCcw} loading={pending === 'verify'} onClick={() => update.mutate({ action: 'verify' })}>
              Restore
            </Button>
          ) : (
            <>
              <Button size="sm" variant="outline" leftIcon={Pencil} onClick={() => setEditing(true)}>
                Edit
              </Button>
              <Button size="sm" variant="ghost" leftIcon={X} loading={pending === 'reject'} onClick={() => update.mutate({ action: 'reject' })}>
                Reject
              </Button>
            </>
          )}
        </div>
      )}
    </li>
  )
}

function AddQuestion({ brand_id, product_id }) {
  const qc = useQueryClient()
  const [text, setText] = useState('')
  const [error, setError] = useState(null)
  const add = useMutation({
    mutationFn: () => api.addQuestion({ brand_id, ...(product_id ? { product_id } : {}), text }),
    onSuccess: () => {
      setText('')
      setError(null)
      qc.invalidateQueries({ queryKey: ['brand-questions'] })
    },
    onError: (err) => setError(err.field_errors?.text ?? err.message),
  })
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        add.mutate()
      }}
      className="space-y-2"
    >
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setError(null)
          }}
          maxLength={200}
          placeholder={product_id ? 'Type a question shoppers ask about this product' : 'Type a question shoppers ask about your brand'}
          aria-label="New question"
          aria-invalid={error ? true : undefined}
          className={cn(inputClass, 'h-11 text-[16px]')}
        />
        <Button type="submit" variant="primary" className="h-11" loading={add.isPending} disabled={text.trim().length < 5}>
          Add question
        </Button>
      </div>
      {error && <p className="text-[15px] text-red-600">{error}</p>}
    </form>
  )
}

// A CSV of shopper questions (question, product, date, source) goes to the question finder.
// The imported questions appear here once the finder has grouped them.
function CsvImport({ brand_id }) {
  const input = useRef(null)
  const [busy, setBusy] = useState(false)
  const [problems, setProblems] = useState(null)
  const pick = async (file) => {
    if (!file) return
    if (file.size > 2_000_000) {
      toast.error('The file is over 2 MB.')
      return
    }
    setBusy(true)
    setProblems(null)
    try {
      const { base44 } = await import('@/api/base44Client')
      const { file_url } = await base44.integrations.Core.UploadFile({ file })
      const out = await api.importQuestionsCsv({ brand_id, file_url })
      toast.success(`${out.imported} question${out.imported === 1 ? '' : 's'} imported`)
      if (out.row_errors?.length) setProblems(out.row_errors)
    } catch (err) {
      toast.error(err?.message ?? "We couldn't import that file.")
      if (err?.row_errors?.length) setProblems(err.row_errors)
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }
  return (
    <div className="flex flex-col items-end gap-2">
      <input ref={input} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      <Button variant="outline" className="h-10 gap-2 px-5" loading={busy} onClick={() => input.current?.click()}>
        <FileUp className="size-4" aria-hidden />
        Import CSV
      </Button>
      {problems && (
        <div role="alert" className={cn(CARD, 'w-full max-w-xl space-y-2 p-6')}>
          <div className="flex items-center justify-between gap-4">
            <p className="text-[17px] font-medium text-neutral-950">{problems.length} row{problems.length === 1 ? '' : 's'} skipped</p>
            <button type="button" aria-label="Close" onClick={() => setProblems(null)} className="rounded-full p-1 text-neutral-500 hover:bg-neutral-900/5">
              <X className="size-4" aria-hidden />
            </button>
          </div>
          {problems.slice(0, 8).map((p, i) => (
            <p key={i} className="text-[15px] text-neutral-700">
              Row {p.row}: {p.message}
            </p>
          ))}
        </div>
      )}
    </div>
  )
}
