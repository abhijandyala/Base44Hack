// Brand › Discover: natural-language creator search, filters drawer, tabs, invite (single + bulk).
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { MessageSquare, Search, SearchX, SendHorizontal, SlidersHorizontal, Sprout, Star, TrendingUp, UserRound, Users, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { useSession } from '@/lib/creatory/session'
import { CreatorCard } from '@/components/creatory/cards'
import { AppPage } from '@/components/creatory/shell'
import { Avatar, Button, EmptyState, ErrorState, SegmentedControl, stagger } from '@/components/creatory/ui'
import { DiscoverFilters, EMPTY_FILTERS, applyFilters, countApplied } from './talent/DiscoverFilters'
import { InviteModal } from './talent/InviteModal'
import { GRID, MenuPanel, TalentCardSkeleton } from './talent/parts'
import { SEARCH_TIPS_KEY, SearchTips, SearchTipsBackdrop } from './talent/SearchTips'
import { searchCreators } from './talent/search'

const DAY = 86400000

const TABS = [
  { value: 'all', label: 'Creators', icon: Users, test: () => true },
  { value: 'top', label: 'Top rated', icon: Star, test: (c) => c.rating?.count > 0 && c.rating.score >= 4.7 },
  { value: 'rising', label: 'Rising', icon: TrendingUp, test: (c) => c.tier === 'rising' },
  { value: 'new', label: 'New', icon: Sprout, test: (c) => c.tier === 'new' || Date.now() - new Date(c.joined_at).getTime() < 60 * DAY },
]

export default function Discover() {
  const { user } = useSession()
  const brandId = user?.brand_id
  const navigate = useNavigate()
  const search = useSearch({ strict: false })
  const q = search.q ?? ''

  const [draft, setDraft] = useState(q)
  useEffect(() => setDraft(q), [q])
  const [tab, setTab] = useState('all')
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [tipsOpen, setTipsOpen] = useState(false)
  const [selected, setSelected] = useState([])
  const [inviteFor, setInviteFor] = useState(null)
  const [menuFor, setMenuFor] = useState(null)
  const [invitedNow, setInvitedNow] = useState([])
  const inputRef = useRef(null)

  const creatorsQ = useQuery({ queryKey: ['creators', {}], queryFn: () => api.listCreators({}) })
  const appsQ = useQuery({
    queryKey: ['applications', { brand_id: brandId }],
    queryFn: () => api.listApplications({ brand_id: brandId }),
    enabled: !!brandId,
  })

  const invited = useMemo(() => {
    const ids = new Set(invitedNow)
    for (const a of appsQ.data?.applications ?? []) if (a.status === 'invited') ids.add(a.creator_id)
    return ids
  }, [appsQ.data, invitedNow])

  const all = creatorsQ.data?.creators
  const matched = useMemo(() => (all ? applyFilters(searchCreators(all, q), filters) : []), [all, q, filters])
  const counts = useMemo(() => Object.fromEntries(TABS.map((t) => [t.value, matched.filter(t.test).length])), [matched])
  const results = useMemo(() => {
    const t = TABS.find((x) => x.value === tab)
    const list = matched.filter(t.test)
    if (tab === 'top') return [...list].sort((a, b) => b.rating.score - a.rating.score || b.rating.count - a.rating.count)
    return list
  }, [matched, tab])
  const byId = useMemo(() => new Map((all ?? []).map((c) => [c.id, c])), [all])
  const applied = countApplied(filters)

  const runSearch = useCallback((value) => navigate({ to: '/brand/discover', search: { q: value.trim() || undefined }, replace: true }), [navigate])

  const dismissTips = useCallback(() => {
    setTipsOpen(false)
    try {
      localStorage.setItem(SEARCH_TIPS_KEY, '1')
    } catch {
      /* storage unavailable: tips just show again next time */
    }
  }, [])

  const onFocus = () => {
    try {
      if (!localStorage.getItem(SEARCH_TIPS_KEY)) setTipsOpen(true)
    } catch {
      /* ignore */
    }
  }

  const toggleSelect = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
  const gridKey = `${tab}|${q}|${JSON.stringify(filters)}`
  const closeMenu = useCallback(() => setMenuFor(null), [])

  return (
    <AppPage title="Discover" subtitle="Find creators who film short, affordable videos for your brand, and invite them to a campaign.">
      {/* Search + filters */}
      <div className="flex items-center gap-2.5">
        <form
          role="search"
          className={cn(
            'relative flex h-14 flex-1 items-center rounded-full border border-white/80 bg-white/75 shadow-[0_14px_36px_-16px_rgba(40,30,80,0.22)] backdrop-blur-xl transition-shadow focus-within:bg-white/90',
            tipsOpen && 'z-50 ring-[3px] ring-neutral-950',
          )}
          onSubmit={(e) => {
            e.preventDefault()
            dismissTips()
            runSearch(draft)
          }}
        >
          <Search className="pointer-events-none absolute left-5 top-1/2 size-[18px] -translate-y-1/2 text-neutral-400" aria-hidden />
          <input
            ref={inputRef}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value)
              if (!e.target.value && q) runSearch('')
            }}
            onFocus={onFocus}
            placeholder="Describe who you want, or type @ and a name or handle"
            aria-label="Describe who you want, or type @ and a name or handle"
            className="h-full min-w-0 flex-1 rounded-full bg-transparent pl-12 pr-2 text-[15px] placeholder:text-neutral-400 focus:outline-none"
          />
          {draft && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setDraft('')
                runSearch('')
                inputRef.current?.focus()
              }}
              className="mr-1 grid size-9 shrink-0 place-items-center rounded-full text-neutral-400 hover:bg-neutral-950/5 hover:text-neutral-700"
            >
              <X className="size-5" strokeWidth={1.7} aria-hidden />
            </button>
          )}
          <button
            type="submit"
            aria-label="Search creators"
            title="Search"
            className="mr-2 grid size-10 shrink-0 place-items-center rounded-full bg-blue-600 text-white transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-600/25"
          >
            <SendHorizontal className="size-5" strokeWidth={1.7} aria-hidden />
          </button>
          <SearchTips
            open={tipsOpen}
            onClose={dismissTips}
            onPick={(example) => {
              setDraft(example)
              dismissTips()
              runSearch(example)
            }}
          />
        </form>
        <SearchTipsBackdrop open={tipsOpen} onClose={dismissTips} />
        <Button variant="soft" className="h-14 px-5 shadow-[0_14px_36px_-16px_rgba(40,30,80,0.22)] backdrop-blur-xl" leftIcon={SlidersHorizontal} onClick={() => setFiltersOpen(true)} aria-label={`Filters${applied ? `, ${applied} applied` : ''}`}>
          <span className="hidden sm:inline">Filters</span>
          {applied > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-neutral-950 px-1 text-[11px] font-bold leading-5 text-white">{applied}</span>}
        </Button>
      </div>

      {/* Tabs */}
      <div className="mt-5 max-w-full overflow-x-auto">
        <SegmentedControl options={TABS.map((t) => ({ value: t.value, label: t.label, icon: t.icon, count: all ? counts[t.value] : undefined }))} value={tab} onChange={setTab} />
      </div>

      {/* Result summary */}
      {all && (q || applied > 0) && (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-neutral-500" aria-live="polite">
          <span>
            <strong className="font-medium text-neutral-900">{results.length}</strong> {results.length === 1 ? 'creator' : 'creators'}
            {q && (
              <>
                {' '}
                for <span className="font-medium text-neutral-900">“{q}”</span>
              </>
            )}
            {applied > 0 && ` · ${applied} ${applied === 1 ? 'filter' : 'filters'}`}
          </span>
          <button
            type="button"
            className="rounded-full border border-neutral-300/70 bg-white/60 px-3 py-1 text-xs font-medium text-neutral-800 backdrop-blur hover:bg-white"
            onClick={() => {
              setFilters(EMPTY_FILTERS)
              setDraft('')
              runSearch('')
            }}
          >
            Clear all
          </button>
        </div>
      )}

      {/* Grid */}
      <div className="mt-5 pb-24">
        {creatorsQ.isPending ? (
          <div className={GRID}>
            {Array.from({ length: 8 }, (_, i) => (
              <TalentCardSkeleton key={i} />
            ))}
          </div>
        ) : creatorsQ.isError ? (
          <ErrorState error={creatorsQ.error} onRetry={creatorsQ.refetch} />
        ) : results.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="No creators match"
            description={q ? 'Try describing a topic, a place or a platform, or loosen your filters.' : 'Loosen your filters or pick another tab to see more creators.'}
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setFilters(EMPTY_FILTERS)
                  setTab('all')
                  setDraft('')
                  runSearch('')
                }}
              >
                Clear search and filters
              </Button>
            }
          />
        ) : (
          <motion.div key={gridKey} className={GRID} variants={stagger.container} initial="hidden" animate="show">
            {results.map((c) => (
              <motion.div key={c.id} variants={stagger.item} className={cn('relative', menuFor === c.id && 'z-20')}>
                <CreatorCard
                  creator={c}
                  to="/creators/$creatorId"
                  params={{ creatorId: c.id }}
                  selected={selected.includes(c.id)}
                  onSelect={toggleSelect}
                  invited={invited.has(c.id)}
                  onInvite={(cr) => setInviteFor([cr])}
                  onMessage={(cr) => setMenuFor((m) => (m === cr.id ? null : cr.id))}
                />
                <MenuPanel
                  open={menuFor === c.id}
                  onClose={closeMenu}
                  label={`Actions for ${c.name}`}
                  className="bottom-[60px] right-3"
                  items={[
                    { label: 'View profile', icon: UserRound, onClick: () => navigate({ to: '/creators/$creatorId', params: { creatorId: c.id } }) },
                    { label: 'Message', icon: MessageSquare, onClick: () => navigate({ to: '/brand/messages', search: { creator: c.id } }) },
                  ]}
                />
              </motion.div>
            ))}
          </motion.div>
        )}
      </div>

      {/* Bulk invite bar */}
      <AnimatePresence>
        {selected.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className="fixed inset-x-0 bottom-6 z-30 flex justify-center px-4 lg:pl-[104px]"
          >
            <div role="region" aria-label="Selected creators" className="flex max-w-full items-center gap-3 rounded-full bg-neutral-950 py-2 pl-3 pr-2 text-white shadow-2xl shadow-black/30">
              <span className="hidden -space-x-2 sm:flex">
                {selected.slice(0, 4).map((id) => {
                  const c = byId.get(id)
                  return c ? <Avatar key={id} name={c.name} color={c.avatar_color} src={c.avatar_url} size={28} className="rounded-full ring-2 ring-neutral-950" /> : null
                })}
              </span>
              <span className="whitespace-nowrap text-sm font-medium">{selected.length} selected</span>
              <button type="button" onClick={() => setSelected([])} className="rounded-full px-3 py-1 text-sm text-white/70 hover:bg-white/10 hover:text-white">
                Clear
              </button>
              <Button size="md" variant="primary" onClick={() => setInviteFor(selected.map((id) => byId.get(id)).filter(Boolean))}>
                Invite {selected.length} {selected.length === 1 ? 'creator' : 'creators'}
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <DiscoverFilters open={filtersOpen} onClose={() => setFiltersOpen(false)} filters={filters} onChange={setFilters} resultCount={results.length} />
      <InviteModal
        open={!!inviteFor}
        onClose={() => setInviteFor(null)}
        creators={inviteFor ?? []}
        brandId={brandId}
        onInvited={(ids, _campaign, freshIds) => {
          setInvitedNow((prev) => [...new Set([...prev, ...freshIds])])
          setSelected((s) => s.filter((id) => !ids.includes(id)))
        }}
      />
    </AppPage>
  )
}
