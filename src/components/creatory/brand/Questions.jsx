// Brand Questions (Phase 3 card 3, upgraded in Phase 9 card 4): shopper questions, best
// first or by product. Each shows how often it was asked, where it was found, up to 5
// quotes, and "Predicted" when the AI guessed it before anyone asked. "Post it" turns one
// into a draft posting in one click. "Find questions now" runs the question finder (once
// an hour). Demo sessions are read-only. UI rules: full width, only main text and
// visuals, card rule.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Check, ChevronDown, FileSpreadsheet, FileUp, Globe, Headset, Keyboard, MessageCircle, MessageCircleQuestion, Package, Pencil, RotateCcw, Search, Send, Sparkles, Star, Store, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/creatory/api'
import { timeAgo } from '@/lib/creatory/format'
import { useSession } from '@/lib/creatory/session'
import { cn } from '@/lib/utils'
import { AppPage } from '../shell'
import { Button, Chip, ErrorState, inputClass, SegmentedControl, Skeleton } from '../ui'

const CARD = 'rounded-card border border-white/80 bg-white/90 shadow-sm'
const BRAND_WIDE = 'brand'

const STATUS = {
  suggested: { label: 'Suggested', className: 'bg-amber-50 text-amber-800' },
  verified: { label: 'Verified', className: 'bg-[#1269C1]/10 text-[#1269C1]' },
  posted: { label: 'Posted', className: 'bg-violet-50 text-violet-800' },
  answered: { label: 'Answered', className: 'bg-emerald-50 text-emerald-800' },
  rejected: { label: 'Rejected', className: 'bg-neutral-900/5 text-neutral-600' },
}

// Where a question was found. Order matches the backend's SOURCES.
const SOURCE = {
  typed: { label: 'Typed by you', icon: Keyboard },
  widget: { label: 'Ask box', icon: MessageCircle },
  faq: { label: 'FAQ pages', icon: Globe },
  review: { label: 'Reviews', icon: Star },
  paa: { label: 'Google', icon: Search },
  csv: { label: 'CSV', icon: FileSpreadsheet },
  support: { label: 'Support', icon: Headset },
  predicted: { label: 'Predicted', icon: Sparkles },
}

// Reads every page (a brand has at most a few hundred). Keeps the first page's extras.
async function readAll(fetchPage, withMeta = false) {
  const items = []
  let cursor
  let meta = {}
  for (let i = 0; i < 10; i += 1) {
    const page = await fetchPage(cursor)
    if (i === 0) meta = page
    items.push(...page.items)
    if (!page.next_cursor) break
    cursor = page.next_cursor
  }
  return withMeta ? { items, source_counts: meta.source_counts ?? {}, search: meta.search ?? null } : items
}

export default function BrandQuestions() {
  const { user } = useSession()
  const brand_id = user.brand_id
  const readOnly = user.method === 'demo'
  const [tab, setTab] = useState('active')
  const [view, setView] = useState('ranked')
  const [source, setSource] = useState(null)

  const products = useQuery({
    queryKey: ['brand-products', { brand_id, status: 'active', all: true }],
    queryFn: () => readAll((cursor) => api.listBrandProducts({ brand_id, status: 'active', ...(cursor ? { cursor } : {}) })),
    enabled: !!brand_id,
  })
  const listed = useQuery({
    queryKey: ['brand-questions', { brand_id, tab, source }],
    queryFn: () =>
      readAll((cursor) => api.listBrandQuestions({ brand_id, ...(tab === 'rejected' ? { status: 'rejected' } : {}), ...(source ? { source } : {}), ...(cursor ? { cursor } : {}) }), true),
    enabled: !!brand_id,
    // While a search runs, new questions arrive within minutes: look again every 15 seconds.
    refetchInterval: (query) => (query.state.data?.search?.running ? 15_000 : false),
  })
  const questions = { ...listed, data: listed.data?.items }
  const counts = listed.data?.source_counts ?? {}
  const sourcesShown = Object.keys(SOURCE).filter((s) => counts[s] > 0)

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
  const shown = groups.filter((g) => byProduct.has(g.key) || (!readOnly && tab === 'active' && !source && !g.product?.archived))
  const canAdd = !readOnly && tab === 'active' && !source

  const loading = products.isLoading || questions.isLoading
  const failed = products.error ?? questions.error

  return (
    <AppPage title="Questions">
      <div className="space-y-4 pb-10">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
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
            <SegmentedControl
              value={view}
              onChange={setView}
              options={[
                { value: 'ranked', label: 'Best first' },
                { value: 'product', label: 'By product' },
              ]}
            />
          </div>
          {!readOnly && (
            <div className="flex flex-wrap items-start gap-2">
              <FindQuestions brand_id={brand_id} search={listed.data?.search} />
              <CsvImport brand_id={brand_id} />
            </div>
          )}
        </div>

        {(sourcesShown.length > 1 || source) && (
          <div role="group" aria-label="Where questions were found" className="flex flex-wrap gap-2">
            <Chip selected={!source} onClick={() => setSource(null)} className="h-10 px-5 text-sm">
              All
            </Chip>
            {Object.keys(SOURCE)
              .filter((s) => counts[s] > 0 || s === source)
              .map((s) => (
                <Chip key={s} icon={SOURCE[s].icon} selected={source === s} onClick={() => setSource(source === s ? null : s)} className="h-10 px-5 text-sm">
                  {SOURCE[s].label} · {counts[s] ?? 0}
                </Chip>
              ))}
          </div>
        )}

        {loading ? (
          Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-56 rounded-card bg-white/70" />)
        ) : failed ? (
          <ErrorState error={failed} onRetry={() => (products.refetch(), questions.refetch())} />
        ) : view === 'ranked' ? (
          <RankedQuestions questions={questions.data ?? []} products={products.data ?? []} brand_id={brand_id} canAdd={canAdd} readOnly={readOnly} empty={tab === 'rejected' ? 'Nothing rejected' : 'No questions yet'} />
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
              canAdd={canAdd && !g.product?.archived}
              readOnly={readOnly}
            />
          ))
        )}
      </div>
    </AppPage>
  )
}

// Every question in one list, best first, each with its product.
function RankedQuestions({ questions, products, brand_id, canAdd, readOnly, empty }) {
  return (
    <section className={cn(CARD, 'space-y-3 p-6')} aria-label="Questions, best first">
      {canAdd && <AddQuestion brand_id={brand_id} products={products} />}
      {questions.length === 0 ? (
        <div className="flex flex-col items-center gap-4 py-16">
          <MessageCircleQuestion className="size-12 text-[#1269C1]/40" aria-hidden />
          <p className="text-[22px] font-medium tracking-tight text-neutral-950">{empty}</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {questions.map((q) => (
            <QuestionRow key={q.id} question={q} readOnly={readOnly} showProduct />
          ))}
        </ul>
      )}
    </section>
  )
}

// Runs the question finder: the brand's site, reviews, Google and AI predictions.
// Once an hour (nightly runs count); new questions appear here when it finishes.
function FindQuestions({ brand_id, search }) {
  const qc = useQueryClient()
  const run = useMutation({
    mutationFn: () => api.runDiscovery({ brand_id }),
    onSuccess: () => {
      toast.success('Searching for questions. New ones show up here in a few minutes.')
      qc.invalidateQueries({ queryKey: ['brand-questions'] })
    },
    onError: (err) => {
      toast.error(err.reason === 'nothing_to_search' ? 'Add your website, Shopify store or products first.' : err.message)
      qc.invalidateQueries({ queryKey: ['brand-questions'] })
    },
  })
  const running = search?.running || run.isPending
  const waitMin = search?.next_search_at ? Math.max(1, Math.ceil((Date.parse(search.next_search_at) - Date.now()) / 60_000)) : 0
  const label = running ? 'Searching' : waitMin ? `Search again in ${waitMin} min` : 'Find questions now'
  const last = search?.last_finished_at ?? search?.last_started_at
  return (
    <div className="flex flex-col items-end gap-2">
      <Button variant="primary" className="h-10 gap-2 px-5" leftIcon={Search} loading={running} disabled={running || waitMin > 0} onClick={() => run.mutate()}>
        {label}
      </Button>
      {last && !running && <p className="text-[15px] text-neutral-600">Last searched {timeAgo(last)}</p>}
    </div>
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
        {canAdd && <AddQuestion brand_id={brand_id} fixedProductId={product?.id ?? null} />}
      </div>
    </section>
  )
}

function QuestionRow({ question: q, readOnly, showProduct = false }) {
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
  const [allQuotes, setAllQuotes] = useState(false)
  // "Post it", one click: a suggestion is verified first, the AI drafts a brief, a draft
  // posting is saved with it, and the builder opens on it.
  const post = useMutation({
    mutationFn: async () => {
      if (q.status === 'suggested') await api.updateQuestion({ question_id: q.id, action: 'verify' })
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
    onSuccess: (posting) => {
      qc.invalidateQueries({ queryKey: ['brand-questions'] })
      navigate({ to: '/brand/postings/$postingId', params: { postingId: posting.id } })
    },
    onError: (err) => {
      qc.invalidateQueries({ queryKey: ['brand-questions'] })
      toast.error(err.message)
    },
  })
  const status = STATUS[q.status] ?? STATUS.suggested
  const locked = q.status === 'posted' || q.status === 'answered'
  const pending = update.isPending ? update.variables?.action : null
  const quotes = allQuotes ? q.examples : q.examples.slice(0, 2)
  const sources = (q.sources ?? []).filter((s) => s !== 'predicted' && SOURCE[s])

  return (
    <li className="rounded-inner bg-neutral-900/[0.03] p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        {showProduct && (
          <div className="flex shrink-0 items-center gap-3 sm:w-56">
            {q.product?.image_url ? (
              <img src={q.product.image_url} alt="" loading="lazy" className="size-14 shrink-0 rounded-thumb bg-neutral-50 object-cover" />
            ) : (
              <div className="grid size-14 shrink-0 place-items-center rounded-thumb bg-[#1269C1]/5">
                {q.product ? <Package className="size-6 text-[#1269C1]/40" aria-hidden /> : <Store className="size-6 text-[#1269C1]/40" aria-hidden />}
              </div>
            )}
            <span className="min-w-0 truncate text-[15px] font-medium text-neutral-800">{q.product ? q.product.title : 'Whole brand'}</span>
          </div>
        )}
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
          {(sources.length > 0 || q.predicted) && (
            <div className="flex flex-wrap gap-2">
              {q.predicted && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-3 py-1 text-[14px] font-medium text-violet-800">
                  <Sparkles className="size-4" aria-hidden />
                  Predicted
                </span>
              )}
              {sources.map((s) => {
                const Icon = SOURCE[s].icon
                return (
                  <span key={s} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[14px] font-medium text-neutral-700 shadow-sm">
                    <Icon className="size-4 text-[#1269C1]" aria-hidden />
                    {SOURCE[s].label}
                  </span>
                )
              })}
            </div>
          )}
          {/* What shoppers really wrote, newest first (up to 5). */}
          {q.examples.length > 0 && (
            <ul className="space-y-1.5">
              {quotes.map((e, i) => {
                const Icon = SOURCE[e.kind]?.icon
                return (
                  <li key={i} className="flex gap-2 border-l-2 border-[#1269C1]/30 pl-3 text-[15px] text-neutral-700">
                    {Icon && <Icon className="mt-0.5 size-4 shrink-0 text-neutral-400" aria-label={SOURCE[e.kind].label} />}
                    {e.url ? (
                      <a href={e.url} target="_blank" rel="noopener noreferrer" className="italic underline-offset-2 hover:underline">
                        “{e.quote}”
                      </a>
                    ) : (
                      <span className="italic">“{e.quote}”</span>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          {q.examples.length > 2 && (
            <button type="button" onClick={() => setAllQuotes((v) => !v)} className="inline-flex items-center gap-1 text-[15px] font-medium text-[#1269C1] hover:underline">
              <ChevronDown className={cn('size-4 transition', allQuotes && 'rotate-180')} aria-hidden />
              {allQuotes ? 'Fewer quotes' : `${q.examples.length - 2} more quote${q.examples.length - 2 === 1 ? '' : 's'}`}
            </button>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {q.times_asked > 0 && <span className="text-[15px] font-medium text-neutral-950">Asked {q.times_asked.toLocaleString()}×</span>}
          {q.score != null && <span className="rounded-full bg-[#1269C1]/10 px-3 py-1 text-[14px] font-medium text-[#1269C1]">Score {Math.round(q.score)}</span>}
          <span className={cn('rounded-full px-3 py-1 text-[14px] font-medium', status.className)}>{status.label}</span>
        </div>
      </div>

      {!readOnly && !locked && !editing && (
        <div className="mt-3 flex flex-wrap gap-2">
          {(q.status === 'verified' || q.status === 'suggested') && q.product_id && (
            <Button size="sm" variant="primary" leftIcon={Send} loading={post.isPending} disabled={update.isPending} onClick={() => post.mutate()}>
              {post.isPending ? 'Drafting the brief' : 'Post it'}
            </Button>
          )}
          {q.status === 'suggested' && (
            <Button size="sm" variant="outline" leftIcon={Check} loading={pending === 'verify'} onClick={() => update.mutate({ action: 'verify' })}>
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

// fixedProductId: the product's own box (null = whole brand). Otherwise a product picker.
function AddQuestion({ brand_id, fixedProductId, products }) {
  const qc = useQueryClient()
  const picker = fixedProductId === undefined
  const [picked, setPicked] = useState('')
  const product_id = picker ? picked || null : fixedProductId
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
        {picker && (
          <select value={picked} onChange={(e) => setPicked(e.target.value)} aria-label="Product" className={cn(inputClass, 'h-11 text-[16px] sm:w-64')}>
            <option value="">Whole brand</option>
            {(products ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        )}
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
