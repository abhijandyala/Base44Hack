// Public marketplace: the base view of Creatory (signed-out landing + browse) and, with `embedded`,
// the creator's in-app marketplace. Search text and category live in the URL (?q=&category=).
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { motion } from 'framer-motion'
import { ArrowRight, Search, SearchX, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { CATEGORIES, CONTENT_TYPES, PLATFORMS } from '@/lib/creatory/fixtures'
import { platformLabel } from '@/lib/creatory/format'
import { homeFor, useSession } from '@/lib/creatory/session'
import { CampaignCard } from '../cards'
import { AppPage } from '../shell'
import { BrandLogo, Button, Chip, EmptyState, ErrorState, PageFade, VerifiedBadge, stagger } from '../ui'
import { CampaignCardSkeleton, SelectPill } from './parts'

const PLATFORM_OPTIONS = [{ value: '', label: 'All platforms' }, ...PLATFORMS.map((p) => ({ value: p, label: platformLabel(p) }))]
const TYPE_OPTIONS = [{ value: '', label: 'All content types' }, ...CONTENT_TYPES.map((t) => ({ value: t.value, label: t.label }))]
const CATEGORY_TABS = [{ value: 'all', label: 'All' }, ...CATEGORIES.map((c) => ({ value: c, label: c }))]

export default function Marketplace({ embedded = false }) {
  const search = useSearch({ strict: false })
  const navigate = useNavigate()
  const basePath = embedded ? '/creator/marketplace' : '/marketplace'
  const q = search.q || undefined
  const category = CATEGORIES.includes(search.category) ? search.category : undefined
  // Platform and content type are local: the route's search schema only carries q + category.
  const [platform, setPlatform] = useState()
  const [contentType, setContentType] = useState()

  // Search box: type freely, push to the URL after a short pause.
  const [text, setText] = useState(q ?? '')
  const pushed = useRef(q ?? '')
  useEffect(() => {
    if ((q ?? '') === pushed.current) return
    pushed.current = q ?? ''
    setText(q ?? '')
  }, [q])
  const setSearchParams = (patch) => navigate({ to: basePath, search: (prev) => ({ ...prev, ...patch }), replace: true, resetScroll: false })
  useEffect(() => {
    const next = text.trim()
    if (next === pushed.current) return
    const t = setTimeout(() => {
      pushed.current = next
      setSearchParams({ q: next || undefined })
    }, 300)
    return () => clearTimeout(t)
  }, [text])

  const filters = { search: q, category, platform, content_type: contentType }
  const list = useQuery({ queryKey: ['campaigns', filters], queryFn: () => api.listCampaigns(filters), placeholderData: keepPreviousData })
  const all = useQuery({ queryKey: ['campaigns', {}], queryFn: () => api.listCampaigns({}) })

  const campaigns = list.data?.campaigns ?? []
  const hasFilters = !!(q || category || platform || contentType)
  const clearAll = () => {
    setPlatform(undefined)
    setContentType(undefined)
    setText('')
    pushed.current = ''
    setSearchParams({ q: undefined, category: undefined })
  }

  const brands = useMemo(() => {
    const map = new Map()
    for (const c of all.data?.campaigns ?? []) {
      if (!c.brand) continue
      const entry = map.get(c.brand.id) ?? { brand: c.brand, count: 0 }
      entry.count += 1
      map.set(c.brand.id, entry)
    }
    return [...map.values()].sort((a, b) => b.count - a.count)
  }, [all.data])

  const cardTo = embedded ? '/creator/marketplace/$campaignId' : '/campaigns/$campaignId'

  const filterBar = (
    <FilterBar
      embedded={embedded}
      text={text}
      setText={setText}
      category={category}
      onCategory={(v) => setSearchParams({ category: v === 'all' ? undefined : v })}
      platform={platform}
      setPlatform={setPlatform}
      contentType={contentType}
      setContentType={setContentType}
      count={list.isPending ? null : campaigns.length}
      hasFilters={hasFilters}
      onClear={clearAll}
    />
  )

  const results = (
    <Results
      query={list}
      campaigns={campaigns}
      cardTo={cardTo}
      gridKey={JSON.stringify(filters)}
      onClear={clearAll}
      embedded={embedded}
    />
  )

  if (embedded) {
    return (
      <AppPage title="Marketplace" subtitle="Short video jobs from small brands. Pick the ones that fit you and earn on the side." onSearch={(v) => setText(v)} searchPlaceholder="Search campaigns">
        <PageFade className="space-y-5">
          {filterBar}
          {results}
        </PageFade>
      </AppPage>
    )
  }

  return (
    <PageFade>
      <Hero text={text} setText={setText} brandCount={brands.length} campaignCount={all.data?.campaigns.length} />
      <div className="sticky top-[72px] z-20 border-b border-white/60 bg-white/40 backdrop-blur-xl">
        <div className="mx-auto w-full max-w-[1760px] px-6 pt-3 lg:px-10">{filterBar}</div>
      </div>
      <div id="campaign-results" className="mx-auto w-full max-w-[1760px] scroll-mt-40 px-6 py-6 lg:px-10">
        {results}
      </div>
      <HowItWorks />
      <BrandStrip brands={brands} loading={all.isPending} onPick={(name) => setText(name)} />
    </PageFade>
  )
}

// ---------- Hero ----------
function Hero({ text, setText, brandCount, campaignCount }) {
  const { user, ready } = useSession()
  const rise = (delay) => ({ initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { delay } })
  return (
    <section className="relative">
      <div className="mx-auto flex max-w-4xl flex-col items-center px-4 pb-10 pt-14 text-center sm:px-6 sm:pt-20">
        <motion.span {...rise(0)} className="inline-flex items-center gap-2 rounded-full border border-white/80 bg-white/70 px-3.5 py-1.5 text-[13px] font-medium text-neutral-700 shadow-sm backdrop-blur">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-green-400 opacity-60" />
            <span className="relative inline-flex size-2 rounded-full bg-green-500" />
          </span>
          {campaignCount != null ? `${campaignCount} open video jobs from ${brandCount} brands` : 'New video jobs every day'}
        </motion.span>
        <motion.h1 {...rise(0.05)} className="mt-6 text-balance text-[40px] font-medium leading-[1.05] tracking-tight text-neutral-950 sm:text-[60px]">
          Short videos for small brands. Side income for creators.
        </motion.h1>
        <motion.p {...rise(0.1)} className="mt-5 max-w-xl text-pretty text-[17px] leading-relaxed text-neutral-500">
          Growing brands post simple video jobs, usually $10–$40 a clip. Creators pick the ones they like, film on their phone and earn on the side.
        </motion.p>
        <motion.form {...rise(0.15)} role="search" onSubmit={(e) => e.preventDefault()} className="relative mt-9 w-full max-w-2xl">
          <Search className="pointer-events-none absolute left-6 top-1/2 z-10 size-5 -translate-y-1/2 text-neutral-400" aria-hidden />
          <input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Search campaigns, brands or niches…"
            aria-label="Search campaigns, brands or niches"
            className="h-16 w-full rounded-full border border-white/80 bg-white/70 pl-14 pr-28 text-base text-neutral-900 shadow-[0_18px_40px_-18px_rgba(40,30,80,0.25)] backdrop-blur-xl placeholder:text-neutral-400 focus:border-white focus:bg-white/90 focus:outline-none focus:ring-4 focus:ring-neutral-950/5 [&::-webkit-search-cancel-button]:hidden"
          />
          {text && (
            <button type="button" onClick={() => setText('')} aria-label="Clear search" className="absolute right-[68px] top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-xl text-neutral-400 hover:bg-neutral-900/5 hover:text-neutral-700">
              <X className="size-4" aria-hidden />
            </button>
          )}
          <button
            type="submit"
            aria-label="Search"
            onClick={() => document.getElementById('campaign-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            className="absolute right-2.5 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-2xl bg-blue-600 text-white transition hover:bg-blue-700"
          >
            <ArrowRight className="size-[18px]" aria-hidden />
          </button>
        </motion.form>
        <motion.div {...rise(0.2)} className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          {ready && user ? (
            <Link to={homeFor(user)}>
              <Button variant="outline" rightIcon={ArrowRight}>
                Go to your {user.role === 'brand' ? 'brand' : 'creator'} dashboard
              </Button>
            </Link>
          ) : (
            <>
              <Link to="/sign-in" search={{ role: 'creator' }}>
                <Button variant="outline" rightIcon={ArrowRight}>
                  Earn as a creator
                </Button>
              </Link>
              <Link to="/sign-in" search={{ role: 'brand' }}>
                <Button variant="outline" rightIcon={ArrowRight}>
                  Get videos for your brand
                </Button>
              </Link>
            </>
          )}
        </motion.div>
      </div>
    </section>
  )
}

// ---------- Filters ----------
function FilterBar({ embedded, text, setText, category, onCategory, platform, setPlatform, contentType, setContentType, count, hasFilters, onClear }) {
  const current = category ?? 'all'
  return (
    <div className="space-y-3">
      {embedded && (
        <form role="search" onSubmit={(e) => e.preventDefault()} className="relative">
          <Search className="pointer-events-none absolute left-5 top-1/2 z-10 size-[18px] -translate-y-1/2 text-neutral-400" aria-hidden />
          <input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Search campaigns, brands or niches"
            aria-label="Search campaigns, brands or niches"
            className="h-12 w-full rounded-full border border-white/80 bg-white/70 pl-12 pr-4 text-[15px] shadow-sm backdrop-blur placeholder:text-neutral-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-neutral-950/5"
          />
        </form>
      )}
      <div role="group" aria-label="Category" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]">
        {CATEGORY_TABS.map((t) => (
          <Chip key={t.value} selected={current === t.value} onClick={() => onCategory(t.value)} className="shrink-0">
            {t.label}
          </Chip>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 pb-3">
        <SelectPill label="Platform" value={platform} onChange={setPlatform} options={PLATFORM_OPTIONS} className="w-[150px]" />
        <SelectPill label="Content type" value={contentType} onChange={setContentType} options={TYPE_OPTIONS} className="w-[175px]" />
        {hasFilters && (
          <button type="button" onClick={onClear} className="inline-flex h-9 items-center gap-1 rounded-full px-3 text-[13px] font-medium text-neutral-600 hover:bg-white/70 hover:text-neutral-950">
            <X className="size-3.5" aria-hidden /> Clear filters
          </button>
        )}
        <p className="ml-auto text-sm text-neutral-500" aria-live="polite">
          {count == null ? 'Loading campaigns…' : `${count} ${count === 1 ? 'campaign' : 'campaigns'}`}
        </p>
      </div>
    </div>
  )
}

// ---------- Results ----------
function Results({ query, campaigns, cardTo, gridKey, onClear, embedded }) {
  const grid = embedded ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 min-[1800px]:grid-cols-5' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5'
  // Masonry: the three card looks have different heights, like the reference bento.
  const columns = embedded ? 'columns-1 sm:columns-2 xl:columns-3 2xl:columns-4' : 'columns-1 sm:columns-2 lg:columns-3 xl:columns-4'
  if (query.isPending) {
    return (
      <div className={cn('grid gap-3', grid)} aria-busy="true" aria-label="Loading campaigns">
        {Array.from({ length: 8 }, (_, i) => (
          <CampaignCardSkeleton key={i} />
        ))}
      </div>
    )
  }
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />
  if (!campaigns.length) {
    return (
      <EmptyState
        icon={SearchX}
        title="No campaigns match"
        description="Try a different search, or clear the filters to see every open campaign."
        action={
          <Button variant="outline" onClick={onClear}>
            Clear filters
          </Button>
        }
        className="rounded-[28px] border border-white/80 bg-white/60 backdrop-blur-xl"
      />
    )
  }
  return (
    <motion.ul
      key={gridKey}
      variants={stagger.container}
      initial="hidden"
      animate="show"
      className={cn('gap-3 transition-opacity', columns, query.isPlaceholderData && 'opacity-60')}
    >
      {campaigns.map((c) => (
        <motion.li key={c.id} variants={stagger.item} className="mb-3 break-inside-avoid">
          <CampaignCard campaign={c} to={cardTo} params={{ campaignId: c.id }} />
        </motion.li>
      ))}
    </motion.ul>
  )
}

// ---------- Landing extras ----------
// Each step is one sentence: the bold lead is the step, the rest explains it.
const CREATOR_STEPS = [
  { lead: 'Browse campaigns', rest: 'from small brands that fit your niche. Every listing shows the rate and what to film.' },
  { lead: 'Apply with a quick pitch', rest: 'and the brand checks your profile and past videos before saying yes.' },
  { lead: 'Film on your phone and submit.', rest: 'Once the brand approves your clip, the job is done.' },
]

function HowItWorks() {
  return (
    <section aria-labelledby="how-title" className="mx-auto w-full max-w-[1760px] px-6 pb-6 pt-10 lg:px-10">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <h2 id="how-title" className="text-xl font-medium tracking-tight text-neutral-950">
          How it works for creators
        </h2>
        <Link to="/sign-in" search={{ role: 'creator' }}>
          <Button variant="black" rightIcon={ArrowRight}>
            Start earning
          </Button>
        </Link>
      </div>
      <ol className="grid gap-3 md:grid-cols-3">
        {CREATOR_STEPS.map((s, i) => (
          <motion.li
            key={s.lead}
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ delay: i * 0.08 }}
            className="rounded-[28px] border border-white/80 bg-white/70 p-6 shadow-[0_10px_30px_-12px_rgba(40,30,80,0.12)] backdrop-blur-xl"
          >
            <p className="text-lg font-medium leading-snug tracking-tight text-neutral-500">
              <span className="text-neutral-950">{s.lead}</span> {s.rest}
            </p>
          </motion.li>
        ))}
      </ol>
    </section>
  )
}

function BrandStrip({ brands, loading, onPick }) {
  if (!loading && !brands.length) return null
  return (
    <section aria-labelledby="brands-title" className="mx-auto w-full max-w-[1760px] px-6 pb-14 pt-6 lg:px-10">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <h2 id="brands-title" className="max-w-2xl text-xl font-medium tracking-tight text-neutral-500">
          <span className="text-neutral-950">Brands hiring now.</span> Small shops and growing labels, paying per short video.
        </h2>
        <Link to="/sign-in" search={{ role: 'brand' }}>
          <Button variant="outline" rightIcon={ArrowRight}>
            Post your own campaign
          </Button>
        </Link>
      </div>
      <ul className="flex flex-wrap gap-2">
        {loading
          ? Array.from({ length: 6 }, (_, i) => <li key={i} className="h-12 w-44 animate-pulse rounded-full bg-white/60" />)
          : brands.map(({ brand, count }) => (
              <li key={brand.id}>
                <button
                  type="button"
                  onClick={() => {
                    onPick(brand.name)
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                  className="flex h-12 items-center gap-2.5 rounded-full border border-white/80 bg-white/70 pl-1.5 pr-4 text-sm font-medium text-neutral-900 shadow-sm backdrop-blur transition hover:bg-white"
                >
                  <BrandLogo brand={brand} size={36} className="rounded-full" />
                  {brand.name}
                  {brand.is_verified && <VerifiedBadge size={15} label="Verified brand" />}
                  <span className="text-xs text-neutral-500">{count} open</span>
                </button>
              </li>
            ))}
      </ul>
    </section>
  )
}
