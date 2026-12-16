// Small pieces shared by Discover, Applicants, Submissions and Messages.
import { AnimatePresence, motion } from 'framer-motion'
import { CalendarDays, ChevronDown, MoreHorizontal, Plus, Search, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'
import { formatCompact, formatPercent } from '@/lib/creatory/format'
import { Skeleton } from '@/components/creatory/ui'

// ---------- Menus ----------
// Controlled popover menu. The parent positions it (absolute) and owns `open`.
// Closes on Escape and on any pointer-down outside it (menu triggers are ignored so they can toggle).
export function MenuPanel({ open, onClose, items, className, label = 'Actions' }) {
  const ref = useRef(null)
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  }, [onClose])
  useEffect(() => {
    if (!open) return
    ref.current?.querySelector('[role="menuitem"]')?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') closeRef.current?.()
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const els = [...(ref.current?.querySelectorAll('[role="menuitem"]') ?? [])]
        const i = els.indexOf(document.activeElement)
        els[(i + (e.key === 'ArrowDown' ? 1 : -1) + els.length) % els.length]?.focus()
      }
    }
    const onDown = (e) => {
      if (ref.current?.contains(e.target)) return
      if (e.target.closest?.('[data-menu-trigger], [aria-label^="More actions"]')) return
      closeRef.current?.()
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [open])
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={ref}
          role="menu"
          aria-label={label}
          initial={{ opacity: 0, scale: 0.96, y: 4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 4 }}
          transition={{ duration: 0.12 }}
          className={cn('absolute z-40 min-w-44 rounded-card border border-white/80 bg-white/90 p-1.5 shadow-[0_18px_40px_-16px_rgba(40,30,80,0.25)] backdrop-blur-xl', className)}
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              onClick={() => {
                onClose?.()
                item.onClick?.()
              }}
              className={cn(
                'flex w-full items-center gap-2 rounded-inner px-3 py-2 text-left text-sm font-medium outline-none hover:bg-neutral-950/5 focus-visible:bg-neutral-950/5',
                item.danger ? 'text-red-600' : 'text-neutral-800',
              )}
            >
              {item.icon && <item.icon className="size-4 text-neutral-500" aria-hidden />}
              <span className="flex-1">{item.label}</span>
              {item.badge != null && <span className="rounded-full bg-neutral-950 px-1.5 text-[11px] font-bold leading-[18px] text-white">{item.badge}</span>}
            </button>
          ))}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// Round "⋯" button with its own menu (opens upward by default, like the card menus in the recordings).
export function MoreMenu({ label, items, open, onOpenChange, className, panelClassName = 'bottom-full right-0 mb-2' }) {
  return (
    <div className={cn('relative', className)}>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        data-menu-trigger
        onClick={() => onOpenChange(!open)}
        className="grid size-10 place-items-center rounded-full border border-neutral-300/70 bg-white/70 text-neutral-700 backdrop-blur transition hover:bg-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-neutral-950/10"
      >
        <MoreHorizontal className="size-5" strokeWidth={1.7} aria-hidden />
      </button>
      <MenuPanel open={open} onClose={() => onOpenChange(false)} items={items} className={panelClassName} label={label} />
    </div>
  )
}

// ---------- Creator stats strip ----------
// Views / engagement / posts aren't recorded by any v1 flow, so each one shows only when the
// creator record has a nonzero value. With none, the strip says the creator is new and when they joined.
function joinedLabel(iso) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })
}

export function CreatorStats({ creator, className }) {
  const s = creator.stats ?? {}
  const items = [
    s.views > 0 && { label: 'Views', value: formatCompact(s.views) },
    s.engagement_rate > 0 && { label: 'Eng.', value: formatPercent(s.engagement_rate) },
    s.posts > 0 && { label: 'Posts', value: formatCompact(s.posts) },
  ].filter(Boolean)
  const box = 'mb-0.5 flex-1 rounded-inner border border-white/80 bg-white/90 shadow-sm backdrop-blur'
  if (!items.length) {
    return (
      <div className={cn(box, 'px-3 py-1.5', className)}>
        <p className="flex items-center gap-1.5 text-[13px] font-medium text-neutral-950">
          <Plus className="size-4 shrink-0 text-neutral-900" strokeWidth={1.9} aria-hidden />
          New to Creatory
        </p>
        {creator.joined_at && (
          <p className="mt-0.5 flex items-center gap-1 text-[11px] text-neutral-500">
            <CalendarDays className="size-3" aria-hidden /> Joined {joinedLabel(creator.joined_at)}
          </p>
        )}
      </div>
    )
  }
  return (
    <dl className={cn(box, 'grid px-2 py-1.5 text-center', items.length === 3 ? 'grid-cols-3' : items.length === 2 ? 'grid-cols-2' : 'grid-cols-1', className)}>
      {items.map((it) => (
        <div key={it.label}>
          <dt className="text-[10px] text-neutral-500">{it.label}</dt>
          <dd className="text-sm font-semibold">{it.value}</dd>
        </div>
      ))}
    </dl>
  )
}

// ---------- Inputs ----------
export function SearchField({ value, onChange, placeholder, label, className, onClear }) {
  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-neutral-400" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label ?? placeholder}
        className="h-10 w-full rounded-full border border-white/80 bg-white/70 pl-10 pr-9 text-sm shadow-sm backdrop-blur placeholder:text-neutral-400 transition focus:border-neutral-300 focus:bg-white focus:outline-none focus:ring-4 focus:ring-neutral-950/5 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => (onClear ? onClear() : onChange(''))}
          className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-neutral-400 hover:bg-neutral-950/5 hover:text-neutral-700"
        >
          <X className="size-3.5" aria-hidden />
        </button>
      )}
    </div>
  )
}

// Native select styled like the reference "All campaigns" picker.
export function SelectPill({ value, onChange, options, label, icon: Icon, className }) {
  return (
    <label
      className={cn(
        'relative inline-flex h-10 items-center rounded-full border border-white/80 bg-white/70 text-sm font-medium text-neutral-800 shadow-sm backdrop-blur transition hover:bg-white focus-within:border-neutral-300 focus-within:ring-4 focus-within:ring-neutral-950/5',
        className,
      )}
    >
      <span className="sr-only">{label}</span>
      {Icon && <Icon className="pointer-events-none absolute left-3.5 size-4 text-neutral-500" aria-hidden />}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn('h-full w-full min-w-0 cursor-pointer appearance-none truncate rounded-full bg-transparent pr-9 outline-none', Icon ? 'pl-10' : 'pl-4')}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 size-4 text-neutral-500" aria-hidden />
    </label>
  )
}

// ---------- Skeletons ----------
// Mirrors CreatorCard / ApplicantCard: 3-up strip, avatar + stats pill, 3 text bars, button bar.
export function TalentCardSkeleton({ applicant = false }) {
  return (
    <div className="rounded-card border border-white/80 bg-white/70 p-2 shadow-[0_10px_30px_-12px_rgba(40,30,80,0.12)] backdrop-blur-xl" aria-hidden>
      <div className="grid grid-cols-3 gap-1 overflow-hidden rounded-inner">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="aspect-[3/4] rounded-none" />
        ))}
      </div>
      <div className="relative -mt-8 flex items-end gap-2 px-2">
        <span className="size-12 rounded-full bg-zinc-200 ring-4 ring-white" />
        <div className="mb-0.5 h-11 flex-1 rounded-inner border border-white/80 bg-white/90 shadow-sm" />
      </div>
      <div className="space-y-2 px-2 pb-1 pt-3">
        <Skeleton className="h-4 w-2/3 rounded-md" />
        <Skeleton className="h-3 w-1/2 rounded-md" />
        <Skeleton className="h-3 w-3/4 rounded-md" />
        {applicant && <Skeleton className="h-8 w-full rounded-full" />}
        <div className="flex gap-2 pt-1">
          <Skeleton className="h-10 flex-1 rounded-full" />
          {applicant && <Skeleton className="size-10 rounded-full" />}
          <Skeleton className="size-10 rounded-full" />
        </div>
      </div>
    </div>
  )
}

export const GRID = 'grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 min-[1380px]:grid-cols-4'
