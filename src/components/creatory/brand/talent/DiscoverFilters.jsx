// Creator filters drawer for Discover: category, platform, tier, min engagement, location.
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown, Gem, LayoutGrid, MapPin, MonitorPlay, TrendingUp } from 'lucide-react'
import { useState } from 'react'
import { CATEGORIES, PLATFORMS } from '@/lib/creatory/fixtures'
import { platformLabel } from '@/lib/creatory/format'
import { Button, Chip, Drawer, PlatformIcon, inputClass } from '@/components/creatory/ui'

export const EMPTY_FILTERS = { categories: [], platforms: [], tiers: [], minEngagement: 0, location: '' }

export const TIERS = [
  { value: 'new', label: 'New' },
  { value: 'rising', label: 'Rising' },
  { value: 'pro', label: 'Pro' },
  { value: 'top', label: 'Top' },
]

export function countApplied(f) {
  return f.categories.length + f.platforms.length + f.tiers.length + (f.minEngagement > 0 ? 1 : 0) + (f.location.trim() ? 1 : 0)
}

export function applyFilters(creators, f) {
  const loc = f.location.trim().toLowerCase()
  return creators.filter(
    (c) =>
      (!f.categories.length || c.categories.some((x) => f.categories.includes(x))) &&
      (!f.platforms.length || c.platforms.some((p) => f.platforms.includes(p.platform))) &&
      (!f.tiers.length || f.tiers.includes(c.tier)) &&
      c.stats.engagement_rate >= f.minEngagement &&
      (!loc || c.location.toLowerCase().includes(loc)),
  )
}

const toggle = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

function Section({ icon: Icon, title, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className="border-b border-zinc-100 py-4 last:border-0">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-2 text-left text-[15px] font-semibold text-neutral-950">
        <Icon className="size-4 text-neutral-500" aria-hidden />
        <span className="flex-1">{title}</span>
        <ChevronDown className={`size-4 text-neutral-400 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
            <div className="pt-3">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}

export function DiscoverFilters({ open, onClose, filters, onChange, resultCount }) {
  const applied = countApplied(filters)
  const set = (patch) => onChange({ ...filters, ...patch })
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Creator filters"
      width={380}
      footer={
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" disabled={!applied} onClick={() => onChange(EMPTY_FILTERS)}>
            Clear filters
          </Button>
          <Button variant="black" className="flex-1" onClick={onClose}>
            Show {resultCount} {resultCount === 1 ? 'creator' : 'creators'}
          </Button>
        </div>
      }
    >
      <p className="-mt-1 text-sm text-neutral-500" aria-live="polite">
        {applied} applied
      </p>
      <Section icon={LayoutGrid} title="Category">
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <Chip key={c} selected={filters.categories.includes(c)} onClick={() => set({ categories: toggle(filters.categories, c) })}>
              {c}
            </Chip>
          ))}
        </div>
      </Section>
      <Section icon={MonitorPlay} title="Platform">
        <div className="flex flex-wrap gap-2">
          {PLATFORMS.map((p) => (
            <Chip key={p} selected={filters.platforms.includes(p)} onClick={() => set({ platforms: toggle(filters.platforms, p) })}>
              <PlatformIcon platform={p} size={16} className="ring-0" />
              {platformLabel(p)}
            </Chip>
          ))}
        </div>
      </Section>
      <Section icon={Gem} title="Tier">
        <div className="flex flex-wrap gap-2">
          {TIERS.map((t) => (
            <Chip key={t.value} selected={filters.tiers.includes(t.value)} onClick={() => set({ tiers: toggle(filters.tiers, t.value) })}>
              {t.label}
            </Chip>
          ))}
        </div>
      </Section>
      <Section icon={TrendingUp} title="Engagement">
        <label className="block">
          <span className="flex items-center justify-between text-sm text-neutral-600">
            Minimum engagement rate
            <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[13px] font-semibold tabular-nums text-neutral-900">{filters.minEngagement > 0 ? `${filters.minEngagement}%+` : 'Any'}</span>
          </span>
          <input type="range" min={0} max={15} step={0.5} value={filters.minEngagement} onChange={(e) => set({ minEngagement: Number(e.target.value) })} className="mt-3 w-full accent-blue-500" />
        </label>
        <div className="mt-1 flex justify-between text-[11px] text-neutral-400">
          <span>Any</span>
          <span>15%</span>
        </div>
      </Section>
      <Section icon={MapPin} title="Location">
        <label className="block">
          <span className="sr-only">City or state</span>
          <input value={filters.location} onChange={(e) => set({ location: e.target.value })} placeholder="City or state, e.g. Austin or CA" className={inputClass} />
        </label>
      </Section>
    </Drawer>
  )
}
