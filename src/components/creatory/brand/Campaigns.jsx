// Brand Campaigns list: Active / Archived / Drafts tabs with counts, search, grid/list toggle.
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { Archive, FilePen, LayoutGrid, List, Megaphone, PlusCircle, Search, SearchX } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { timeAgo } from '@/lib/creatory/format'
import { useSession } from '@/lib/creatory/session'
import { AppPage } from '@/components/creatory/shell'
import { Button, EmptyState, ErrorState, SegmentedControl } from '@/components/creatory/ui'
import { CampaignRow, CampaignRowSkeleton } from './core/CampaignRow'
import { draftKey, isPristine, readDraft, STEPS } from './core/wizard-model'

const TABS = [
  { value: 'active', label: 'Active' },
  { value: 'archived', label: 'Archived' },
  { value: 'draft', label: 'Drafts' },
]

const EMPTY = {
  active: { icon: Megaphone, title: 'No active campaigns', description: 'Publish a campaign and creators can start applying from the marketplace.' },
  archived: { icon: Archive, title: 'No archived campaigns', description: 'Campaigns you archive stay here for future reference.' },
  draft: { icon: FilePen, title: 'No drafts', description: 'A campaign you start but don’t publish is saved here.' },
}

export default function BrandCampaigns() {
  const { user } = useSession()
  const brand_id = user.brand_id
  const [tab, setTab] = useState('active')
  const [search, setSearch] = useState('')
  const [view, setView] = useState('list')
  const [localDraft, setLocalDraft] = useState(null)

  const campaigns = useQuery({ queryKey: ['campaigns', { brand_id, only_marketplace: false }], queryFn: () => api.listCampaigns({ brand_id, only_marketplace: false }), enabled: !!brand_id })
  const submissions = useQuery({ queryKey: ['submissions', { brand_id }], queryFn: () => api.listSubmissions({ brand_id }), enabled: !!brand_id })

  useEffect(() => {
    const d = readDraft(brand_id)
    setLocalDraft(d && !isPristine(d) ? d : null)
  }, [brand_id])

  const all = campaigns.data?.campaigns ?? []
  const videosBy = useMemo(() => {
    const m = {}
    for (const s of submissions.data?.submissions ?? []) m[s.campaign_id] = (m[s.campaign_id] ?? 0) + 1
    return m
  }, [submissions.data])
  const counts = { active: 0, archived: 0, draft: localDraft ? 1 : 0 }
  for (const c of all) if (counts[c.status] != null) counts[c.status] += 1
  const list = all.filter((c) => c.status === tab).filter((c) => !search.trim() || c.title.toLowerCase().includes(search.trim().toLowerCase()))
  const showLocalDraft = tab === 'draft' && localDraft && (!search.trim() || localDraft.title.toLowerCase().includes(search.trim().toLowerCase()))
  const grid = view === 'grid'

  return (
    <AppPage title="Campaigns" subtitle="Every brief you’ve posted, who applied, and the videos coming in.">
      <div className="mx-auto max-w-[1600px]">
        <div className="flex flex-wrap items-center gap-3">
          <Link to="/brand/campaigns/new">
            <Button variant="primary" leftIcon={PlusCircle}>
              New Campaign
            </Button>
          </Link>
          <SegmentedControl options={TABS.map((t) => ({ ...t, count: campaigns.isLoading ? null : counts[t.value] || null }))} value={tab} onChange={setTab} />
          <div className="relative ml-auto w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-neutral-400" aria-hidden />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search campaigns" aria-label="Search campaigns" className="h-10 w-full rounded-full border border-white/80 bg-white/70 pl-9 pr-4 text-sm shadow-sm backdrop-blur placeholder:text-neutral-400 focus:border-neutral-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-neutral-900/5" />
          </div>
        </div>

        <div className="mb-3 mt-6 flex items-center justify-between">
          <h2 className="text-xl font-medium tracking-tight text-neutral-950">{TABS.find((t) => t.value === tab).label}</h2>
          <div className="flex rounded-2xl border border-white/80 bg-white/50 p-1 backdrop-blur" role="group" aria-label="Layout">
            {[
              { v: 'list', icon: List, label: 'List view' },
              { v: 'grid', icon: LayoutGrid, label: 'Grid view' },
            ].map((o) => (
              <button key={o.v} type="button" aria-label={o.label} aria-pressed={view === o.v} onClick={() => setView(o.v)} className={cn('grid size-9 place-items-center rounded-xl transition', view === o.v ? 'bg-neutral-950 text-white shadow-sm' : 'text-neutral-500 hover:text-neutral-800')}>
                <o.icon className="size-5" strokeWidth={1.7} aria-hidden />
              </button>
            ))}
          </div>
        </div>

        {campaigns.isError ? (
          <ErrorState error={campaigns.error} onRetry={() => campaigns.refetch()} />
        ) : campaigns.isLoading ? (
          <div className={cn('grid gap-3', grid && 'md:grid-cols-2 xl:grid-cols-3')}>
            {[0, 1, 2].map((i) => (
              <CampaignRowSkeleton key={i} grid={grid} />
            ))}
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div key={`${tab}-${view}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
              {list.length === 0 && !showLocalDraft ? (
                search.trim() ? (
                  <EmptyState icon={SearchX} title="No matches" description={`No ${TABS.find((t) => t.value === tab).label.toLowerCase()} campaigns match “${search}”.`} action={<Button variant="outline" onClick={() => setSearch('')}>Clear search</Button>} />
                ) : (
                  <EmptyState
                    {...EMPTY[tab]}
                    action={
                      tab !== 'archived' && (
                        <Link to="/brand/campaigns/new">
                          <Button variant="primary" leftIcon={PlusCircle}>
                            New Campaign
                          </Button>
                        </Link>
                      )
                    }
                  />
                )
              ) : (
                <div className={cn('grid gap-3', grid && 'md:grid-cols-2 xl:grid-cols-3')}>
                  {showLocalDraft && <LocalDraftCard draft={localDraft} brand_id={brand_id} onDiscard={() => setLocalDraft(null)} />}
                  {list.map((c, i) => (
                    <motion.div key={c.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
                      <CampaignRow campaign={c} videos={videosBy[c.id] ?? 0} grid={grid} />
                    </motion.div>
                  ))}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </div>
    </AppPage>
  )
}

// Unsaved wizard progress kept on this device.
function LocalDraftCard({ draft, brand_id, onDiscard }) {
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-[28px] border border-dashed border-neutral-300 bg-white/50 p-4 backdrop-blur">
      <FilePen className="size-6 shrink-0 text-neutral-900" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-medium text-neutral-950">{draft.title.trim() || 'Untitled campaign'}</p>
        <p className="text-xs text-neutral-500">
          In progress on this device · stopped at {STEPS[draft.step]?.label ?? 'Basics'}
          {draft.saved_at ? ` · ${timeAgo(draft.saved_at)}` : ''}
        </p>
      </div>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => {
          localStorage.removeItem(draftKey(brand_id))
          onDiscard()
        }}
      >
        Discard
      </Button>
      <Link to="/brand/campaigns/new">
        <Button variant="primary" size="sm">
          Continue editing
        </Button>
      </Link>
    </div>
  )
}
