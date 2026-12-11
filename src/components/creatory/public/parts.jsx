// Small pieces shared by the public marketplace screens (marketplace, campaign, creator, sign-in).
import { ChevronDown } from 'lucide-react'
import { useId } from 'react'
import { cn } from '@/lib/utils'
import { Skeleton } from '../ui'

// "US" -> 🇺🇸 (regional indicator letters). Falls back to the code itself.
export function flagFor(code = '') {
  const c = String(code).toUpperCase()
  if (!/^[A-Z]{2}$/.test(c)) return ''
  return String.fromCodePoint(...[...c].map((ch) => 0x1f1a5 + ch.charCodeAt(0)))
}

// Only same-origin app paths are allowed as post-sign-in destinations.
export function safeRedirect(value) {
  if (typeof value !== 'string') return null
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return null
  return value
}

// Compact pill-shaped native select (keeps keyboard + screen reader behaviour for free).
export function SelectPill({ label, value, onChange, options, className }) {
  const id = useId()
  const active = !!value
  return (
    <div className={cn('relative', className)}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value || undefined)}
        className={cn(
          'h-9 w-full cursor-pointer appearance-none rounded-full border pl-4 pr-9 text-[13px] font-medium transition focus:outline-none focus-visible:ring-4 focus-visible:ring-neutral-950/10',
          active ? 'border-neutral-950 bg-neutral-950 text-white' : 'border-neutral-300/70 bg-white/60 text-neutral-800 backdrop-blur hover:border-neutral-400 hover:bg-white',
        )}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} className="bg-white text-neutral-900">
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className={cn('pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2', active ? 'text-white' : 'text-neutral-500')} aria-hidden />
    </div>
  )
}

// Skeleton shaped like CampaignCard (glass card, photo, title, footer row).
export function CampaignCardSkeleton() {
  return (
    <div className="rounded-[28px] border border-white/80 bg-white/60 p-2 backdrop-blur-xl">
      <Skeleton className="h-44 rounded-[22px] bg-white/70" />
      <div className="space-y-2.5 px-3 pb-3 pt-3.5">
        <Skeleton className="h-5 w-4/5 bg-white/70" />
        <Skeleton className="h-4 w-2/5 bg-white/70" />
        <div className="flex items-center justify-between pt-2">
          <Skeleton className="h-7 w-14 rounded-full bg-white/70" />
          <Skeleton className="h-7 w-20 rounded-full bg-white/70" />
        </div>
      </div>
    </div>
  )
}

// Heading used inside glass panels on detail pages (one size for every in-panel heading).
export function SectionTitle({ children, aside, className, id }) {
  return (
    <div className={cn('mb-3 flex items-baseline gap-2', className)}>
      <h2 id={id} className="text-lg font-medium tracking-tight text-neutral-950">
        {children}
      </h2>
      {aside != null && <span className="text-sm text-neutral-400">{aside}</span>}
    </div>
  )
}

// Hairline-divided section stack for the inside of one glass panel.
export const panelSections = 'divide-y divide-neutral-900/5 [&>*]:py-5 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0'

// Outline pill used over photos (white text on a dark gradient).
export const photoPill = 'inline-flex items-center gap-1.5 rounded-full border border-white/50 px-3 py-1 text-xs font-medium text-white backdrop-blur'
