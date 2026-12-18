// Public job listings (Phase 3 card 6): real open postings for anyone, signed in or not.
// /marketplace is the grid; /jobs/$postingId is one job. With no open postings the page
// shows "First jobs drop soon", never an empty grid or made-up jobs.
// UI rules: full width, main text and visuals only, card rule.
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight, BadgeCheck, Check, CircleHelp, Package, Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api } from '@/lib/creatory/api'
import { ATTRIBUTE_LABELS, attributeValue } from '@/lib/creatory/attributes'
import { canReport } from '@/lib/creatory/report-block'
import { useSession } from '@/lib/creatory/session'
import { cn } from '@/lib/utils'
import { ApplyWithVideo } from '../creator/ApplyWithVideo'
import { SafetyMenu } from '../ReportBlock'
import { Button, ErrorState, Skeleton } from '../ui'

export const JOB_CATEGORIES = [
  { value: 'apparel', label: 'Apparel' },
  { value: 'bags_travel', label: 'Bags & travel' },
  { value: 'footwear', label: 'Footwear' },
  { value: 'home_decor', label: 'Home' },
  { value: 'beauty', label: 'Beauty' },
  { value: 'other', label: 'Other' },
]

const CARD = 'rounded-card border border-white/80 bg-white/90 shadow-sm'
export const dollars = (cents) => `$${Math.round(cents / 100)}`
const shortDate = (iso) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
const spotsText = (n) => `${n} ${n === 1 ? 'spot' : 'spots'} left`

// Inside the creator app the card opens the creator job page and shows how the job
// fits them: "You own this" or the match result.
const MATCH_BADGE = {
  meets: { text: 'You match', cls: 'bg-[#1269C1] text-white' },
  unknown: { text: 'Add your details', cls: 'bg-white text-neutral-900' },
  does_not_meet: { text: "Doesn't fit you", cls: 'bg-white/90 text-neutral-600' },
}
export function JobCard({ job, className, creator = false }) {
  const link = creator ? { to: '/creator/marketplace/$campaignId', params: { campaignId: job.id } } : { to: '/jobs/$postingId', params: { postingId: job.id } }
  const badge = !creator ? null : job.owns_item ? { text: 'You own this', cls: 'bg-[#1269C1] text-white', Icon: BadgeCheck } : MATCH_BADGE[job.match]
  return (
    <Link {...link} className={cn(CARD, 'group flex h-full flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-md', className)}>
      <div className="relative aspect-[4/3] bg-neutral-100">
        {job.product?.image_url ? (
          <img src={job.product.image_url} alt="" loading="lazy" className="size-full object-cover" />
        ) : (
          <span className="grid size-full place-items-center text-neutral-400">
            <Package className="size-10" aria-hidden />
          </span>
        )}
        <span className="absolute left-4 top-4 rounded-full bg-white px-3 py-1.5 text-[17px] font-medium text-neutral-950 shadow-sm">{dollars(job.price_cents)}</span>
        {badge && (
          <span className={cn('absolute bottom-4 left-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[15px] font-medium shadow-sm', badge.cls)}>
            {badge.Icon && <badge.Icon className="size-4" aria-hidden />}
            {badge.text}
          </span>
        )}
        {creator && job.my_submission && <span className="absolute right-4 top-4 rounded-full bg-neutral-950 px-3 py-1.5 text-[15px] font-medium text-white shadow-sm">Video sent</span>}
      </div>
      <div className="flex flex-1 flex-col gap-4 p-6">
        <p className="text-[20px] font-medium leading-snug tracking-tight text-neutral-950">“{job.question_text}”</p>
        <div className="mt-auto flex items-center justify-between gap-3 text-[15px] text-neutral-700">
          <span className="flex min-w-0 items-center gap-2">
            {job.brand.logo_url ? <img src={job.brand.logo_url} alt="" className="size-7 shrink-0 rounded-full object-cover" /> : null}
            <span className="truncate">{job.product?.title ?? job.brand.name}</span>
          </span>
          <span className="shrink-0">{spotsText(job.spots_left)}</span>
        </div>
      </div>
    </Link>
  )
}

// Shown wherever there are no open jobs yet (landing plan, item 8).
export function DropSoon({ className, cta = true }) {
  return (
    <section className={cn('flex flex-col items-start gap-6 rounded-card bg-[#1269C1] p-8 text-white sm:flex-row sm:items-center sm:justify-between sm:p-10', className)}>
      <p className="max-w-2xl text-[30px] font-medium leading-tight tracking-tight sm:text-[40px]">First jobs drop soon.</p>
      {cta && (
        <Link to="/join" search={{ side: 'creator' }}>
          <Button variant="soft" size="lg" className="bg-white text-[#1269C1] hover:bg-white/90">
            Get notified <ArrowRight className="size-4" aria-hidden />
          </Button>
        </Link>
      )}
    </section>
  )
}

export default function Jobs({ creator = false }) {
  const search = useSearch({ strict: false })
  const navigate = useNavigate()
  const mine = creator && search.mine === true
  const { user } = useSession()
  const asDemo = creator && user?.method === 'demo' ? { creator_id: user.creator_id } : {}
  const category = JOB_CATEGORIES.some((c) => c.value === search.category) ? search.category : undefined
  const q = search.q || undefined
  const [text, setText] = useState(q ?? '')
  const pushed = useRef(q ?? '')
  const setParams = (patch) => navigate({ to: creator ? '/creator/marketplace' : '/marketplace', search: (prev) => ({ ...prev, ...patch }), replace: true, resetScroll: false })
  useEffect(() => {
    const next = text.trim()
    if (next === pushed.current) return
    const t = setTimeout(() => {
      pushed.current = next
      setParams({ q: next || undefined })
    }, 300)
    return () => clearTimeout(t)
  }, [text])

  const filters = creator ? { q, category, ...(mine ? { for_my_items: true } : {}), ...asDemo } : { q, category }
  const fetchPage = creator ? api.listMarketplace : api.listPublicPostings
  const list = useInfiniteQuery({
    queryKey: [creator ? 'marketplace' : 'public-postings', 'grid', filters],
    queryFn: ({ pageParam }) => fetchPage({ ...filters, cursor: pageParam }),
    initialPageParam: undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    placeholderData: keepPreviousData,
  })
  const all = useQuery({ queryKey: [creator ? 'marketplace' : 'public-postings', {}], queryFn: () => fetchPage(asDemo) })
  const ownedTotal = all.data?.owned_total ?? 0
  const items = list.data?.pages.flatMap((p) => p.items ?? []) ?? []
  const none = all.isSuccess && (all.data.items ?? []).length === 0
  const hasFilters = !!(q || category || mine)
  const clear = () => {
    setText('')
    pushed.current = ''
    setParams({ q: undefined, category: undefined, mine: undefined })
  }

  return (
    <div className="space-y-6 px-5 pb-16 pt-8 sm:px-8 lg:px-12">
      <h1 className="text-[40px] font-medium leading-[1.05] tracking-[-0.03em] text-neutral-950 sm:text-[56px]">{creator ? 'Jobs for what you own.' : 'Get paid to film what you own.'}</h1>
      {none ? (
        <DropSoon cta={!creator} />
      ) : (
        <>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
            <label className="relative block lg:w-[360px]">
              <span className="sr-only">Search jobs</span>
              <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-neutral-500" aria-hidden />
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search jobs" maxLength={100} className="h-12 w-full rounded-full border border-white/80 bg-white/90 pl-12 pr-4 text-[16px] shadow-sm outline-none focus:border-[#1269C1]/40 focus:ring-4 focus:ring-[#1269C1]/10" />
            </label>
            {creator && (
              <button type="button" aria-pressed={mine} onClick={() => setParams({ mine: mine ? undefined : true })} className={cn('inline-flex h-12 items-center gap-2 rounded-full border px-5 text-[16px] font-medium transition', mine ? 'border-[#1269C1] bg-[#1269C1] text-white' : 'border-white/80 bg-white/90 text-neutral-900 shadow-sm hover:border-[#1269C1]/40')}>
                <BadgeCheck className="size-5" aria-hidden />
                Things I own{ownedTotal ? ` · ${ownedTotal}` : ''}
              </button>
            )}
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Category">
              {[{ value: undefined, label: 'All' }, ...JOB_CATEGORIES].map((c) => {
                const active = c.value === category
                return (
                  <button key={c.label} type="button" role="tab" aria-selected={active} onClick={() => setParams({ category: c.value })} className={cn('h-10 rounded-full border px-4 text-[15px] font-medium transition', active ? 'border-[#1269C1] bg-[#1269C1] text-white' : 'border-white/80 bg-white/80 text-neutral-800 hover:border-[#1269C1]/40')}>
                    {c.label}
                  </button>
                )
              })}
            </div>
          </div>

          {list.isPending || all.isPending ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-96 rounded-card bg-white/70" />
              ))}
            </div>
          ) : list.isError ? (
            <ErrorState error={list.error} onRetry={() => list.refetch()} />
          ) : items.length === 0 ? (
            <div className={cn(CARD, 'grid place-items-center gap-4 p-10 text-center')}>
              <p className="text-[22px] font-medium tracking-tight text-neutral-950">{mine && !q && !category ? 'No open jobs for what you own yet.' : 'No jobs match.'}</p>
              {mine && (
                <Link to="/creator/stuff">
                  <Button variant="primary">Add what you own</Button>
                </Link>
              )}
              {hasFilters && (
                <Button variant="outline" leftIcon={X} onClick={clear}>
                  Clear filters
                </Button>
              )}
            </div>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {items.map((job) => (
                <li key={job.id}>
                  <JobCard job={job} creator={creator} />
                </li>
              ))}
            </ul>
          )}
          {list.hasNextPage && (
            <div className="flex justify-center">
              <Button variant="outline" size="lg" onClick={() => list.fetchNextPage()} disabled={list.isFetchingNextPage}>
                {list.isFetchingNextPage ? 'Loading…' : 'Show more'}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

const OPS = { '>=': 'at least', '<=': 'at most', '=': '' }

// creator: inside the creator app (back to /creator/marketplace, your own match per
// requirement). notFound: what to show instead when the id isn't an open job.
export function JobPage({ postingId: idProp, creator = false, notFound } = {}) {
  const params = useParams({ strict: false })
  const postingId = idProp ?? params.postingId
  const { user } = useSession()
  const q = useQuery({ queryKey: ['public-posting', postingId, !!user, creator], queryFn: () => api.getPublicPosting({ posting_id: postingId, ...(creator && user?.method === 'demo' ? { creator_id: user.creator_id } : {}) }), retry: (n, err) => err?.code !== 'not_found' && n < 2 })

  if (q.isPending) {
    return (
      <div className="grid gap-4 px-5 pb-16 pt-8 sm:px-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:px-12">
        <Skeleton className="h-[520px] rounded-card bg-white/70" />
        <Skeleton className="h-80 rounded-card bg-white/70" />
      </div>
    )
  }
  if (q.isError && notFound && q.error?.code === 'not_found') return notFound
  if (q.isError) {
    return (
      <div className="space-y-6 px-5 pb-16 pt-8 sm:px-8 lg:px-12">
        {q.error?.code === 'not_found' ? (
          <div className={cn(CARD, 'grid place-items-center gap-4 p-10 text-center')}>
            <p className="text-[24px] font-medium tracking-tight text-neutral-950">This job isn't open any more.</p>
            <Link to={creator ? '/creator/marketplace' : '/marketplace'}>
              <Button variant="primary">See open jobs</Button>
            </Link>
          </div>
        ) : (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        )}
      </div>
    )
  }

  const { posting: p, product, viewer } = q.data
  const brief = [
    { title: 'What the video must show', items: p.brief.requirements },
    { title: '20-second shot list', items: p.brief.shot_list },
    { title: 'Avoid', items: p.brief.avoid },
  ].filter((b) => b.items.length)

  return (
    <div className="space-y-4 px-5 pb-16 pt-8 sm:px-8 lg:px-12">
      <Link to={creator ? '/creator/marketplace' : '/marketplace'} className="inline-flex items-center gap-2 text-[16px] font-medium text-neutral-700 hover:text-neutral-950">
        <ArrowLeft className="size-4" aria-hidden /> All jobs
      </Link>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <section className={cn(CARD, 'grid gap-6 p-6 md:grid-cols-[280px_minmax(0,1fr)]')}>
            {product?.image_url ? (
              <img src={product.image_url} alt="" className="aspect-square w-full rounded-inner bg-neutral-50 object-cover" />
            ) : (
              <span className="grid aspect-square w-full place-items-center rounded-inner bg-neutral-100 text-neutral-400">
                <Package className="size-12" aria-hidden />
              </span>
            )}
            <div className="space-y-4">
              <div className="flex items-center gap-3 text-[16px] text-neutral-700">
                {p.brand.logo_url && <img src={p.brand.logo_url} alt="" className="size-8 rounded-full object-cover" />}
                <span className="min-w-0 flex-1 truncate">{p.brand.name}</span>
                <JobMenu posting={p} viewer={viewer} user={user} />
              </div>
              <h1 className="text-[30px] font-medium leading-tight tracking-tight text-neutral-950 sm:text-[36px]">“{p.question_text}”</h1>
              {product?.title && <p className="text-[18px] text-neutral-800">{product.title}</p>}
            </div>
          </section>

          {brief.map((b) => (
            <section key={b.title} className={cn(CARD, 'space-y-4 p-6')}>
              <h2 className="text-[20px] font-medium tracking-tight text-neutral-950">{b.title}</h2>
              <ul className="space-y-3">
                {b.items.map((item, i) => (
                  <li key={i} className="flex gap-3 text-[17px] leading-relaxed text-neutral-800">
                    <span className={cn('mt-1 grid size-6 shrink-0 place-items-center rounded-full', b.title === 'Avoid' ? 'bg-neutral-900/5 text-neutral-600' : 'bg-[#1269C1]/10 text-[#1269C1]')}>
                      {b.title === 'Avoid' ? <X className="size-3.5" aria-hidden /> : <Check className="size-3.5" aria-hidden />}
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <section className={cn(CARD, 'space-y-5 p-6')}>
            <p className="text-[44px] font-medium leading-none tracking-tight text-neutral-950">{dollars(p.price_cents)}</p>
            <div className="space-y-2 text-[17px] text-neutral-800">
              <p>{spotsText(p.spots_left)}</p>
              <p>Closes {shortDate(p.deadline_at)}</p>
            </div>
            {(p.match.length > 0 || p.requires_proof) && (
              <ul className="space-y-2 border-t border-neutral-900/10 pt-5">
                {p.match.map((m, i) => (
                  <Requirement key={i} rule={m} result={viewer.match_rules?.[i]} />
                ))}
                {p.requires_proof && <Requirement text="Photo proof you own it" result={viewer.proof === undefined ? undefined : { result: viewer.proof === 'verified' ? 'meets' : 'unknown' }} />}
              </ul>
            )}
            <ViewerAction viewer={viewer} posting={p} />
          </section>
        </aside>
      </div>
    </div>
  )
}

// ⋯ on a job: Report the posting and, for a creator, Block its brand (get_public_posting's
// brand.id). Nothing on the brand's own job (viewer.own: a signed-in member of its brand).
function JobMenu({ posting, viewer, user }) {
  const brandId = posting.brand.id ?? null
  if (!canReport(user, { mine: viewer?.own, brand_id: brandId })) return null
  const asCreator = user?.role === 'creator' && !!user?.creator_id && !!brandId
  return (
    <SafetyMenu
      label="Job options"
      className="-my-1"
      report={{ kind: 'posting', id: posting.id }}
      block={asCreator ? { as: 'creator', target: { brand_id: brandId, creator_id: user.creator_id }, name: posting.brand.name } : null}
    />
  )
}

const RESULT_ICON = {
  meets: { Icon: Check, cls: 'bg-[#1269C1] text-white' },
  unknown: { Icon: CircleHelp, cls: 'bg-neutral-900/5 text-neutral-700' },
  does_not_meet: { Icon: X, cls: 'bg-red-50 text-red-700' },
}
// One "who can answer" line. For a signed-in creator it also says how they fit.
function Requirement({ rule, text, result }) {
  const label = text ?? `${ATTRIBUTE_LABELS[rule.attribute] ?? rule.attribute.replace(/_/g, ' ')} ${OPS[rule.op]} ${attributeValue(rule.attribute, rule.value)}`.replace(/\s+/g, ' ')
  const r = result ? RESULT_ICON[result.result] : null
  return (
    <li className="flex items-center gap-3 text-[17px] text-neutral-900">
      {r ? (
        <span className={cn('grid size-7 shrink-0 place-items-center rounded-full', r.cls)}>
          <r.Icon className="size-4" aria-hidden />
        </span>
      ) : (
        <span className="size-2 shrink-0 rounded-full bg-neutral-400" aria-hidden />
      )}
      <span className="min-w-0">{label}</span>
    </li>
  )
}

const NOTE = 'rounded-inner px-4 py-3 text-center text-[17px] font-medium'
function ViewerAction({ viewer, posting }) {
  if (!viewer.signed_in) {
    return (
      <Link to="/join" search={{ side: 'creator' }} className="block">
        <Button variant="primary" size="lg" className="w-full">
          Sign up to apply
        </Button>
      </Link>
    )
  }
  if (viewer.my_submission) return <ApplyWithVideo viewer={viewer} posting={posting} />
  if (viewer.owns_item === undefined) return <p className={cn(NOTE, 'bg-neutral-900/5 text-neutral-800')}>Creators who own it can apply.</p>
  if (!viewer.owns_item) {
    return (
      <div className="space-y-3">
        <p className={cn(NOTE, 'bg-neutral-900/5 text-neutral-800')}>Only people who own it can answer.</p>
        <Link to="/creator/stuff" search={{ job: posting.id }} className="block">
          <Button variant="outline" size="lg" className="w-full">
            I own this
          </Button>
        </Link>
      </div>
    )
  }
  const needsProof = posting.requires_proof && viewer.proof !== 'verified'
  return (
    <div className="space-y-3">
      <p className={cn(NOTE, 'inline-flex w-full items-center justify-center gap-2 bg-[#1269C1] text-white')}>
        <BadgeCheck className="size-5" aria-hidden />
        {viewer.proof === 'verified' ? 'You own this · verified' : 'You own this'}
      </p>
      {needsProof ? (
        <Link to="/creator/stuff" search={{ job: posting.id }} className="block">
          <Button variant="outline" size="lg" className="w-full">
            Verify it to apply
          </Button>
        </Link>
      ) : (
        viewer.match === 'does_not_meet' ? (
          <p className={cn(NOTE, 'bg-neutral-900/5 text-neutral-800')}>This one doesn't fit your details.</p>
        ) : (
          <ApplyWithVideo viewer={viewer} posting={posting} />
        )
      )}
    </div>
  )
}
