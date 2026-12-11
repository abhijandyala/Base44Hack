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
          'h-9 w-full cursor-pointer appearance-none rounded-full border pl-3.5 pr-9 text-[13px] font-medium transition focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/15',
          active ? 'border-neutral-950 bg-neutral-950 text-white' : 'border-zinc-200 bg-white text-neutral-800 hover:border-zinc-300',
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

// Skeleton shaped like CampaignCard.
export function CampaignCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white">
      <Skeleton className="h-36 rounded-none" />
      <div className="space-y-3 p-4">
        <Skeleton className="h-5 w-4/5" />
        <Skeleton className="h-4 w-3/5" />
        <div className="flex gap-1.5 pt-1">
          <Skeleton className="h-5 w-16 rounded-full" />
          <Skeleton className="h-5 w-14 rounded-full" />
          <Skeleton className="ml-auto h-5 w-16 rounded-full" />
        </div>
      </div>
    </div>
  )
}

// Small section heading used on detail pages.
export function SectionTitle({ children, aside, className }) {
  return (
    <div className={cn('mb-3 flex items-baseline gap-2', className)}>
      <h2 className="text-[15px] font-semibold text-neutral-950">{children}</h2>
      {aside && <span className="text-sm text-neutral-400">{aside}</span>}
    </div>
  )
}
