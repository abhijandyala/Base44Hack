// Small pieces shared by Discover, Applicants, Submissions and Messages.
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown, Gem, MoreHorizontal, Search, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'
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
          className={cn('absolute z-40 min-w-44 rounded-xl border border-zinc-200 bg-white p-1 shadow-lg shadow-black/10', className)}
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
                'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium outline-none hover:bg-zinc-100 focus-visible:bg-zinc-100',
                item.danger ? 'text-red-600' : 'text-neutral-800',
              )}
            >
              {item.icon && <item.icon className="size-4 text-neutral-500" aria-hidden />}
              <span className="flex-1">{item.label}</span>
              {item.badge != null && <span className="rounded-full bg-blue-500 px-1.5 text-[11px] font-bold leading-[18px] text-white">{item.badge}</span>}
            </button>
          ))}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// Square "⋯" button with its own menu (opens upward by default, like the card menus in the recordings).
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
        className="grid size-10 place-items-center rounded-[10px] border border-zinc-200 bg-white text-neutral-700 transition hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/20"
      >
        <MoreHorizontal className="size-4" aria-hidden />
      </button>
      <MenuPanel open={open} onClose={() => onOpenChange(false)} items={items} className={panelClassName} label={label} />
    </div>
  )
}

// ---------- Badges ----------
const TIER = {
  top: { label: 'Top creator', className: 'text-amber-500' },
  pro: { label: 'Pro creator', className: 'text-blue-500' },
  rising: { label: 'Rising creator', className: 'text-violet-500' },
  new: { label: 'New creator', className: 'text-emerald-500' },
}
export function TierBadge({ tier, className }) {
  const t = TIER[tier]
  if (!t) return null
  return (
    <span title={t.label} className={cn('inline-flex shrink-0', className)}>
      <Gem className={cn('size-4', t.className)} aria-label={t.label} />
    </span>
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
        className="h-10 w-full rounded-xl border border-transparent bg-zinc-100 pl-10 pr-9 text-sm placeholder:text-neutral-400 transition focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => (onClear ? onClear() : onChange(''))}
          className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-neutral-400 hover:bg-zinc-200 hover:text-neutral-700"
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
        'relative inline-flex h-10 items-center rounded-xl border border-zinc-200 bg-white text-sm font-medium text-neutral-800 transition hover:border-zinc-300 focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/10',
        className,
      )}
    >
      <span className="sr-only">{label}</span>
      {Icon && <Icon className="pointer-events-none absolute left-3 size-4 text-neutral-500" aria-hidden />}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn('h-full w-full min-w-0 cursor-pointer appearance-none truncate rounded-xl bg-transparent pr-9 outline-none', Icon ? 'pl-9' : 'pl-3.5')}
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
    <div className="rounded-[20px] border border-zinc-200 bg-white p-2" aria-hidden>
      <div className="grid grid-cols-3 gap-1 overflow-hidden rounded-2xl">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="aspect-[3/4] rounded-none" />
        ))}
      </div>
      <div className="relative -mt-8 flex items-end gap-2 px-2">
        <span className="size-12 rounded-full bg-zinc-200 ring-4 ring-white" />
        <div className="mb-0.5 h-11 flex-1 rounded-xl border border-zinc-100 bg-white shadow-sm" />
      </div>
      <div className="space-y-2 px-2 pb-1 pt-3">
        <Skeleton className="h-4 w-2/3 rounded-md" />
        <Skeleton className="h-3 w-1/2 rounded-md" />
        <Skeleton className="h-3 w-3/4 rounded-md" />
        {applicant && <Skeleton className="h-8 w-full rounded-lg" />}
        <div className="flex gap-2 pt-1">
          <Skeleton className="h-10 flex-1 rounded-[10px]" />
          {applicant && <Skeleton className="size-10 rounded-[10px]" />}
          <Skeleton className="size-10 rounded-[10px]" />
        </div>
      </div>
    </div>
  )
}

export const GRID = 'grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 min-[1380px]:grid-cols-4'
