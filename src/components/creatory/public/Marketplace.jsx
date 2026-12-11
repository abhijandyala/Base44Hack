// Public marketplace: the base view of Creatory (signed-out landing + browse) and, with `embedded`,
// the creator's in-app marketplace. Search text and category live in the URL (?q=&category=).
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { motion } from 'framer-motion'
import { ArrowRight, BadgeCheck, Clapperboard, Search, SearchX, Send, Store, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { CATEGORIES, CONTENT_TYPES, PLATFORMS } from '@/lib/creatory/fixtures'
import { platformLabel } from '@/lib/creatory/format'
import { homeFor, useSession } from '@/lib/creatory/session'
import { CampaignCard } from '../cards'
import { AppPage } from '../shell'
import { BrandLogo, Button, EmptyState, ErrorState, PageFade, UnderlineTabs, stagger } from '../ui'
import { CampaignCardSkeleton, SelectPill } from './parts'

const PLATFORM_OPTIONS = [{ value: '', label: 'All platforms' }, ...PLATFORMS.map((p) => ({ value: p, label: platformLabel(p) }))]
const TYPE_OPTIONS = [{ value: '', label: 'All content types' }, ...CONTENT_TYPES.map((t) => ({ value: t.value, label: t.label }))]
const CATEGORY_TABS = [{ value: 'all', label: 'All' }, ...CATEGORIES.map((c) => ({ value: c, label: c }))]

export default function Marketplace({ embedded = false }) {
  const search = useSearch({ strict: false })
  const navigate = useNavigate()
  const basePath = embedded ? '/creator/marketplace' : '/'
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
      <AppPage title="Marketplace" subtitle="Open campaigns from brands looking for creators like you." onSearch={(v) => setText(v)} searchPlaceholder="Search campaigns">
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
      <div className="sticky top-16 z-20 border-b border-zinc-200/70 bg-[#F7F7F8]/90 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 pt-3 sm:px-6">{filterBar}</div>
      </div>
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{results}</div>
      <HowItWorks />
      <BrandStrip brands={brands} loading={all.isPending} onPick={(name) => setText(name)} />
    </PageFade>
  )
}

// ---------- Hero ----------
function Hero({ text, setText, brandCount, campaignCount }) {
  const { user, ready } = useSession()
  return (
    <section className="relative overflow-hidden border-b border-zinc-200/70">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_50%_0%,#E8EEFC_0%,rgba(247,247,248,0)_70%)]" />
      <div aria-hidden className="pointer-events-none absolute -left-24 top-10 size-72 rounded-full bg-pink-200/30 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -right-24 top-24 size-72 rounded-full bg-sky-200/40 blur-3xl" />
      <div className="relative mx-auto flex max-w-3xl flex-col items-center px-4 pb-10 pt-12 text-center sm:px-6 sm:pt-16">
        <motion.span initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-[13px] font-semibold text-neutral-700 shadow-sm ring-1 ring-zinc-200">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-green-400 opacity-60" />
            <span className="relative inline-flex size-2 rounded-full bg-green-500" />
          </span>
          {campaignCount != null ? `${campaignCount} open campaigns from ${brandCount} brands` : 'Open campaigns, updated daily'}
        </motion.span>
        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="mt-5 text-balance text-[40px] font-extrabold leading-[1.05] tracking-tight text-neutral-950 sm:text-[56px]"
        >
          Short videos. Real brands. Paid work.
        </motion.h1>
        <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="mt-4 max-w-xl text-[17px] text-neutral-500">
          Browse campaigns from brands that want creator content, apply in a minute, and start filming once they say yes.
        </motion.p>
        <motion.form
          role="search"
          onSubmit={(e) => e.preventDefault()}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="relative mt-8 w-full max-w-2xl"
        >
          <Search className="pointer-events-none absolute left-5 top-1/2 size-5 -translate-y-1/2 text-neutral-400" aria-hidden />
          <input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Search campaigns, brands or niches"
            aria-label="Search campaigns, brands or niches"
            className="h-14 w-full rounded-2xl border border-zinc-200 bg-white pl-14 pr-12 text-base text-neutral-900 shadow-[0_8px_30px_rgba(0,0,0,0.06)] placeholder:text-neutral-400 focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-500/10 [&::-webkit-search-cancel-button]:hidden"
          />
          {text && (
            <button type="button" onClick={() => setText('')} aria-label="Clear search" className="absolute right-4 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-neutral-400 hover:bg-zinc-100 hover:text-neutral-700">
              <X className="size-4" aria-hidden />
            </button>
          )}
        </motion.form>
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          {ready && user ? (
            <Link to={homeFor(user)}>
              <Button variant="black" size="lg" rightIcon={ArrowRight}>
                Go to your {user.role === 'brand' ? 'brand' : 'creator'} dashboard
              </Button>
            </Link>
          ) : (
            <>
              <Link to="/sign-in" search={{ role: 'creator' }}>
                <Button variant="black" size="lg" rightIcon={ArrowRight}>
                  Earn as a creator
                </Button>
              </Link>
              <Link to="/sign-in" search={{ role: 'brand' }}>
                <Button variant="outline" size="lg">
                  Hire creators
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
  return (
    <div className="space-y-3">
      {embedded && (
        <form role="search" onSubmit={(e) => e.preventDefault()} className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-neutral-400" aria-hidden />
          <input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Search campaigns, brands or niches"
            aria-label="Search campaigns, brands or niches"
            className="h-12 w-full rounded-full border border-transparent bg-zinc-100 pl-11 pr-4 text-[15px] placeholder:text-neutral-500 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10"
          />
        </form>
      )}
      <UnderlineTabs tabs={CATEGORY_TABS} value={category ?? 'all'} onChange={onCategory} className="gap-5" />
      <div className="flex flex-wrap items-center gap-2 pb-3">
        <SelectPill label="Platform" value={platform} onChange={setPlatform} options={PLATFORM_OPTIONS} className="w-[150px]" />
        <SelectPill label="Content type" value={contentType} onChange={setContentType} options={TYPE_OPTIONS} className="w-[175px]" />
        {hasFilters && (
          <button type="button" onClick={onClear} className="inline-flex h-9 items-center gap-1 rounded-full px-3 text-[13px] font-medium text-neutral-600 hover:bg-zinc-200/60 hover:text-neutral-950">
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
  const grid = embedded ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
  if (query.isPending) {
    return (
      <div className={cn('grid gap-4', grid)} aria-busy="true" aria-label="Loading campaigns">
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
        className="rounded-2xl border border-dashed border-zinc-200 bg-white"
      />
    )
  }
  return (
    <motion.ul
      key={gridKey}
      variants={stagger.container}
      initial="hidden"
      animate="show"
      className={cn('grid gap-4 transition-opacity', grid, query.isPlaceholderData && 'opacity-60')}
    >
      {campaigns.map((c) => (
        <motion.li key={c.id} variants={stagger.item}>
          <CampaignCard campaign={c} to={cardTo} params={{ campaignId: c.id }} className="h-full" />
        </motion.li>
      ))}
    </motion.ul>
  )
}

// ---------- Landing extras ----------
const STEPS = [
  { icon: Search, title: 'Browse open campaigns', body: 'Filter by niche, platform and content type. Every listing shows the rate and what to film.' },
  { icon: Send, title: 'Apply with a short pitch', body: 'Tell the brand why you fit. They review your profile and past videos, then accept.' },
  { icon: Clapperboard, title: 'Film, submit, get approved', body: 'Upload your video in the app. The brand approves it or asks for a quick change.' },
]

function HowItWorks() {
  return (
    <section aria-labelledby="how-title" className="mx-auto max-w-7xl px-4 pb-6 pt-8 sm:px-6">
      <div className="rounded-[20px] border border-zinc-200 bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">For creators</p>
            <h2 id="how-title" className="mt-1 text-2xl font-bold tracking-tight text-neutral-950">
              How it works
            </h2>
          </div>
          <Link to="/sign-in" search={{ role: 'creator' }}>
            <Button variant="black" rightIcon={ArrowRight}>
              Start as a creator
            </Button>
          </Link>
        </div>
        <ol className="mt-6 grid gap-4 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <motion.li
              key={s.title}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-40px' }}
              transition={{ delay: i * 0.08 }}
              className="relative rounded-2xl bg-zinc-50 p-5 ring-1 ring-zinc-100"
            >
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl border border-zinc-200 bg-white text-neutral-800 shadow-sm">
                  <s.icon className="size-[18px]" aria-hidden />
                </span>
                <span className="text-xs font-semibold text-neutral-400">Step {i + 1}</span>
              </div>
              <h3 className="mt-4 text-[15px] font-semibold text-neutral-950">{s.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-neutral-500">{s.body}</p>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  )
}

function BrandStrip({ brands, loading, onPick }) {
  if (!loading && !brands.length) return null
  return (
    <section aria-labelledby="brands-title" className="mx-auto max-w-7xl px-4 pb-10 sm:px-6">
      <div className="flex flex-col gap-5 rounded-[20px] bg-neutral-950 p-6 text-white sm:p-8 lg:flex-row lg:items-center">
        <div className="lg:w-72 lg:shrink-0">
          <h2 id="brands-title" className="text-xl font-bold tracking-tight">
            Brands hiring now
          </h2>
          <p className="mt-1 text-sm text-white/60">Want your brand here? Post a campaign and get applicants fast.</p>
          <Link to="/sign-in" search={{ role: 'brand' }} className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-white hover:underline">
            <Store className="size-4" aria-hidden /> Hire creators <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
        <ul className="flex flex-1 flex-wrap gap-2">
          {loading
            ? Array.from({ length: 6 }, (_, i) => <li key={i} className="h-11 w-36 animate-pulse rounded-xl bg-white/10" />)
            : brands.map(({ brand, count }) => (
                <li key={brand.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onPick(brand.name)
                      window.scrollTo({ top: 0, behavior: 'smooth' })
                    }}
                    className="flex h-11 items-center gap-2.5 rounded-xl bg-white/[0.07] pl-1.5 pr-3.5 text-sm font-medium ring-1 ring-white/10 transition hover:bg-white/[0.14]"
                  >
                    <BrandLogo brand={brand} size={32} className="ring-1 ring-white/20" />
                    {brand.name}
                    {brand.is_verified && <BadgeCheck className="size-4 text-blue-400" aria-label="Verified brand" />}
                    <span className="text-xs text-white/50">{count} open</span>
                  </button>
                </li>
              ))}
        </ul>
      </div>
    </section>
  )
}
