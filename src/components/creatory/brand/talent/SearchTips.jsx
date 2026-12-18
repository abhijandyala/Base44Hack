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
          className="absolute left-0 top-full z-50 mt-3 w-[440px] max-w-[calc(100vw-2.5rem)] rounded-card border border-white/80 bg-white/[0.94] p-5 sm:p-6 shadow-[0_24px_60px_-20px_rgba(40,30,80,0.35)] backdrop-blur-xl"
        >
          <span className="absolute -top-1.5 left-10 size-3 rotate-45 border-l border-t border-white/80 bg-white/[0.94]" aria-hidden />
          <div className="flex items-start justify-between">
            <Pill tone="dark" className="px-3 py-1 font-medium">New</Pill>
            <button type="button" onClick={onClose} aria-label="Close tips" className="grid size-9 place-items-center rounded-full border border-neutral-300/70 bg-white/60 text-neutral-600 hover:bg-white hover:text-neutral-900">
              <X className="size-5" strokeWidth={1.7} aria-hidden />
            </button>
          </div>
          <h2 className="mt-3 flex flex-wrap items-center gap-2 text-lg font-medium tracking-tight text-neutral-950">
            Describe who you want, then press
            <kbd className="rounded-lg border border-neutral-300/70 bg-white/70 px-2 py-0.5 font-sans text-[11px] font-medium text-neutral-500">Enter</kbd>
          </h2>
          <p className="mb-1 mt-3 text-xs font-medium text-neutral-500">Try one:</p>
          <ul className="-mx-2 divide-y divide-neutral-900/5">
            {EXAMPLES.map((ex) => (
              <li key={ex.title}>
                <button
                  type="button"
                  onClick={() => onPick(ex.query)}
                  className="group flex w-full items-center gap-3 rounded-inner px-2 py-2.5 text-left transition hover:bg-neutral-950/[0.04] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-neutral-950/10"
                >
                  <ex.icon className="size-6 shrink-0 text-neutral-900" strokeWidth={1.7} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-neutral-950">{ex.title}</span>
                    <span className="block text-[13px] text-neutral-500">“{ex.query}”</span>
                  </span>
                  <ArrowUpRight className="size-5 shrink-0 text-neutral-500 transition group-hover:text-neutral-900" strokeWidth={1.7} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-3 space-y-2 border-t border-neutral-900/5 pt-3 text-[13px] text-neutral-600">
            <p className="flex gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-neutral-950" aria-hidden />
              <span>
                <strong className="font-medium text-neutral-900">Works well:</strong> the topics creators cover, where they live, or the platform they post on.
              </span>
            </p>
            <p className="flex gap-2">
              <X className="mt-0.5 size-4 shrink-0 text-neutral-400" aria-hidden />
              <span>
                <strong className="font-medium text-neutral-900">Works less well:</strong> personality, on-camera style or personal traits.
              </span>
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
