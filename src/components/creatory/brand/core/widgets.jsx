// Shared building blocks for the brand core screens (Home, Analytics, Campaigns, Campaign detail).
import { Link } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUpRight, Play, Plus, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { cn } from '@/lib/utils'
import { formatCompact } from '@/lib/creatory/format'
import { Skeleton, Stat } from '@/components/creatory/ui'

// ---------- Section + widget chrome ----------
// Section heading that sits on the canvas (outside panels).
export function SectionHeader({ title, sub, actions, className, as: Tag = 'h2' }) {
  return (
    <div className={cn('mb-4 flex flex-wrap items-end justify-between gap-3', className)}>
      <div className="min-w-0">
        <Tag className="text-xl font-medium leading-tight tracking-tight text-neutral-950">{title}</Tag>
        {sub && <p className="mt-0.5 text-[13px] text-neutral-500">{sub}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  )
}

// Glass "View all" pill (reference: white frosted pill, top-right of a tile).
export function ViewAllLink({ to, search, params, children = 'View all', className }) {
  return (
    <Link to={to} search={search} params={params} className={cn('inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-white/80 bg-white/80 px-3.5 text-[13px] font-medium text-neutral-900 shadow-sm backdrop-blur transition hover:bg-white', className)}>
      {children}
      <ArrowUpRight className="size-3.5" aria-hidden />
    </Link>
  )
}

// One glass panel with a heading and flat rows inside (no nested cards).
export function WidgetCard({ title, icon: Icon, sub, action, children, className, bodyClassName }) {
  return (
    <section className={cn(PANEL, 'p-5 sm:p-6', className)}>
      {title && (
        <header className="mb-4 flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {Icon && <IconDot icon={Icon} />}
            <div className="min-w-0">
              <h3 className="text-lg font-medium leading-tight tracking-tight text-neutral-950">{title}</h3>
              {sub && <p className="text-xs text-neutral-500">{sub}</p>}
            </div>
          </div>
          {action}
        </header>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  )
}

// Glass panel surface (same look as the shared Card).
export const PANEL = 'rounded-card border border-white/80 bg-white/70 shadow-[0_10px_30px_-12px_rgba(40,30,80,0.12)] backdrop-blur-xl'

// Plain icon (no container), sized for rows.
export function IconDot({ icon: Icon, className, size = 'md' }) {
  return (
    <Icon className={cn('shrink-0 text-neutral-900', size === 'sm' ? 'size-5' : 'size-6', className)} strokeWidth={1.7} aria-hidden />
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
    <div className={cn('space-y-2 py-2', className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 py-1.5">
          <Skeleton className="size-9 rounded-full bg-white/70" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3 w-2/3 rounded-md bg-white/70" />
            <Skeleton className="h-2.5 w-1/3 rounded-md bg-white/70" />
          </div>
        </div>
      ))}
    </div>
  )
}

// Compact empty state for widgets (smaller than the page-level EmptyState).
export function MiniEmpty({ icon: Icon, title, description, action, className, style }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-4 py-10 text-center', className)} style={style}>
      {Icon && (
        <Icon className="mb-3 size-7 text-neutral-900" strokeWidth={1.7} aria-hidden />
      )}
      <p className="text-[15px] font-medium text-neutral-900">{title}</p>
      {description && <p className="mt-0.5 max-w-xs text-[13px] text-neutral-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

// ---------- Metric tiles ----------
// Reference stat card (label, plain icon, big number) with a loading state.
export function MetricTile({ icon, label, value, delta, sub, loading, className }) {
  if (loading) {
    return (
      <div className={cn(PANEL, 'flex flex-col justify-between gap-6 p-5 sm:p-6', className)} aria-hidden>
        <Skeleton className="h-4 w-24 rounded-md bg-white/80" />
        <div className="flex items-end justify-between">
          <Skeleton className="size-11 rounded-full bg-white/80" />
          <Skeleton className="h-8 w-20 rounded-md bg-white/80" />
        </div>
      </div>
    )
  }
  const d = typeof delta === 'number' && delta > 0 ? `${delta.toFixed(1)}%` : null
  return <Stat icon={icon} label={sub ? `${label} · ${sub}` : label} value={value} delta={d} className={className} />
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
    <div className="min-w-44 rounded-md bg-neutral-950 px-3 py-2.5 text-white shadow-xl">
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

// Draws only when at least one metric has a nonzero value; otherwise shows an honest empty state
// (views/engagement aren't recorded yet, so an all-zero series must not render as a flat chart).
export function MetricsChart({ data, metrics, loading, height = 280, className, title, sub, actions, emptyTitle = 'No plays yet', emptyIcon = Play }) {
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

  const hasData = useMemo(() => (data ?? []).some((row) => metrics.some((m) => (row[m.key] ?? 0) > 0)), [data, metrics])

  const ticks = useMemo(() => {
    if (!data?.length) return []
    const step = Math.max(1, Math.floor(data.length / 7))
    return data.filter((_, i) => i % step === 0 || i === data.length - 1).map((d) => d.date)
  }, [data])

  return (
    <section className={cn(PANEL, 'p-5 sm:p-6', className)}>
      {(title || actions) && (
        <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title && <h3 className="text-lg font-medium leading-tight tracking-tight text-neutral-950">{title}</h3>}
            {sub && <p className="mt-0.5 text-xs text-neutral-500">{sub}</p>}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      {loading ? (
        <div style={{ height }}>
          <Skeleton className="size-full rounded-inner bg-white/70" />
        </div>
      ) : !hasData ? (
        <MiniEmpty icon={emptyIcon} title={emptyTitle} className="py-0" style={{ height }} />
      ) : (
        <div className="relative" style={{ height }}>
          {shown.length === 0 ? (
            <div className="grid h-full place-items-center text-sm text-neutral-500">Add a metric to see the chart.</div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
                <CartesianGrid vertical={false} stroke="rgba(23,23,23,0.06)" />
                <XAxis dataKey="date" ticks={ticks} tickFormatter={shortDate} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#71717A' }} dy={8} />
                {shown.map((m, i) => (
                  <YAxis key={m.key} yAxisId={m.key} hide={i > 0} allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#71717A' }} tickFormatter={(v) => formatCompact(v)} domain={[0, (max) => Math.max(4, Math.ceil(max * 1.1))]} />
                ))}
                <Tooltip content={<ChartTooltip metrics={shown} />} cursor={{ stroke: '#A1A1AA', strokeWidth: 1 }} />
                {shown.map((m) => (
                  <Line key={m.key} yAxisId={m.key} type="monotone" dataKey={m.key} stroke={m.color} strokeWidth={2} strokeDasharray={m.dash ? '5 4' : undefined} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }} isAnimationActive />
                ))}
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      )}
      {!loading && hasData && (
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        <AnimatePresence initial={false}>
          {shown.map((m) => (
            <motion.span key={m.key} layout initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-neutral-950 pl-3 pr-1.5 text-[13px] font-medium text-white">
              {m.label}
              <button type="button" aria-label={`Hide ${m.label}`} onClick={() => setActive((a) => a.filter((k) => k !== m.key))} className="grid size-5 place-items-center rounded-full bg-white/20 hover:bg-white/35">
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
            className="grid size-8 place-items-center rounded-full border border-white/80 bg-white/70 text-neutral-600 shadow-sm transition hover:bg-white hover:text-neutral-900 disabled:opacity-40"
          >
            <Plus className="size-3.5" aria-hidden />
          </button>
          <AnimatePresence>
            {adding && hidden.length > 0 && (
              <motion.ul initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }} className="absolute bottom-full left-1/2 z-10 mb-2 w-44 -translate-x-1/2 rounded-inner border border-white/80 bg-white/95 p-1.5 shadow-lg backdrop-blur-xl">
                {hidden.map((m) => (
                  <li key={m.key}>
                    <button
                      type="button"
                      onClick={() => {
                        setActive((a) => [...a, m.key])
                        setAdding(false)
                      }}
                      className="flex w-full items-center gap-2 rounded-thumb px-2.5 py-2 text-left text-sm hover:bg-neutral-900/5"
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
      )}
    </section>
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
  const tone = (c) => (c === 0 ? 'bg-neutral-900/[0.06]' : c === 1 ? 'bg-blue-200' : c === 2 ? 'bg-blue-400' : 'bg-blue-600')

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
              <span key={cell.key} title={cell.future ? undefined : `${DAY_NAMES[cell.d]} ${shortDate(cell.key)}: ${cell.count} video${cell.count === 1 ? '' : 's'}`} className={cn('size-3 rounded-sm', cell.future ? 'bg-transparent' : tone(cell.count))} />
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
          <div className="h-2 overflow-hidden rounded-full bg-neutral-900/[0.06]">
            <motion.div className="h-full rounded-full bg-neutral-950" initial={{ width: 0 }} animate={{ width: `${(r.share / max) * 100}%` }} transition={{ duration: 0.6, ease: 'easeOut', delay: i * 0.05 }} />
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
  return { label: 'Hidden from marketplace', tone: 'neutral' }
}
