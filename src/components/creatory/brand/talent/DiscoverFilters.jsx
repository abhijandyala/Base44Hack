// Creator filters drawer for Discover: category, platform, location.
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { CATEGORIES, PLATFORMS } from '@/lib/creatory/fixtures'
import { platformLabel } from '@/lib/creatory/format'
import { Button, Chip, Drawer, PlatformIcon, inputClass } from '@/components/creatory/ui'

export const EMPTY_FILTERS = { categories: [], platforms: [], location: '' }

export function countApplied(f) {
  return f.categories.length + f.platforms.length + (f.location.trim() ? 1 : 0)
}

export function applyFilters(creators, f) {
  const loc = f.location.trim().toLowerCase()
  return creators.filter(
    (c) =>
      (!f.categories.length || c.categories.some((x) => f.categories.includes(x))) &&
      (!f.platforms.length || c.platforms.some((p) => f.platforms.includes(p.platform))) &&
      (!loc || c.location.toLowerCase().includes(loc)),
  )
}

const toggle = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

function Section({ title, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className="border-b border-neutral-900/5 py-5 last:border-0">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-2 text-left text-lg font-medium tracking-tight text-neutral-950">
        <span className="flex-1">{title}</span>
        <ChevronDown className={`size-5 shrink-0 text-neutral-900 transition-transform ${open ? 'rotate-180' : ''}`} strokeWidth={1.7} aria-hidden />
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
        {applied ? `${applied} applied` : 'No filters yet. Narrow by topic, platform or place.'}
      </p>
      <Section title="Category">
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <Chip key={c} selected={filters.categories.includes(c)} onClick={() => set({ categories: toggle(filters.categories, c) })}>
              {c}
            </Chip>
          ))}
        </div>
      </Section>
      <Section title="Platform">
        <div className="flex flex-wrap gap-2">
          {PLATFORMS.map((p) => (
            <Chip key={p} selected={filters.platforms.includes(p)} onClick={() => set({ platforms: toggle(filters.platforms, p) })}>
              <PlatformIcon platform={p} size={20} interactive={false} className="-ml-2 border-0" />
              {platformLabel(p)}
            </Chip>
          ))}
        </div>
      </Section>
      <Section title="Location">
        <label className="block">
          <span className="sr-only">City or state</span>
          <input value={filters.location} onChange={(e) => set({ location: e.target.value })} placeholder="City or state, e.g. Austin or CA" className={`${inputClass} rounded-full`} />
        </label>
      </Section>
    </Drawer>
  )
}
