// Creatory UI kit. Visual language from the reference recordings: grey canvas, white rounded
// cards with hairline borders, blue primary (#3B82F6), black call-to-action, pill chips,
// lucide outline icons. Every screen builds on these; add area-specific pieces in your own folder.
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Loader2, Play, X } from 'lucide-react'
import { useEffect, useId } from 'react'
import { cn } from '@/lib/utils'
import { formatCompact, gradientFor, initials } from '@/lib/creatory/format'

// ---------- Buttons ----------
const BUTTON = {
  primary: 'bg-blue-500 text-white hover:bg-blue-600 disabled:bg-blue-300',
  black: 'bg-neutral-950 text-white hover:bg-neutral-800 disabled:bg-neutral-300 disabled:text-neutral-500',
  outline: 'bg-white text-neutral-900 border border-zinc-200 hover:bg-zinc-50 disabled:text-neutral-400',
  ghost: 'text-neutral-700 hover:bg-zinc-100 disabled:text-neutral-400',
  soft: 'bg-zinc-100 text-neutral-900 hover:bg-zinc-200 disabled:text-neutral-400',
  danger: 'bg-white text-red-600 border border-red-200 hover:bg-red-50 disabled:text-red-300',
}
const BUTTON_SIZE = { sm: 'h-8 px-3 text-[13px] rounded-lg gap-1.5', md: 'h-10 px-4 text-sm rounded-[10px] gap-2', lg: 'h-12 px-6 text-[15px] rounded-xl gap-2' }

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

export function IconButton({ icon: Icon, label, className, badge, ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn('relative grid size-10 shrink-0 place-items-center rounded-full border border-zinc-200 bg-white text-neutral-700 transition hover:bg-zinc-50', className)}
      {...props}
    >
      <Icon className="size-[18px]" aria-hidden />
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
    <Tag className={cn('rounded-2xl border border-zinc-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]', className)} {...props}>
      {children}
    </Tag>
  )
}

const PILL = {
  neutral: 'bg-zinc-100 text-neutral-700',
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
      {Icon && <Icon className="size-3.5" aria-hidden />}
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
        'inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium transition',
        selected ? 'border-blue-500 bg-blue-500 text-white' : 'border-zinc-200 bg-white text-neutral-800 hover:border-zinc-300',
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
    <div role="tablist" className={cn('inline-flex rounded-[10px] bg-zinc-100 p-1', className)}>
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn('relative flex items-center gap-1.5 rounded-lg font-medium transition-colors', size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3.5 text-sm', active ? 'text-neutral-950' : 'text-neutral-500 hover:text-neutral-800')}
          >
            {active && <motion.span layoutId={`seg-${id}`} className="absolute inset-0 rounded-lg bg-white shadow-sm" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            <span className="relative flex items-center gap-1.5">
              {o.icon && <o.icon className="size-4" aria-hidden />}
              {o.label}
              {o.count != null && <span className={cn('rounded-full px-1.5 text-[11px] font-bold', active ? 'bg-neutral-900 text-white' : 'bg-zinc-200 text-neutral-600')}>{o.count}</span>}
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
  'block w-full rounded-[10px] border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 transition focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-500/10 aria-[invalid=true]:border-red-300 aria-[invalid=true]:bg-red-50 disabled:bg-zinc-50'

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
        'group flex w-full items-start gap-3 rounded-[14px] border p-4 text-left transition-all',
        selected ? 'border-transparent bg-gradient-to-br from-blue-500 to-blue-600 text-white shadow-md shadow-blue-500/20' : 'border-zinc-200 bg-white hover:border-zinc-400 hover:shadow-sm',
        className,
      )}
    >
      {Icon && (
        <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', selected ? 'bg-white/20 text-white' : 'bg-zinc-100 text-neutral-700')}>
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
  tiktok: { bg: '#000000', label: 'TikTok', glyph: '♪' },
  instagram: { bg: 'linear-gradient(45deg,#F58529,#DD2A7B,#8134AF)', label: 'Instagram', glyph: '◎' },
  youtube: { bg: '#FF0000', label: 'YouTube', glyph: '▶' },
  facebook: { bg: '#1877F2', label: 'Facebook', glyph: 'f' },
  x: { bg: '#000000', label: 'X', glyph: '𝕏' },
  linkedin: { bg: '#0A66C2', label: 'LinkedIn', glyph: 'in' },
}

export function PlatformIcon({ platform, size = 18, className }) {
  const s = PLATFORM_STYLE[platform] ?? { bg: '#71717A', label: platform, glyph: '•' }
  return (
    <span
      role="img"
      aria-label={s.label}
      title={s.label}
      className={cn('inline-grid shrink-0 place-items-center rounded-full font-bold text-white ring-2 ring-white', className)}
      style={{ background: s.bg, width: size, height: size, fontSize: size * 0.5, lineHeight: 1 }}
    >
      {s.glyph}
    </span>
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
            <PlatformIcon key={p} platform={p} size={Math.max(14, size * 0.36)} />
          ))}
        </span>
      )}
    </span>
  )
}

// Brand logo tile (rounded square with initials).
export function BrandLogo({ brand, size = 32, className }) {
  return (
    <span className={cn('grid shrink-0 place-items-center rounded-lg font-bold text-white', className)} style={{ width: size, height: size, background: brand?.logo_color ?? '#0A0A0A', fontSize: size * 0.4 }} aria-hidden>
      {initials(brand?.name ?? '')}
    </span>
  )
}

// Placeholder video tile (no real media in fixtures). Pass `src` to play a real clip.
export function VideoThumb({ seed = '', title, views, src, aspect = '9/16', className, controls = false }) {
  if (src) {
    return <video src={src} controls={controls} playsInline muted={!controls} preload="metadata" className={cn('w-full rounded-xl bg-black object-cover', className)} style={{ aspectRatio: aspect }} />
  }
  return (
    <div className={cn('relative w-full overflow-hidden rounded-xl', className)} style={{ aspectRatio: aspect, background: gradientFor(seed) }} role="img" aria-label={title ? `Video: ${title}` : 'Video'}>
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
export function CoverImage({ seed = '', className, children }) {
  return (
    <div className={cn('relative overflow-hidden', className)} style={{ background: gradientFor(seed) }}>
      <div className="absolute -right-6 -top-10 size-32 rounded-full bg-white/25 blur-xl" />
      <div className="absolute -bottom-12 left-6 size-28 rounded-full bg-black/10 blur-xl" />
      {children}
    </div>
  )
}

// ---------- Feedback ----------
export function Skeleton({ className }) {
  return <div className={cn('animate-pulse rounded-xl bg-zinc-100', className)} aria-hidden />
}

export function EmptyState({ icon: Icon, title, description, action, className }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      {Icon && (
        <span className="mb-4 grid size-14 place-items-center rounded-full border border-zinc-200 bg-white text-neutral-500 shadow-sm">
          <Icon className="size-6" aria-hidden />
        </span>
      )}
      <h3 className="text-lg font-semibold text-neutral-900">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-neutral-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function ErrorState({ error, onRetry }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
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

export function Stat({ icon: Icon, label, value, delta, tone = 'blue', className }) {
  const tones = { blue: 'text-blue-500 bg-blue-50', orange: 'text-orange-500 bg-orange-50', red: 'text-red-500 bg-red-50', green: 'text-green-600 bg-green-50', amber: 'text-amber-500 bg-amber-50', violet: 'text-violet-500 bg-violet-50' }
  return (
    <div className={cn('rounded-2xl border border-zinc-200 bg-white p-4', className)}>
      <div className="flex items-center gap-2 text-sm text-neutral-500">
        {Icon && (
          <span className={cn('grid size-7 place-items-center rounded-lg', tones[tone])}>
            <Icon className="size-4" aria-hidden />
          </span>
        )}
        {label}
      </div>
      <div className="mt-2 text-[28px] font-bold leading-none tracking-tight text-neutral-950">{value}</div>
      {delta != null && <div className="mt-1.5 text-xs font-semibold text-green-600">↑ {delta}</div>}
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
            className={cn('relative flex max-h-[90vh] w-full flex-col overflow-hidden rounded-[20px] bg-white shadow-2xl', widths[size])}
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          >
            {(title || onClose) && (
              <div className="flex items-start justify-between gap-4 border-b border-zinc-100 px-6 py-5">
                <div>
                  {title && <h2 className="text-xl font-semibold text-neutral-950">{title}</h2>}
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
            className="fixed inset-y-0 right-0 z-50 flex max-w-full flex-col border-l border-zinc-200 bg-white shadow-2xl"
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
