// One-time coachmark under the Discover search bar: dims the page, shows example queries.
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUpRight, Check, Coffee, Droplet, Dumbbell, X } from 'lucide-react'
import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Pill } from '@/components/creatory/ui'

export const SEARCH_TIPS_KEY = 'creatory.discover.search_tips_dismissed'

const EXAMPLES = [
  { icon: Dumbbell, title: 'Home workouts', query: 'Fitness creators who post home workouts' },
  { icon: Droplet, title: 'Skincare', query: 'Beauty creators in New York who post about skincare' },
  { icon: Coffee, title: 'Coffee at home', query: 'Food creators who film coffee on Instagram' },
]

export function SearchTipsBackdrop({ open, onClose }) {
  if (typeof document === 'undefined') return null
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.button
          type="button"
          aria-label="Close search tips"
          tabIndex={-1}
          className="fixed inset-0 z-40 cursor-default bg-neutral-950/30 backdrop-blur-[2px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        />
      )}
    </AnimatePresence>,
    document.body,
  )
}

export function SearchTips({ open, onClose, onPick }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-label="Search tips"
          initial={{ opacity: 0, scale: 0.97, y: 6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.98, y: 4 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          style={{ transformOrigin: '40px 0' }}
          className="absolute left-0 top-full z-50 mt-3 w-[440px] max-w-[calc(100vw-2.5rem)] rounded-[20px] border border-zinc-200 bg-white p-4 shadow-2xl shadow-black/15"
        >
          <span className="absolute -top-1.5 left-9 size-3 rotate-45 border-l border-t border-zinc-200 bg-white" aria-hidden />
          <div className="flex items-start justify-between">
            <Pill tone="new">New</Pill>
            <button type="button" onClick={onClose} aria-label="Close tips" className="grid size-7 place-items-center rounded-full text-neutral-500 hover:bg-zinc-100 hover:text-neutral-900">
              <X className="size-4" aria-hidden />
            </button>
          </div>
          <h2 className="mt-2 flex flex-wrap items-center gap-2 text-lg font-semibold text-neutral-950">
            Describe who you want, then press
            <kbd className="rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-sans text-[11px] font-medium text-neutral-500">Enter</kbd>
          </h2>
          <p className="mb-2 mt-3 text-xs font-medium text-neutral-500">Try one:</p>
          <ul className="space-y-2">
            {EXAMPLES.map((ex) => (
              <li key={ex.title}>
                <button
                  type="button"
                  onClick={() => onPick(ex.query)}
                  className="group flex w-full items-center gap-3 rounded-xl border border-zinc-200 p-3 text-left transition hover:border-zinc-300 hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/20"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-zinc-200 bg-white text-neutral-700">
                    <ex.icon className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-neutral-950">{ex.title}</span>
                    <span className="block truncate text-[13px] text-neutral-500">“{ex.query}”</span>
                  </span>
                  <ArrowUpRight className="size-4 shrink-0 self-start text-neutral-400 transition group-hover:text-neutral-700" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-3 space-y-2 rounded-xl bg-zinc-50 p-3 text-[13px] text-neutral-600">
            <p className="flex gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-green-600" aria-hidden />
              <span>
                <strong className="font-semibold text-neutral-900">Works well:</strong> the topics creators cover, where they live, or the platform they post on.
              </span>
            </p>
            <p className="flex gap-2">
              <X className="mt-0.5 size-4 shrink-0 text-neutral-400" aria-hidden />
              <span>
                <strong className="font-semibold text-neutral-900">Works less well:</strong> personality, on-camera style or personal traits.
              </span>
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
