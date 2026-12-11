// Shared pieces for the full-screen brand onboarding flow: stepper rail, leave-setup modal,
// AI loader rows (in progress / up next / completed), shimmer text, confetti, splash, ambient blobs.
import { useNavigate } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Info, Sparkles, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { Button, Modal } from '../ui'

// ---------- motion presets ----------
const EASE = [0.22, 1, 0.36, 1]
export const stepMotion = {
  container: {
    hidden: { opacity: 0, y: 90, filter: 'blur(6px)' },
    show: {
      opacity: 1,
      y: 0,
      filter: 'blur(0px)',
      transition: {
        duration: 0.5,
        ease: EASE,
        staggerChildren: 0.06,
        delayChildren: 0.05,
      },
    },
    exit: {
      opacity: 0,
      y: -90,
      filter: 'blur(6px)',
      transition: { duration: 0.32, ease: 'easeIn' },
    },
  },
  item: {
    hidden: { opacity: 0, y: 24, filter: 'blur(4px)' },
    show: {
      opacity: 1,
      y: 0,
      filter: 'blur(0px)',
      transition: { duration: 0.45, ease: EASE },
    },
  },
}

// ---------- Close + "Leave setup?" ----------
export function useLeaveSetup() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const modal = (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      title="Leave setup?"
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Keep going
          </Button>
          <Button variant="black" onClick={() => navigate({ to: '/' })}>
            Leave setup
          </Button>
        </>
      }
    >
      <p className="text-sm text-neutral-600">Your progress is saved on this device. Come back any time and pick up right where you left off.</p>
    </Modal>
  )
  return { ask: () => setOpen(true), modal }
}

export function CloseButton({ onClick, plain = false, className }) {
  return (
    <button
      type="button"
      aria-label="Leave setup"
      onClick={onClick}
      className={cn(
        'grid place-items-center text-neutral-600 transition hover:text-neutral-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
        plain ? 'size-10 rounded-full hover:bg-black/5' : 'size-10 rounded-full bg-white shadow-[0_2px_10px_rgba(0,0,0,0.12)]',
        className,
      )}
    >
      <X className="size-[18px]" aria-hidden />
    </button>
  )
}

// ---------- Stepper rail ----------
export function OnboardingStepper({ steps, current, onSelect, className }) {
  return (
    <ol className={cn('relative', className)} aria-label="Setup progress">
      {steps.map((label, i) => {
        const state = i < current ? 'done' : i === current ? 'current' : 'todo'
        const clickable = state === 'done' && onSelect
        const Tag = clickable ? 'button' : 'div'
        return (
          <li key={label} className="relative" aria-current={state === 'current' ? 'step' : undefined}>
            {i < steps.length - 1 && <span className="absolute left-[10px] top-[33px] h-[22px] w-px bg-zinc-300" aria-hidden />}
            <Tag
              {...(clickable ? { type: 'button', onClick: () => onSelect(i) } : {})}
              className={cn('flex h-11 w-full items-center gap-3 rounded-lg text-left', clickable && 'hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500')}
            >
              <motion.span
                layout
                className={cn(
                  'grid size-[21px] shrink-0 place-items-center rounded-full text-[11px] font-semibold transition-colors duration-300',
                  state === 'done' && 'bg-green-100 text-green-600',
                  state === 'current' && 'bg-neutral-900 text-white',
                  state === 'todo' && 'border border-zinc-300 bg-white text-neutral-400',
                )}
              >
                {state === 'done' ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : i + 1}
              </motion.span>
              <span className={cn('text-[16px] font-medium transition-colors duration-300', state === 'done' && 'text-green-600', state === 'current' && 'text-neutral-950', state === 'todo' && 'text-neutral-400')}>
                {label}
                {state === 'done' && <span className="sr-only"> (done)</span>}
              </span>
            </Tag>
          </li>
        )
      })}
    </ol>
  )
}

// ---------- Typography helpers ----------
export function Eyebrow({ children, className }) {
  return <p className={cn('text-[12px] font-semibold uppercase tracking-[0.1em] text-neutral-500', className)}>{children}</p>
}

export function FieldLabel({ children, hint, info, htmlFor, upper = false, className }) {
  return (
    <div className={cn('mb-3', className)}>
      <div className="flex items-center gap-1.5">
        {htmlFor ? (
          <label htmlFor={htmlFor} className={upper ? 'text-[12px] font-semibold uppercase tracking-[0.1em] text-neutral-500' : 'text-[15px] font-semibold text-neutral-950'}>
            {children}
          </label>
        ) : (
          <span className={upper ? 'text-[12px] font-semibold uppercase tracking-[0.1em] text-neutral-500' : 'text-[15px] font-semibold text-neutral-950'}>{children}</span>
        )}
        <span className="text-red-500" aria-hidden>
          *
        </span>
        {info && (
          <span className="group relative inline-flex">
            <button type="button" aria-label={info} className="rounded-full text-neutral-400 hover:text-neutral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
              <Info className="size-3.5" aria-hidden />
            </button>
            <span
              role="tooltip"
              className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 w-56 -translate-x-1/2 rounded-lg bg-neutral-900 px-3 py-2 text-xs font-normal normal-case tracking-normal text-white opacity-0 shadow-lg transition group-focus-within:opacity-100 group-hover:opacity-100"
            >
              {info}
            </span>
          </span>
        )}
      </div>
      {hint && <p className="mt-1 text-[13px] text-neutral-500">{hint}</p>}
    </div>
  )
}

// ---------- AI loader pieces ----------
export function ShimmerText({ children, className, active = true }) {
  if (!active) return <span className={className}>{children}</span>
  return (
    <motion.span
      className={cn('bg-clip-text text-transparent', className)}
      style={{
        backgroundImage: 'linear-gradient(90deg, #6b7280 0%, #6b7280 40%, #e5e7eb 50%, #6b7280 60%, #6b7280 100%)',
        backgroundSize: '200% 100%',
      }}
      animate={{ backgroundPosition: ['100% 0%', '-100% 0%'] }}
      transition={{ duration: 1.6, repeat: Infinity, ease: 'linear' }}
    >
      {children}
    </motion.span>
  )
}

export function AiTile({ done = false, size = 52 }) {
  return (
    <div className="relative grid place-items-center" style={{ width: size + 20, height: size + 20 }}>
      {!done && (
        <motion.span
          className="absolute inset-0 rounded-[20px] bg-blue-100"
          animate={{ scale: [0.86, 1.05, 0.86], opacity: [0.9, 0.35, 0.9] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          aria-hidden
        />
      )}
      <span className="relative grid place-items-center rounded-[14px] bg-gradient-to-br from-blue-400 via-blue-500 to-blue-600 text-white shadow-lg shadow-blue-500/30" style={{ width: size, height: size }}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={done ? 'done' : 'busy'} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }} transition={{ duration: 0.25 }}>
            {done ? <Check className="size-6" strokeWidth={2.5} aria-hidden /> : <Sparkles className="size-6" aria-hidden />}
          </motion.span>
        </AnimatePresence>
      </span>
    </div>
  )
}

// One row of the AI loader tray. status: 'todo' | 'active' | 'done'.
export function LoaderRow({ index, title, status, children }) {
  return (
    <motion.li
      layout
      transition={{ layout: { duration: 0.35, ease: EASE } }}
      className={cn('rounded-[14px] px-4 py-4 transition-colors duration-300 sm:px-5', status === 'todo' ? 'bg-white/45' : 'bg-white shadow-[0_1px_3px_rgba(0,0,0,0.06)]')}
    >
      <motion.div layout="position" className="flex items-center gap-4">
        <span className="relative grid size-7 shrink-0 place-items-center">
          <AnimatePresence initial={false} mode="popLayout">
            {status === 'done' ? (
              <motion.span
                key="done"
                initial={{ scale: 0.5, backgroundColor: '#BFDBFE' }}
                animate={{ scale: 1, backgroundColor: '#3B82F6' }}
                transition={{ duration: 0.25 }}
                className="absolute inset-0 grid place-items-center rounded-full text-white"
              >
                <Check className="size-4" strokeWidth={3} aria-hidden />
              </motion.span>
            ) : (
              <motion.span
                key="num"
                exit={{ opacity: 0 }}
                className={cn('absolute inset-0 grid place-items-center rounded-full border bg-white text-xs font-semibold', status === 'active' ? 'border-zinc-300 text-neutral-700' : 'border-zinc-200 text-neutral-300')}
              >
                {index + 1}
              </motion.span>
            )}
          </AnimatePresence>
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em]">
            {status === 'active' ? <ShimmerText>In progress</ShimmerText> : <span className={status === 'done' ? 'text-neutral-500' : 'text-neutral-300'}>{status === 'done' ? 'Completed' : 'Up next'}</span>}
          </p>
          <p className={cn('truncate text-[15px] font-semibold', status === 'todo' ? 'text-neutral-400' : 'text-neutral-950')}>{title}</p>
        </div>
      </motion.div>
      <AnimatePresence initial={false}>
        {children && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.35, ease: EASE }} className="overflow-hidden">
            <div className="pl-11 pt-3">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  )
}

// ---------- Confetti ----------
const CONFETTI_COLORS = ['#3B82F6', '#22C55E', '#F59E0B', '#EC4899', '#8B5CF6', '#06B6D4', '#EF4444']
export function Confetti({ count = 46, className }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5
        const dist = 90 + Math.random() * 170
        return {
          id: i,
          x: Math.cos(angle) * dist,
          y: Math.sin(angle) * dist * 0.7 - 60,
          rotate: Math.random() * 540 - 270,
          size: 4 + Math.random() * 5,
          round: Math.random() > 0.5,
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          delay: Math.random() * 0.12,
        }
      }),
    [count],
  )
  return (
    <div className={cn('pointer-events-none absolute left-1/2 top-1/2', className)} aria-hidden>
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          className="absolute block"
          style={{
            width: p.size,
            height: p.round ? p.size : p.size * 0.45,
            background: p.color,
            borderRadius: p.round ? 999 : 1,
          }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 0.6 }}
          animate={{
            x: p.x,
            y: [0, p.y, p.y + 140],
            opacity: [1, 1, 0],
            rotate: p.rotate,
            scale: 1,
          }}
          transition={{
            duration: 1.6,
            delay: p.delay,
            ease: 'easeOut',
            times: [0, 0.45, 1],
          }}
        />
      ))}
    </div>
  )
}

// ---------- Splash ----------
export function Splash() {
  return (
    <motion.div className="fixed inset-0 z-50 grid place-items-center bg-gradient-to-b from-[#F7F9FC] to-[#EAF1FB]" initial={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.35 } }}>
      <div className="flex items-center gap-2.5" role="status" aria-label="Loading">
        <motion.span className="grid size-10 place-items-center rounded-xl bg-neutral-950 text-white" initial={{ scale: 0.8 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }}>
          <Sparkles className="size-5" aria-hidden />
        </motion.span>
        <motion.span
          className="bg-clip-text text-[26px] font-bold tracking-tight text-transparent"
          style={{
            backgroundImage: 'linear-gradient(90deg, #0a0a0a 0%, #0a0a0a 35%, #c7c7cc 50%, #0a0a0a 65%, #0a0a0a 100%)',
            backgroundSize: '220% 100%',
          }}
          animate={{ backgroundPosition: ['100% 0%', '-100% 0%'] }}
          transition={{ duration: 1.1, repeat: Infinity, ease: 'linear' }}
        >
          Creatory
        </motion.span>
      </div>
    </motion.div>
  )
}

// ---------- Ambient blurred blobs (launch + live screens) ----------
export function AmbientBackground() {
  const blobs = [
    { c: 'bg-blue-300/40', cls: '-left-24 top-24 size-[420px]', d: 14 },
    { c: 'bg-violet-300/30', cls: 'right-[-80px] top-1/3 size-[380px]', d: 18 },
    {
      c: 'bg-pink-200/40',
      cls: 'bottom-[-120px] left-1/3 size-[460px]',
      d: 16,
    },
    { c: 'bg-zinc-400/20', cls: 'left-[12%] top-[45%] size-[180px]', d: 12 },
  ]
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden bg-gradient-to-b from-[#EEF2F8] to-[#F5F5F7]" aria-hidden>
      {blobs.map((b, i) => (
        <motion.div key={i} className={cn('absolute rounded-full blur-3xl', b.c, b.cls)} animate={{ x: [0, 30, -20, 0], y: [0, -25, 15, 0] }} transition={{ duration: b.d, repeat: Infinity, ease: 'easeInOut' }} />
      ))}
    </div>
  )
}
