// Brand Postings tab (Phase 3 card 5): every posting with its product, status, price
// and real video counts, in Live / Drafts / Ended tabs. Rows open the posting builder.
// UI rules: full width, main text and visuals only, card rule.
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { MessageCircleQuestion, Package } from 'lucide-react'
import { useState } from 'react'
import { api } from '@/lib/creatory/api'
import { useSession } from '@/lib/creatory/session'
import { cn } from '@/lib/utils'
import { AppPage } from '../shell'
import { Button, ErrorState, SegmentedControl, Skeleton } from '../ui'

const LIVE = new Set(['open', 'full', 'picking', 'paused'])
const ENDED = new Set(['completed', 'closed', 'cancelled'])
const TABS = [
  { value: 'live', label: 'Live', match: (p) => LIVE.has(p.status) },
  { value: 'draft', label: 'Drafts', match: (p) => p.status === 'draft' },
  { value: 'ended', label: 'Ended', match: (p) => ENDED.has(p.status) },
]

export const POSTING_STATUS = {
  draft: { label: 'Draft', className: 'bg-neutral-900/5 text-neutral-700' },
  open: { label: 'Open', className: 'bg-emerald-50 text-emerald-800' },
  full: { label: 'Full', className: 'bg-[#1269C1]/10 text-[#1269C1]' },
  picking: { label: 'Picking', className: 'bg-violet-50 text-violet-800' },
  paused: { label: 'Paused', className: 'bg-amber-50 text-amber-800' },
  completed: { label: 'Completed', className: 'bg-emerald-50 text-emerald-800' },
  closed: { label: 'Closed', className: 'bg-neutral-900/5 text-neutral-700' },
  cancelled: { label: 'Cancelled', className: 'bg-neutral-900/5 text-neutral-500' },
}

export const money = (cents) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`
const shortDate = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : null)

export default function BrandPostings() {
  const { user } = useSession()
  const brand_id = user.brand_id
  const [tab, setTab] = useState('live')
  const q = useQuery({ queryKey: ['brand-postings', { brand_id }], queryFn: () => api.listBrandPostings({ brand_id }), enabled: !!brand_id })
  const all = q.data?.items ?? []
  const current = TABS.find((t) => t.value === tab)
  const rows = all.filter(current.match)

  return (
    <AppPage
      title="Postings"
      actions={
        <Link to="/brand/questions">
          <Button variant="primary" leftIcon={MessageCircleQuestion}>
            Post a question
          </Button>
        </Link>
      }
    >
      <div className="space-y-4 pb-10">
        <SegmentedControl value={tab} onChange={setTab} options={TABS.map((t) => ({ value: t.value, label: `${t.label} ${all.filter(t.match).length}` }))} />
        {q.isLoading ? (
          <div className="space-y-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-32 rounded-card bg-white/70" />
            ))}
          </div>
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : rows.length === 0 ? (
          <Empty tab={tab} hasAny={all.length > 0} />
        ) : (
          <ul className="space-y-4">
            {rows.map((p) => (
              <li key={p.id}>
                <PostingRow posting={p} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </AppPage>
  )
}

export function PostingRow({ posting: p, compact }) {
  const status = POSTING_STATUS[p.status] ?? POSTING_STATUS.draft
  const c = p.counts
  const stats = [
    { label: 'Ready to pick', value: c.ready, strong: c.ready > 0 },
    { label: 'Checking', value: c.checking },
    { label: 'Approved', value: `${c.approved}/${p.answers_wanted}` },
  ]
  return (
    <Link
      to="/brand/postings/$postingId"
      params={{ postingId: p.id }}
      className="grid gap-4 rounded-card border border-white/80 bg-white/90 p-6 shadow-sm transition hover:border-[#1269C1]/30 hover:shadow-md lg:grid-cols-[minmax(0,1fr)_360px] lg:items-center"
    >
      <div className="flex min-w-0 items-center gap-4">
        {p.product?.image_url ? (
          <img src={p.product.image_url} alt="" className="size-20 shrink-0 rounded-inner bg-neutral-50 object-cover" />
        ) : (
          <span className="grid size-20 shrink-0 place-items-center rounded-inner bg-neutral-100 text-neutral-400">
            <Package className="size-7" aria-hidden />
          </span>
        )}
        <div className="min-w-0 space-y-2">
          <p className={cn('font-medium leading-snug tracking-tight text-neutral-950', compact ? 'text-[18px]' : 'text-[20px]')}>“{p.question_text ?? 'Untitled'}”</p>
          <div className="flex flex-wrap items-center gap-2 text-[15px] text-neutral-700">
            <span className={cn('rounded-full px-3 py-1 text-[14px] font-medium', status.className)}>{status.label}</span>
            {p.product?.title && <span className="truncate">{p.product.title}</span>}
            <span className="font-medium text-neutral-950">{money(p.price_cents)}</span>
            {p.deadline_at && LIVE.has(p.status) && <span>Closes {shortDate(p.deadline_at)}</span>}
          </div>
        </div>
      </div>
      {p.status !== 'draft' && (
        <dl className="grid grid-cols-3 gap-2">
          {stats.map((s) => (
            <div key={s.label} className={cn('rounded-inner px-3 py-3 text-center', s.strong ? 'bg-[#1269C1] text-white' : 'bg-neutral-900/[0.04] text-neutral-950')}>
              <dd className="text-[22px] font-medium tabular-nums leading-none">{s.value}</dd>
              <dt className={cn('mt-1.5 text-[14px]', s.strong ? 'text-white/85' : 'text-neutral-600')}>{s.label}</dt>
            </div>
          ))}
        </dl>
      )}
    </Link>
  )
}

function Empty({ tab, hasAny }) {
  const text = {
    live: hasAny ? 'Nothing live right now.' : 'Post your first question.',
    draft: 'No drafts.',
    ended: 'Nothing has ended yet.',
  }[tab]
  return (
    <div className="grid place-items-center gap-4 rounded-card border border-white/80 bg-white/90 p-10 text-center shadow-sm">
      <span className="grid size-14 place-items-center rounded-full bg-[#1269C1]/10 text-[#1269C1]">
        <MessageCircleQuestion className="size-6" aria-hidden />
      </span>
      <p className="text-[22px] font-medium tracking-tight text-neutral-950">{text}</p>
      {tab === 'live' && (
        <Link to="/brand/questions">
          <Button variant="primary">Pick a question</Button>
        </Link>
      )}
    </div>
  )
}
