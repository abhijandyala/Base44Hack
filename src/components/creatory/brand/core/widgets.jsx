// Shared building blocks for the brand core screens (Home, Analytics, Campaigns, Campaign detail).
import { Link } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUpRight, Plus, Sparkles, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { cn } from '@/lib/utils'
import { formatCompact } from '@/lib/creatory/format'
import { Skeleton } from '@/components/creatory/ui'

// ---------- Section + widget chrome ----------
export function SectionHeader({ title, sub, actions, className, as: Tag = 'h2' }) {
  return (
    <div className={cn('mb-4 flex flex-wrap items-end justify-between gap-3', className)}>
      <div className="min-w-0">
        <Tag className="text-[22px] font-semibold leading-tight tracking-tight text-neutral-950">{title}</Tag>
        {sub && <p className="mt-0.5 text-[13px] text-neutral-500">{sub}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  )
}

export function ViewAllLink({ to, search, children = 'View all' }) {
  return (
    <Link to={to} search={search} className="inline-flex h-8 items-center gap-1 rounded-[10px] border border-zinc-200 bg-white px-3 text-[13px] font-semibold text-neutral-900 transition hover:bg-zinc-50">
      {children}
      <ArrowUpRight className="size-3.5" aria-hidden />
    </Link>
  )
}

export function WidgetCard({ title, icon: Icon, sub, action, children, className, bodyClassName }) {
  return (
    <section className={cn('rounded-2xl border border-zinc-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]', className)}>
      {title && (
        <header className="flex items-center justify-between gap-3 border-b border-zinc-100 px-5 py-4">
          <div className="min-w-0">
            <h3 className="flex items-center gap-1.5 text-[15px] font-semibold text-neutral-950">
              {title}
              {Icon && <Icon className="size-4 text-neutral-400" aria-hidden />}
            </h3>
            {sub && <p className="text-xs text-neutral-500">{sub}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={cn('p-2', bodyClassName)}>{children}</div>
    </section>
  )
}

// Fades a widget in once its data lands (the "skeleton, then widget by widget" load from the recording).
export function FadeIn({ children, className, delay = 0 }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: 'easeOut', delay }}>
      {children}
    </motion.div>
  )
}

export function RowsSkeleton({ rows = 3, className }) {
  return (
    <div className={cn('space-y-2 p-2', className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 py-1.5">
          <Skeleton className="size-8 rounded-full" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3 w-2/3 rounded-md" />
            <Skeleton className="h-2.5 w-1/3 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  )
}

// Compact empty state for widgets (smaller than the page-level EmptyState).
export function MiniEmpty({ icon: Icon, title, description, action, className }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-4 py-10 text-center', className)}>
      {Icon && (
        <span className="mb-3 grid size-11 place-items-center rounded-full border border-zinc-200 bg-white text-neutral-500 shadow-sm">
          <Icon className="size-5" aria-hidden />
        </span>
      )}
      <p className="text-[15px] font-semibold text-neutral-900">{title}</p>
      {description && <p className="mt-0.5 max-w-xs text-[13px] text-neutral-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

// ---------- Metric tiles ----------
const TILE_TONES = {
  blue: 'bg-blue-50 text-blue-500',
  orange: 'bg-orange-50 text-orange-500',
  green: 'bg-green-50 text-green-600',
  violet: 'bg-violet-50 text-violet-500',
  red: 'bg-red-50 text-red-500',
  amber: 'bg-amber-50 text-amber-500',
  neutral: 'bg-zinc-100 text-neutral-600',
}

export function MetricTile({ icon: Icon, label, value, delta, sub, tone = 'blue', loading, className, compact }) {
  return (
    <div className={cn('flex items-start gap-3 rounded-2xl border border-zinc-200 bg-white', compact ? 'p-3' : 'p-4', className)}>
      {Icon && (
        <span className={cn('grid shrink-0 place-items-center rounded-xl', compact ? 'size-9' : 'size-11', TILE_TONES[tone])}>
          <Icon className={compact ? 'size-4' : 'size-5'} aria-hidden />
        </span>
      )}
      <div className="min-w-0">
        <p className="truncate text-[13px] text-neutral-500">{label}</p>
        {loading ? (
          <Skeleton className="mt-1.5 h-6 w-16 rounded-md" />
        ) : (
          <p className={cn('font-bold leading-tight tracking-tight text-neutral-950 tabular-nums', compact ? 'text-lg' : 'text-[22px]')}>{value}</p>
        )}
        {!loading && delta != null && (
          <p className={cn('mt-0.5 text-xs font-semibold', delta < 0 ? 'text-red-600' : 'text-green-600')}>
            {delta < 0 ? '↓' : '↑'} {Math.abs(delta).toFixed(1)}%
          </p>
        )}
        {!loading && sub && <p className="mt-0.5 text-xs text-neutral-500">{sub}</p>}
      </div>
    </div>
  )
}

// Percent change between the first and second half of a daily series.
export function halfDelta(series, key) {
  if (!series?.length) return 0
  const mid = Math.floor(series.length / 2)
  const a = series.slice(0, mid).reduce((s, d) => s + (d[key] || 0), 0)
  const b = series.slice(mid).reduce((s, d) => s + (d[key] || 0), 0)
  if (!a) return b ? 100 : 0
  return ((b - a) / a) * 100
}

// ---------- Line chart with dark tooltip + removable metric chips ----------
const CHIP_TINT = {
  '#3B82F6': 'bg-blue-50 text-blue-600',
  '#F97316': 'bg-orange-50 text-orange-600',
  '#22C55E': 'bg-green-50 text-green-700',
  '#8B5CF6': 'bg-violet-50 text-violet-600',
  '#EF4444': 'bg-red-50 text-red-600',
}

const longDate = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const shortDate = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

export function rangeLabel(series) {
  if (!series?.length) return 'Last 30 days'
  return `${shortDate(series[0].date)} – ${shortDate(series.at(-1).date)}`
}

function ChartTooltip({ active, payload, label, metrics }) {
  if (!active || !payload?.length) return null
  const row = payload[0]?.payload ?? {}
  return (
    <div className="min-w-44 rounded-lg bg-neutral-950 px-3 py-2.5 text-white shadow-xl">
      <p className="mb-1.5 text-[11px] text-neutral-400">{longDate(label)}</p>
      <ul className="space-y-1">
        {metrics.map((m) => (
          <li key={m.key} className="flex items-center justify-between gap-6 text-[13px]">
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: m.color }} aria-hidden />
              {m.label}
            </span>
            <span className="font-semibold tabular-nums">{formatCompact(row[m.key] ?? 0)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 border-t border-white/10 pt-1.5 text-[11px] text-neutral-400">Daily totals for your campaigns</p>
    </div>
  )
}

export function MetricsChart({ data, metrics, loading, height = 280, className }) {
  const [active, setActive] = useState(() => metrics.map((m) => m.key))
  const [adding, setAdding] = useState(false)
  const addRef = useRef(null)
  const shown = metrics.filter((m) => active.includes(m.key))
  const hidden = metrics.filter((m) => !active.includes(m.key))

  useEffect(() => {
    if (!adding) return
    const close = (e) => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !addRef.current?.contains(e.target)) setAdding(false)
    }
    window.addEventListener('mousedown', close)
    window.addEventListener('keydown', close)
    return () => {
      window.removeEventListener('mousedown', close)
      window.removeEventListener('keydown', close)
    }
  }, [adding])

  const ticks = useMemo(() => {
    if (!data?.length) return []
    const step = Math.max(1, Math.floor(data.length / 7))
    return data.filter((_, i) => i % step === 0 || i === data.length - 1).map((d) => d.date)
  }, [data])

  return (
    <div className={cn('rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5', className)}>
      {loading ? (
        <div style={{ height }}>
          <Skeleton className="size-full rounded-xl" />
        </div>
      ) : (
        <div className="relative" style={{ height }}>
          <span className="pointer-events-none absolute left-14 top-3 flex select-none items-center gap-1.5 text-2xl font-bold tracking-tight text-neutral-200" aria-hidden>
            <Sparkles className="size-6" /> Creatory
          </span>
          {shown.length === 0 ? (
            <div className="grid h-full place-items-center text-sm text-neutral-500">Add a metric to see the chart.</div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
                <CartesianGrid vertical={false} stroke="#F1F1F3" />
                <XAxis dataKey="date" ticks={ticks} tickFormatter={shortDate} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#71717A' }} dy={8} />
                {shown.map((m, i) => (
                  <YAxis key={m.key} yAxisId={m.key} hide={i > 0} allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#71717A' }} tickFormatter={(v) => formatCompact(v)} domain={[0, (max) => Math.max(4, Math.ceil(max * 1.1))]} />
                ))}
                <Tooltip content={<ChartTooltip metrics={shown} />} cursor={{ stroke: '#A1A1AA', strokeWidth: 1 }} />
                {shown.map((m) => (
                  <Line key={m.key} yAxisId={m.key} type="monotone" dataKey={m.key} stroke={m.color} strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }} isAnimationActive />
                ))}
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        <AnimatePresence initial={false}>
          {shown.map((m) => (
            <motion.span key={m.key} layout initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className={cn('inline-flex h-7 items-center gap-1 rounded-lg pl-2.5 pr-1 text-[13px] font-semibold', CHIP_TINT[m.color] ?? 'bg-zinc-100 text-neutral-700')}>
              {m.label}
              <button type="button" aria-label={`Hide ${m.label}`} onClick={() => setActive((a) => a.filter((k) => k !== m.key))} className="grid size-5 place-items-center rounded-md hover:bg-black/5">
                <X className="size-3.5" aria-hidden />
              </button>
            </motion.span>
          ))}
        </AnimatePresence>
        <div className="relative" ref={addRef}>
          <button
            type="button"
            aria-label="Add a metric"
            aria-expanded={adding}
            disabled={!hidden.length}
            onClick={() => setAdding((o) => !o)}
            className="grid size-7 place-items-center rounded-full border border-dashed border-zinc-300 text-neutral-500 transition hover:border-zinc-400 hover:text-neutral-800 disabled:opacity-40"
          >
            <Plus className="size-3.5" aria-hidden />
          </button>
          <AnimatePresence>
            {adding && hidden.length > 0 && (
              <motion.ul initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }} className="absolute bottom-full left-1/2 z-10 mb-2 w-44 -translate-x-1/2 rounded-xl border border-zinc-200 bg-white p-1 shadow-lg">
                {hidden.map((m) => (
                  <li key={m.key}>
                    <button
                      type="button"
                      onClick={() => {
                        setActive((a) => [...a, m.key])
                        setAdding(false)
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-zinc-100"
                    >
                      <span className="size-2 rounded-full" style={{ background: m.color }} aria-hidden />
                      {m.label}
                    </button>
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}

// ---------- Post activity heatmap (GitHub-style, weeks x weekdays) ----------
const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export function ActivityHeatmap({ dates = [], weeks = 18, today = new Date() }) {
  const grid = useMemo(() => {
    const counts = new Map()
    for (const iso of dates) {
      const key = String(iso).slice(0, 10)
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()))
    const dow = (end.getUTCDay() + 6) % 7 // Monday = 0
    const start = new Date(end.getTime() - ((weeks - 1) * 7 + dow) * 86400000)
    return Array.from({ length: weeks }, (_, w) =>
      Array.from({ length: 7 }, (_, d) => {
        const day = new Date(start.getTime() + (w * 7 + d) * 86400000)
        const key = day.toISOString().slice(0, 10)
        return { key, future: day > end, count: counts.get(key) ?? 0, d }
      }),
    )
  }, [dates, weeks, today])
  const tone = (c) => (c === 0 ? 'bg-zinc-100' : c === 1 ? 'bg-blue-200' : c === 2 ? 'bg-blue-400' : 'bg-blue-600')

  return (
    <div className="flex gap-2 overflow-x-auto">
      <div className="grid shrink-0 grid-rows-7 gap-[3px] text-[11px] leading-[12px] text-neutral-500" aria-hidden>
        {DAYS.map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
      <div className="flex gap-[3px]" role="img" aria-label={`${dates.length} videos submitted in the last ${weeks} weeks`}>
        {grid.map((col, w) => (
          <div key={w} className="grid grid-rows-7 gap-[3px]">
            {col.map((cell) => (
              <span key={cell.key} title={cell.future ? undefined : `${DAY_NAMES[cell.d]} ${shortDate(cell.key)}: ${cell.count} video${cell.count === 1 ? '' : 's'}`} className={cn('size-3 rounded-[3px]', cell.future ? 'bg-transparent' : tone(cell.count))} />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

// ---------- Country bars ----------
const regionNames = typeof Intl !== 'undefined' && Intl.DisplayNames ? new Intl.DisplayNames(['en'], { type: 'region' }) : null
export const countryName = (code) => {
  try {
    return regionNames?.of(code) ?? code
  } catch {
    return code
  }
}
const flag = (code) => (/^[A-Z]{2}$/.test(code) ? String.fromCodePoint(...[...code].map((c) => 127397 + c.charCodeAt(0))) : '🌐')

export function CountryBars({ rows }) {
  const max = Math.max(1, ...rows.map((r) => r.share))
  return (
    <ul className="space-y-3">
      {rows.map((r, i) => (
        <li key={r.code}>
          <div className="mb-1 flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 font-medium text-neutral-800">
              <span aria-hidden>{flag(r.code)}</span>
              {countryName(r.code)}
            </span>
            <span className="font-semibold tabular-nums text-neutral-900">{r.share.toFixed(0)}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-zinc-100">
            <motion.div className="h-full rounded-full bg-blue-500" initial={{ width: 0 }} animate={{ width: `${(r.share / max) * 100}%` }} transition={{ duration: 0.6, ease: 'easeOut', delay: i * 0.05 }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

// ---------- Campaign status helpers ----------
export function campaignStatus(c) {
  if (c.status === 'draft') return { label: 'Draft', tone: 'neutral' }
  if (c.status === 'archived') return { label: 'Archived', tone: 'neutral' }
  if (c.is_on_marketplace) return { label: 'On Marketplace', tone: 'outlineGreen' }
  return { label: 'Hidden from marketplace', tone: 'orange' }
}
