// "Sidekick" side panel for the New Campaign wizard: live progress checklist, step-specific
// suggestion cards that fill fields, and a composer that adds local tips (no AI call).
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUp, Check, CheckCheck, Film, Globe, PenLine, RotateCcw, Sparkles, Trophy, Users, X, Zap } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { STEPS, stepState, stepSummary, SUGGESTIONS, tipFor } from './wizard-model'

const ICONS = { users: Users, globe: Globe, film: Film, pen: PenLine, trophy: Trophy, check: CheckCheck }

export function Sidekick({ draft, brand, onApply, onClose, className }) {
  const [messages, setMessages] = useState([])
  const [typing, setTyping] = useState(false)
  const [text, setText] = useState('')
  const scrollRef = useRef(null)
  const timers = useRef([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages.length, typing])

  const respond = (question, reply, patch) => {
    setMessages((m) => [...m, { id: `${Date.now()}u`, role: 'user', text: question }])
    setTyping(true)
    timers.current.push(
      setTimeout(() => {
        if (patch && Object.keys(patch).length) onApply(patch)
        setMessages((m) => [...m, { id: `${Date.now()}a`, role: 'sidekick', text: reply }])
        setTyping(false)
      }, 550),
    )
  }

  const runSuggestion = (s) => {
    const { patch, reply } = s.run(draft, brand)
    respond(s.label, reply, patch)
  }

  const send = (e) => {
    e.preventDefault()
    const q = text.trim()
    if (!q || typing) return
    setText('')
    respond(q, tipFor(q, draft))
  }

  const doneCount = STEPS.filter((_, i) => stepState(i, draft) === 'done').length
  const suggestions = SUGGESTIONS[draft.step] ?? []

  return (
    <div className={cn('creatory-bg flex h-full flex-col', className)}>
      <header className="flex items-start justify-between gap-3 px-5 pb-3 pt-5">
        <div>
          <h2 className="flex items-center gap-2.5 text-xl font-medium tracking-tight text-neutral-950">
            <Sparkles className="size-6 text-neutral-900" strokeWidth={1.7} aria-hidden />
            Sidekick
          </h2>
          <p className="text-sm text-neutral-500">Ready when you are!</p>
        </div>
        <div className="flex gap-1.5">
          <button type="button" aria-label="Clear Sidekick tips" title="Clear tips" onClick={() => setMessages([])} disabled={!messages.length} className="grid size-9 place-items-center rounded-full border border-white/80 bg-white/70 text-neutral-600 shadow-sm backdrop-blur transition hover:bg-white disabled:opacity-40">
            <RotateCcw className="size-5" strokeWidth={1.7} aria-hidden />
          </button>
          <button type="button" aria-label="Close Sidekick" onClick={onClose} className="grid size-9 place-items-center rounded-full border border-white/80 bg-white/70 text-neutral-600 shadow-sm backdrop-blur transition hover:bg-white">
            <X className="size-5" strokeWidth={1.7} aria-hidden />
          </button>
        </div>
      </header>

      <div ref={scrollRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 pb-4">
        {/* Progress card */}
        <section className="rounded-card border border-white/80 bg-white/70 shadow-[0_10px_30px_-12px_rgba(40,30,80,0.12)] backdrop-blur-xl p-5 sm:p-6" aria-label="Campaign progress">
          <AnimatePresence mode="wait" initial={false}>
            <motion.h3 key={draft.title.trim() || 'untitled'} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.15 }} className={cn('break-words text-lg font-medium tracking-tight', draft.title.trim() ? 'text-neutral-950' : 'text-neutral-400')}>
              {draft.title.trim() || 'Untitled campaign'}
            </motion.h3>
          </AnimatePresence>
          <div className="mt-3 flex gap-1" role="progressbar" aria-valuemin={0} aria-valuemax={STEPS.length} aria-valuenow={doneCount} aria-label={`${doneCount} of ${STEPS.length} steps done`}>
            {STEPS.map((s, i) => (
              <span key={s.key} className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-900/10">
                <motion.span className="block h-full rounded-full bg-neutral-950" initial={false} animate={{ width: stepState(i, draft) === 'done' ? '100%' : '0%' }} transition={{ duration: 0.4 }} />
              </span>
            ))}
          </div>
          <ol className="mt-3 divide-y divide-neutral-900/5">
            {STEPS.map((s, i) => {
              const st = stepState(i, draft)
              return (
                <li key={s.key} className="flex items-center gap-3 py-2.5">
                  <span className={cn('grid size-6 shrink-0 place-items-center rounded-md text-[11px] font-medium transition-colors', st === 'done' && 'bg-neutral-950 text-white', st === 'current' && 'bg-blue-600 text-white', st === 'todo' && 'border border-neutral-300')}>
                    {st === 'done' ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : st === 'current' ? i + 1 : null}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-neutral-900">{s.label}</p>
                    <p className="line-clamp-2 break-words text-xs text-neutral-500">{stepSummary(i, draft)}</p>
                  </div>
                  {st === 'current' && <span className="rounded-full bg-neutral-950 px-2 py-0.5 text-[11px] font-medium text-white">Now</span>}
                </li>
              )
            })}
          </ol>
        </section>

        {/* Suggestions */}
        <AnimatePresence mode="wait">
          <motion.div key={draft.step} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="grid grid-cols-2 gap-4">
            {suggestions.map((s) => {
              const Icon = ICONS[s.icon] ?? Sparkles
              return (
                <button key={s.id} type="button" onClick={() => runSuggestion(s)} disabled={typing} className="flex flex-col items-start gap-2 rounded-card border border-white/80 bg-white/70 shadow-[0_10px_30px_-12px_rgba(40,30,80,0.12)] backdrop-blur-xl p-5 text-left transition hover:-translate-y-0.5 hover:bg-white disabled:opacity-60">
                  <Icon className="size-6 text-neutral-900" strokeWidth={1.7} aria-hidden />
                  <span className="text-[13px] font-medium leading-snug text-neutral-900">{s.label}</span>
                </button>
              )
            })}
          </motion.div>
        </AnimatePresence>

        {/* Tips thread */}
        <ul className="space-y-2.5" aria-live="polite">
          {messages.map((m) => (
            <motion.li key={m.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
              <p className={cn('max-w-[85%] rounded-card px-3.5 py-2.5 text-[13px] leading-relaxed', m.role === 'user' ? 'rounded-br-md bg-neutral-950 text-white' : 'rounded-bl-md border border-white/80 bg-white/80 text-neutral-800 shadow-sm backdrop-blur')}>{m.text}</p>
            </motion.li>
          ))}
          {typing && (
            <li className="flex">
              <span className="flex gap-1 rounded-card rounded-bl-md border border-white/80 bg-white/80 px-3.5 py-3 shadow-sm" aria-label="Sidekick is typing">
                {[0, 1, 2].map((i) => (
                  <motion.span key={i} className="size-1.5 rounded-full bg-neutral-400" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }} />
                ))}
              </span>
            </li>
          )}
        </ul>
      </div>

      <form onSubmit={send} className="m-3 mt-0 rounded-card border border-white/80 bg-white/70 shadow-[0_10px_30px_-12px_rgba(40,30,80,0.12)] backdrop-blur-xl p-3 pl-4">
        <label htmlFor="sidekick-input" className="sr-only">
          Ask Sidekick
        </label>
        <input id="sidekick-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask Sidekick anything…" className="w-full bg-transparent px-1 py-1 text-sm placeholder:text-neutral-400 focus:outline-none" autoComplete="off" />
        <div className="mt-2 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-600">
            <Zap className="size-4 text-neutral-900" strokeWidth={1.7} aria-hidden /> Quick tips <span className="font-normal text-neutral-400">· on this device</span>
          </span>
          <button type="submit" aria-label="Send" disabled={!text.trim() || typing} className="grid size-9 place-items-center rounded-full bg-blue-600 text-white transition hover:bg-blue-700 disabled:bg-neutral-300">
            <ArrowUp className="size-5" strokeWidth={1.7} aria-hidden />
          </button>
        </div>
      </form>
    </div>
  )
}

export function SidekickSkeleton() {
  return (
    <div className="flex h-full flex-col gap-4 p-5" aria-hidden>
      <div className="h-6 w-32 animate-pulse rounded-md bg-white/70" />
      <div className="h-64 animate-pulse rounded-card bg-white/60" />
      <div className="grid grid-cols-2 gap-4">
        <div className="h-24 animate-pulse rounded-card bg-white/60" />
        <div className="h-24 animate-pulse rounded-card bg-white/60" />
      </div>
      <div className="mt-auto h-20 animate-pulse rounded-card bg-white/60" />
    </div>
  )
}
