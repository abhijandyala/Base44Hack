// Creatory UI kit. Visual language from the reference recordings: grey canvas, white rounded
// cards with hairline borders, blue primary (#3B82F6), black call-to-action, pill chips,
// lucide outline icons. Every screen builds on these; add area-specific pieces in your own folder.
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Loader2, Play, X } from 'lucide-react'
import { useEffect, useId } from 'react'
import { cn } from '@/lib/utils'
import { formatCompact, gradientFor, initials } from '@/lib/creatory/format'
import BrandMark from './logos'

// ---------- Buttons ----------
const BUTTON = {
  primary: 'bg-blue-600 text-white shadow-[0_6px_16px_-6px_rgba(37,99,235,0.55)] hover:bg-blue-700 disabled:bg-blue-300 disabled:shadow-none',
  black: 'bg-blue-600 text-white shadow-[0_6px_16px_-6px_rgba(37,99,235,0.55)] hover:bg-blue-700 disabled:bg-blue-300 disabled:shadow-none',
  dark: 'bg-neutral-950 text-white hover:bg-neutral-800 disabled:bg-neutral-300 disabled:text-neutral-500',
  outline: 'bg-white/70 text-neutral-900 border border-neutral-300/70 backdrop-blur hover:bg-white disabled:text-neutral-400',
  ghost: 'text-neutral-700 hover:bg-zinc-100 disabled:text-neutral-400',
  soft: 'bg-white/60 text-neutral-900 border border-white/80 hover:bg-white disabled:text-neutral-400',
  danger: 'bg-white text-red-600 border border-red-200 hover:bg-red-50 disabled:text-red-300',
}
const BUTTON_SIZE = { sm: 'h-8 px-3.5 text-[13px] rounded-full gap-1.5', md: 'h-10 px-5 text-sm rounded-full gap-2', lg: 'h-12 px-7 text-[15px] rounded-full gap-2' }

export function Button({ variant = 'primary', size = 'md', loading = false, leftIcon: Left, rightIcon: Right, className, children, disabled, type = 'button', ...props }) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center font-semibold transition-colors active:scale-[0.98] disabled:cursor-not-allowed disabled:active:scale-100',
        BUTTON[variant],
        BUTTON_SIZE[size],
        className,
      )}
      {...props}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : Left && <Left className="size-4" aria-hidden />}
      {children}
      {Right && !loading && <Right className="size-4" aria-hidden />}
    </button>
  )
}

export function IconButton({ icon: Icon, label, className, badge, dark = false, ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn('relative grid size-10 shrink-0 place-items-center rounded-full transition', dark ? 'bg-neutral-950 text-white hover:bg-neutral-800' : 'border border-white/80 bg-white/70 text-neutral-700 shadow-sm backdrop-blur hover:bg-white', className)}
      {...props}
    >
      <Icon className="size-5" aria-hidden />
      {badge ? (
        <span className="absolute -right-0.5 -top-0.5 grid min-w-[18px] place-items-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-[18px] text-white">{badge}</span>
      ) : null}
    </button>
  )
}

export function Spinner({ className }) {
  return <Loader2 className={cn('size-4 animate-spin text-neutral-400', className)} aria-hidden />
}

// ---------- Surfaces ----------
export function Card({ as: Tag = 'div', className, children, ...props }) {
  return (
    <Tag className={cn('rounded-card border border-white/80 bg-white/70 shadow-[0_10px_30px_-12px_rgba(40,30,80,0.12)] backdrop-blur-xl', className)} {...props}>
      {children}
    </Tag>
  )
}

const PILL = {
  neutral: 'border border-neutral-300/70 bg-white/60 text-neutral-700',
  blue: 'bg-blue-50 text-blue-700',
  green: 'bg-green-50 text-green-700',
  orange: 'bg-orange-50 text-orange-700',
  red: 'bg-red-50 text-red-700',
  purple: 'bg-violet-50 text-violet-700',
  new: 'bg-indigo-100 text-indigo-600',
  dark: 'bg-neutral-900 text-white',
  outlineGreen: 'border border-green-200 bg-white text-green-700',
}
export function Pill({ tone = 'neutral', icon: Icon, className, children }) {
  return (
    <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold', PILL[tone], className)}>
      {Icon && <Icon className="size-4" aria-hidden />}
      {children}
    </span>
  )
}

// Toggle chip (platforms, categories, filters). Selected = solid blue.
export function Chip({ selected, icon: Icon, className, children, ...props }) {
  return (
    <button
      type="button"
      aria-pressed={!!selected}
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-[13px] font-medium transition',
        selected ? 'border-neutral-950 bg-neutral-950 text-white' : 'border-neutral-300/70 bg-white/60 text-neutral-800 backdrop-blur hover:border-neutral-400 hover:bg-white',
        className,
      )}
      {...props}
    >
      {Icon && <Icon className="size-4" aria-hidden />}
      {children}
    </button>
  )
}

// Grey track with a white sliding pill.
export function SegmentedControl({ options, value, onChange, className, size = 'md' }) {
  const id = useId()
  return (
    <div role="tablist" className={cn('inline-flex rounded-full border border-white/80 bg-white/50 p-1 backdrop-blur', className)}>
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn('relative flex items-center gap-1.5 rounded-full font-medium transition-colors', size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3.5 text-sm', active ? 'text-white' : 'text-neutral-500 hover:text-neutral-800')}
          >
            {active && <motion.span layoutId={`seg-${id}`} className="absolute inset-0 rounded-full bg-neutral-950 shadow-sm" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            <span className="relative flex items-center gap-1.5">
              {o.icon && <o.icon className="size-4" aria-hidden />}
              {o.label}
              {o.count != null && <span className={cn('rounded-full px-1.5 text-[11px] font-bold', active ? 'bg-white/20 text-white' : 'bg-neutral-900/5 text-neutral-600')}>{o.count}</span>}
            </span>
          </button>
        )
      })}
    </div>
  )
}

// Underline tabs with a sliding 2px black indicator.
export function UnderlineTabs({ tabs, value, onChange, className }) {
  const id = useId()
  return (
    <div role="tablist" className={cn('flex gap-6 overflow-x-auto border-b border-zinc-200', className)}>
      {tabs.map((t) => {
        const active = t.value === value
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.value)}
            className={cn('relative flex shrink-0 items-center gap-2 pb-3 pt-1 text-sm font-medium transition-colors', active ? 'text-neutral-950' : 'text-neutral-500 hover:text-neutral-800')}
          >
            {t.icon && <t.icon className="size-4" aria-hidden />}
            {t.label}
            {t.count != null && <span className="rounded-full bg-zinc-100 px-1.5 text-[11px] font-semibold text-neutral-600">{t.count}</span>}
            {active && <motion.span layoutId={`tab-${id}`} className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-neutral-950" />}
          </button>
        )
      })}
    </div>
  )
}

// ---------- Form controls ----------
export const inputClass =
  'block w-full rounded-full border border-neutral-300/70 [&:is(textarea)]:rounded-inner bg-white/80 px-4 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 transition focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-500/10 aria-[invalid=true]:border-red-300 aria-[invalid=true]:bg-red-50 disabled:bg-zinc-50'

export function Field({ label, hint, error, required, className, children }) {
  const id = useId()
  const describedBy = [hint && `${id}-hint`, error && `${id}-err`].filter(Boolean).join(' ') || undefined
  return (
    <div className={cn('space-y-1.5', className)}>
      {label && (
        <label htmlFor={id} className="block text-sm font-semibold text-neutral-900">
          {label}
          {required && <span className="text-red-500"> *</span>}
        </label>
      )}
      {hint && (
        <p id={`${id}-hint`} className="text-[13px] text-neutral-500">
          {hint}
        </p>
      )}
      {children({ id, 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined, required })}
      {error && (
        <p id={`${id}-err`} className="text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  )
}

export function Switch({ checked, onChange, label, className }) {
  return (
    <label className={cn('inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-neutral-800', className)}>
      {label}
      <button
        type="button"
        role="switch"
        aria-checked={!!checked}
        onClick={() => onChange(!checked)}
        className={cn('relative h-6 w-10 rounded-full transition-colors', checked ? 'bg-blue-500' : 'bg-zinc-300')}
      >
        <motion.span layout className={cn('absolute top-0.5 size-5 rounded-full bg-white shadow', checked ? 'right-0.5' : 'left-0.5')} transition={{ type: 'spring', stiffness: 600, damping: 35 }} />
      </button>
    </label>
  )
}

export function Counter({ value = 0, onChange, min = 0, max = 99, label }) {
  return (
    <div className="inline-flex items-center gap-2" role="group" aria-label={label}>
      <button type="button" aria-label="Decrease" onClick={() => onChange(Math.max(min, value - 1))} className="grid size-8 place-items-center rounded-full border border-zinc-200 bg-white text-lg leading-none hover:bg-zinc-50">
        −
      </button>
      <span className="w-8 text-center text-sm font-semibold tabular-nums">{value}</span>
      <button type="button" aria-label="Increase" onClick={() => onChange(Math.min(max, value + 1))} className="grid size-8 place-items-center rounded-full border border-zinc-200 bg-white text-lg leading-none hover:bg-zinc-50">
        +
      </button>
    </div>
  )
}

// Big selectable card. Selected = blue gradient with white text (onboarding + wizard).
export function OptionCard({ icon: Icon, title, description, selected, onClick, className, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={!!selected}
      className={cn(
        'group flex w-full items-start gap-3 rounded-inner border p-4 text-left transition-all',
        selected ? 'border-transparent bg-gradient-to-br from-blue-500 to-blue-600 text-white shadow-md shadow-blue-500/20' : 'border-white/80 bg-white/70 backdrop-blur hover:border-neutral-300 hover:bg-white hover:shadow-sm',
        className,
      )}
    >
      {Icon && (
        <span className={cn('grid size-10 shrink-0 place-items-center rounded-thumb', selected ? 'bg-white/20 text-white' : 'bg-zinc-100 text-neutral-700')}>
          <Icon className="size-5" aria-hidden />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">{title}</span>
        {description && <span className={cn('mt-0.5 block text-[13px]', selected ? 'text-white/85' : 'text-neutral-500')}>{description}</span>}
        {children}
      </span>
    </button>
  )
}

// ---------- People & media ----------
const PLATFORM_STYLE = {
  tiktok: { color: '#000000', label: 'TikTok' },
  instagram: { color: '#E1306C', label: 'Instagram' },
  youtube: { color: '#FF0000', label: 'YouTube' },
  facebook: { color: '#1877F2', label: 'Facebook' },
  x: { color: '#000000', label: 'X' },
  linkedin: { color: '#0A66C2', label: 'LinkedIn' },
}

const PLATFORM_GLYPH = {
  tiktok: <path d="M16.6 5.8a4.3 4.3 0 0 0 3.4 1.7v2.9a7.2 7.2 0 0 1-3.4-1v6.1a5.6 5.6 0 1 1-5.6-5.6c.3 0 .6 0 .9.1v3a2.7 2.7 0 1 0 1.8 2.5V2.5h2.9v3.3Z" fill="currentColor" />,
  instagram: (
    <g fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="4" y="4" width="16" height="16" rx="5" />
      <circle cx="12" cy="12" r="3.6" />
      <circle cx="17.2" cy="6.8" r=".9" fill="currentColor" stroke="none" />
    </g>
  ),
  youtube: (
    <g>
      <rect x="2.5" y="5.5" width="19" height="13" rx="4" fill="currentColor" />
      <path d="m10 9 5 3-5 3Z" fill="#fff" />
    </g>
  ),
  facebook: <path d="M13.5 21v-7.5H16l.4-3h-2.9V8.6c0-.9.3-1.5 1.5-1.5h1.5V4.4a20 20 0 0 0-2.3-.1c-2.3 0-3.8 1.4-3.8 3.9v2.3H8v3h2.4V21Z" fill="currentColor" />,
  x: <path d="M4 4h4.6l4 5.6L17.4 4H20l-6.2 7.2L20.5 20h-4.6l-4.3-6-5.1 6H4l6.4-7.4Z" fill="currentColor" />,
  linkedin: (
    <g fill="currentColor">
      <rect x="4" y="9" width="3.4" height="11" rx=".6" />
      <circle cx="5.7" cy="5.7" r="2" />
      <path d="M10 9h3.2v1.6c.6-1 1.8-1.9 3.6-1.9 3 0 3.7 2 3.7 4.6V20h-3.4v-6c0-1.3-.3-2.4-1.6-2.4s-2 1-2 2.4v6H10Z" />
    </g>
  ),
}

// Round social icon. Grows on hover. Used on cards, profiles and filters.
export function PlatformIcon({ platform, size = 26, className, interactive = true }) {
  const s = PLATFORM_STYLE[platform] ?? { color: '#71717A', label: platform }
  return (
    <span
      role="img"
      aria-label={s.label}
      title={s.label}
      className={cn(
        'inline-grid shrink-0 place-items-center rounded-full border border-white/90 bg-white shadow-sm',
        interactive && 'transition-transform duration-200 ease-out hover:z-10 hover:scale-125',
        className,
      )}
      style={{ width: size, height: size, color: s.color }}
    >
      <svg viewBox="0 0 24 24" width={size * 0.56} height={size * 0.56} aria-hidden>
        {PLATFORM_GLYPH[platform] ?? <circle cx="12" cy="12" r="4" fill="currentColor" />}
      </svg>
    </span>
  )
}

// Blue verified badge (Instagram / X style).
export function VerifiedBadge({ size = 16, className, label = 'Verified' }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} role="img" aria-label={label} className={cn('shrink-0', className)}>
      <path
        d="M12 1.8 14.6 4l3.4-.4.9 3.3 3 1.7-1.2 3.2 1.2 3.2-3 1.7-.9 3.3-3.4-.4L12 22.2 9.4 20l-3.4.4-.9-3.3-3-1.7L3.3 12 2.1 8.6l3-1.7.9-3.3 3.4.4Z"
        fill="#1D9BF0"
      />
      <path d="m7.8 12.2 2.8 2.8 5.6-5.8" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function Avatar({ name, color = '#3B82F6', size = 40, platforms, className, src }) {
  return (
    <span className={cn('relative inline-block shrink-0', className)} style={{ width: size, height: size }}>
      {src ? (
        <img src={src} alt="" className="size-full rounded-full object-cover" />
      ) : (
        <span className="grid size-full place-items-center rounded-full font-semibold text-white" style={{ background: color, fontSize: size * 0.38 }} aria-hidden>
          {initials(name)}
        </span>
      )}
      {platforms?.length > 0 && (
        <span className="absolute -bottom-1 -right-1 flex -space-x-1">
          {platforms.slice(0, 3).map((p) => (
            <PlatformIcon key={p} platform={p} size={Math.max(16, size * 0.38)} interactive={false} />
          ))}
        </span>
      )}
    </span>
  )
}

// Brand logo: minimal SaaS mark for demo brands, initials tile otherwise.
export function BrandLogo({ brand, size = 32, className }) {
  return <BrandMark brand={brand} size={size} className={className} />
}

// tailwind-merge doesn't know the custom radius tokens (card / inner / thumb), so it can't drop a default
// radius when a caller passes one. Only add the default when the caller sets no radius of its own.
const radius = (className, fallback) => (/(^|\s)rounded(-|\s|$)/.test(className ?? '') ? null : fallback)

// Placeholder video tile (no real media in fixtures). Pass `src` to play a real clip.
export function VideoThumb({ seed = '', title, views, src, image, variant, aspect = '9/16', className, controls = false }) {
  if (src) {
    return <video src={src} controls={controls} playsInline muted={!controls} preload="metadata" className={cn('w-full bg-black object-cover', radius(className, 'rounded-inner'), className)} style={{ aspectRatio: aspect }} />
  }
  return (
    <div className={cn('relative w-full overflow-hidden', radius(className, 'rounded-inner'), className)} style={{ aspectRatio: aspect, background: gradientFor(seed) }} role="img" aria-label={title ? `Video: ${title}` : 'Video'}>
      {image && (
        <img
          src={image}
          alt=""
          loading="lazy"
          className={cn('absolute inset-0 size-full object-cover', variant === 'mirror' && '-scale-x-100', variant === 'zoom' && 'scale-150 object-[50%_30%]')}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
      <span className="absolute left-1/2 top-1/2 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/30 backdrop-blur">
        <Play className="size-4 fill-white text-white" aria-hidden />
      </span>
      {title && <span className="absolute inset-x-2 top-2 line-clamp-2 text-[11px] font-semibold text-white drop-shadow">{title}</span>}
      {views != null && <span className="absolute bottom-2 left-2 text-[11px] font-semibold text-white drop-shadow">▶ {formatCompact(views)}</span>}
    </div>
  )
}

// Campaign cover band (gradient with soft shapes).
export function CoverImage({ seed = '', image, className, children }) {
  return (
    <div className={cn('relative overflow-hidden', className)} style={{ background: gradientFor(seed) }}>
      {image ? (
        <img src={image} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
      ) : (
        <>
          <div className="absolute -right-6 -top-10 size-32 rounded-full bg-white/25 blur-xl" />
          <div className="absolute -bottom-12 left-6 size-28 rounded-full bg-black/10 blur-xl" />
        </>
      )}
      {children}
    </div>
  )
}

// ---------- Feedback ----------
export function Skeleton({ className }) {
  return <div className={cn('animate-pulse bg-zinc-100', radius(className, 'rounded-md'), className)} aria-hidden />
}

export function EmptyState({ icon: Icon, title, description, action, className }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      {Icon && (
        <Icon className="mb-4 size-9 text-neutral-900" strokeWidth={1.5} aria-hidden />
      )}
      <h3 className="text-lg font-medium text-neutral-900">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-neutral-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function ErrorState({ error, onRetry }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-inner border border-red-200 bg-red-50 p-4 text-sm text-red-800">
      <span>{error?.message ?? 'Something went wrong.'}</span>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}

export function ProgressBar({ value, max = 100, className }) {
  return (
    <div className={cn('h-1.5 w-full overflow-hidden rounded-full bg-zinc-200', className)} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
      <motion.div className="h-full rounded-full bg-blue-500" initial={{ width: 0 }} animate={{ width: `${Math.min(100, (value / max) * 100)}%` }} transition={{ duration: 0.6, ease: 'easeOut' }} />
    </div>
  )
}

export function Stat({ icon: Icon, label, value, delta, className }) {
  return (
    <div className={cn('flex flex-col justify-between gap-6 rounded-card border border-white/80 bg-white/70 p-5 shadow-[0_10px_30px_-12px_rgba(40,30,80,0.12)] backdrop-blur-xl sm:p-6', className)}>
      <p className="text-[15px] font-medium text-neutral-800">{label}</p>
      <div className="flex items-end justify-between gap-3">
        {Icon && (
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-neutral-950 text-white">
            <Icon className="size-5" strokeWidth={1.8} aria-hidden />
          </span>
        )}
        <div className="text-right">
          <div className="text-[34px] font-medium leading-none tracking-tight text-neutral-950">{value}</div>
          {delta != null && <div className="mt-1 text-xs font-medium text-green-600">↑ {delta}</div>}
        </div>
      </div>
    </div>
  )
}

// Vertical stepper: done = green check, current = black number, upcoming = grey.
export function VerticalStepper({ steps, current, className }) {
  return (
    <ol className={cn('space-y-1', className)}>
      {steps.map((label, i) => {
        const state = i < current ? 'done' : i === current ? 'current' : 'todo'
        return (
          <li key={label} className="flex items-center gap-3 py-1.5" aria-current={state === 'current' ? 'step' : undefined}>
            <span
              className={cn(
                'grid size-7 place-items-center rounded-full text-xs font-bold transition-colors',
                state === 'done' && 'bg-green-500 text-white',
                state === 'current' && 'bg-neutral-950 text-white',
                state === 'todo' && 'bg-zinc-200 text-neutral-500',
              )}
            >
              {state === 'done' ? <Check className="size-4" aria-hidden /> : i + 1}
            </span>
            <span className={cn('text-sm font-medium', state === 'done' && 'text-green-600', state === 'current' && 'text-neutral-950', state === 'todo' && 'text-neutral-400')}>{label}</span>
          </li>
        )
      })}
    </ol>
  )
}

// ---------- Overlays ----------
export function Modal({ open, onClose, title, description, children, footer, size = 'md' }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose?.()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  const widths = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' }
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 grid place-items-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button type="button" aria-label="Close" className="absolute inset-0 bg-neutral-950/40 backdrop-blur-[2px]" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={typeof title === 'string' ? title : undefined}
            className={cn('relative flex max-h-[90vh] w-full flex-col overflow-hidden rounded-card bg-white/95 shadow-2xl backdrop-blur-xl', widths[size])}
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          >
            {(title || onClose) && (
              <div className="flex items-start justify-between gap-4 border-b border-zinc-100 px-6 py-5">
                <div>
                  {title && <h2 className="text-xl font-medium tracking-tight text-neutral-950">{title}</h2>}
                  {description && <p className="mt-1 text-sm text-neutral-500">{description}</p>}
                </div>
                {onClose && <IconButton icon={X} label="Close" onClick={onClose} className="size-8" />}
              </div>
            )}
            <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
            {footer && <div className="flex justify-end gap-2 border-t border-zinc-100 px-6 py-4">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// Right-side drawer (filters, details).
export function Drawer({ open, onClose, title, children, footer, width = 380 }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose?.()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.button type="button" aria-label="Close" className="fixed inset-0 z-40 bg-neutral-950/20" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="fixed inset-y-0 right-0 z-50 flex max-w-full flex-col rounded-l-card border-l border-zinc-200 bg-white shadow-2xl"
            style={{ width }}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 38 }}
          >
            <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-4">
              <h2 className="text-lg font-semibold">{title}</h2>
              <IconButton icon={X} label="Close" onClick={onClose} className="size-8" />
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
            {footer && <div className="border-t border-zinc-100 px-5 py-4">{footer}</div>}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )
}

// Page-level enter animation used by every screen (fade + slight rise).
export function PageFade({ children, className }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, ease: 'easeOut' }}>
      {children}
    </motion.div>
  )
}

// Staggered list/grid children.
export const stagger = {
  container: { hidden: {}, show: { transition: { staggerChildren: 0.04 } } },
  item: { hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0, transition: { duration: 0.25 } } },
}
