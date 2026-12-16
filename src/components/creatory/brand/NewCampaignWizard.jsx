// Full-screen New Campaign wizard: left stepper, centre form card (sticky header + autosave footer),
// right Sidekick panel. The draft autosaves to localStorage; publish creates the campaign.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Loader2, PartyPopper, RotateCcw, Sparkles, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { useSession } from '@/lib/creatory/session'
import { BrandLogo, Button, Modal, ProgressBar, Skeleton } from '@/components/creatory/ui'
import { Sidekick, SidekickSkeleton } from './core/Sidekick'
import { StepBasics, StepBrief, StepCreators, StepPlatforms, StepRate, StepReview } from './core/WizardSteps'
import { draftKey, emptyDraft, firstInvalidStep, isPristine, readDraft, STEPS, stepState, toCampaignFields, validateStep } from './core/wizard-model'

const STEP_COMPONENTS = [StepBasics, StepPlatforms, StepBrief, StepCreators, StepRate, StepReview]

function useIsWide() {
  const [wide, setWide] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1280px)')
    const on = () => setWide(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return wide
}

export default function NewCampaignWizard() {
  const { user } = useSession()
  const brand_id = user.brand_id
  const navigate = useNavigate()
  const qc = useQueryClient()
  const brandQ = useQuery({ queryKey: ['brand', { brand_id }], queryFn: () => api.getBrand({ brand_id }), enabled: !!brand_id })
  const brand = brandQ.data?.brand ?? null

  const [draft, setDraft] = useState(null)
  const [saveState, setSaveState] = useState('saved')
  const [showErrors, setShowErrors] = useState({})
  const [sidekickOpen, setSidekickOpen] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [published, setPublished] = useState(null)
  const [scrolled, setScrolled] = useState(false)
  const bodyRef = useRef(null)
  const skipSave = useRef(true)
  const wide = useIsWide()
  const key = draftKey(brand_id)

  // Hydrate the draft on the client, then open Sidekick on wide screens.
  useEffect(() => {
    setDraft(readDraft(brand_id) ?? emptyDraft())
    const t = setTimeout(() => setSidekickOpen(window.matchMedia('(min-width: 1280px)').matches), 350)
    return () => clearTimeout(t)
  }, [brand_id])

  // Autosave (debounced) to this device.
  useEffect(() => {
    if (!draft) return
    if (skipSave.current) {
      skipSave.current = false
      return
    }
    setSaveState('saving')
    const t = setTimeout(() => {
      if (isPristine(draft) && draft.step === 0) localStorage.removeItem(key)
      else localStorage.setItem(key, JSON.stringify({ ...draft, saved_at: new Date().toISOString() }))
      setSaveState('saved')
    }, 600)
    return () => clearTimeout(t)
  }, [draft, key])

  // Esc closes the Sidekick drawer on narrow screens.
  useEffect(() => {
    if (!sidekickOpen || wide) return
    const onKey = (e) => e.key === 'Escape' && setSidekickOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sidekickOpen, wide])

  const update = useCallback((patch) => setDraft((d) => ({ ...d, ...(typeof patch === 'function' ? patch(d) : patch) })), [])

  const focusField = (errs) => {
    const first = Object.keys(errs)[0]
    if (!first) return
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const el = document.getElementById(`wiz-${first}`)
        el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
        el?.focus({ preventScroll: true })
      }),
    )
  }

  const goTo = (i) => {
    update((d) => ({ step: i, furthest: Math.max(d.furthest, i) }))
    bodyRef.current?.scrollTo({ top: 0 })
  }

  const showStepErrors = (i, d = draft) => {
    const errs = validateStep(i, d)
    setShowErrors((s) => ({ ...s, [i]: true }))
    if (i === 4) update({ rate_section: errs.rate_unit ? 0 : errs.rate_amount ? 1 : 2 })
    focusField(errs)
  }

  const next = () => {
    const errs = validateStep(draft.step, draft)
    if (Object.keys(errs).length) return showStepErrors(draft.step)
    if (draft.step === 4 && draft.rate_section < 2) update({ rate_section: 2 })
    goTo(draft.step + 1)
  }

  const back = () => (draft.step === 0 ? exit() : goTo(draft.step - 1))

  const exit = () => {
    setSaveState('saving')
    if (draft && !isPristine(draft)) localStorage.setItem(key, JSON.stringify({ ...draft, saved_at: new Date().toISOString() }))
    setTimeout(() => navigate({ to: '/brand/campaigns' }), 500)
  }

  const create = useMutation({
    mutationFn: (status) => api.createCampaign({ brand_id, ...toCampaignFields(draft), status, is_on_marketplace: status === 'active' }),
    onSuccess: ({ campaign }, status) => {
      localStorage.removeItem(key)
      skipSave.current = true
      qc.invalidateQueries()
      if (status === 'draft') {
        toast.success('Draft saved', { description: 'Find it under Campaigns → Drafts.' })
        navigate({ to: '/brand/campaigns/$campaignId', params: { campaignId: campaign.id } })
      } else {
        setPublished(campaign)
        setTimeout(() => {
          toast.success('Your campaign is live', { description: 'Creators can now find it on the marketplace.' })
          navigate({ to: '/brand/campaigns/$campaignId', params: { campaignId: campaign.id } })
        }, 1400)
      }
    },
    onError: (err) => {
      toast.error(err.message)
      if (err.field_errors?.title) goTo(0)
    },
  })

  const publish = () => {
    const bad = firstInvalidStep(draft)
    if (bad != null) {
      toast.error(`Finish “${STEPS[bad].label}” before publishing.`)
      goTo(bad)
      showStepErrors(bad)
      return
    }
    create.mutate('active')
  }

  const saveDraft = () => {
    if (!draft.title.trim()) {
      toast.error('Name your campaign to save it as a draft.')
      goTo(0)
      showStepErrors(0)
      return
    }
    create.mutate('draft')
  }

  const clear = () => {
    localStorage.removeItem(key)
    skipSave.current = true
    setDraft(emptyDraft())
    setShowErrors({})
    setConfirmClear(false)
    toast('Draft cleared')
  }

  if (!draft || brandQ.isLoading) return <WizardSkeleton />

  const step = STEPS[draft.step]
  const StepComponent = STEP_COMPONENTS[draft.step]
  const errors = showErrors[draft.step] ? validateStep(draft.step, draft) : {}
  const last = draft.step === STEPS.length - 1
  const sidekick = <Sidekick draft={draft} brand={brand} onApply={update} onClose={() => setSidekickOpen(false)} />

  return (
    <div className="creatory-bg flex h-dvh overflow-hidden text-neutral-900">
      {/* Left rail */}
      <aside className="hidden w-[232px] shrink-0 flex-col p-4 lg:flex">
        <button type="button" onClick={exit} aria-label="Save and exit" className="grid size-10 place-items-center rounded-full border border-white/80 bg-white/70 text-neutral-700 shadow-sm backdrop-blur transition hover:bg-white">
          <X className="size-5" strokeWidth={1.7} aria-hidden />
        </button>
        <Stepper draft={draft} onJump={goTo} />
        <div className="mt-auto space-y-3">
          <Button variant="outline" className="w-full" leftIcon={RotateCcw} onClick={() => setConfirmClear(true)}>
            Clear draft
          </Button>
          <div className="flex items-center gap-2.5 rounded-full border border-white/80 bg-white/70 p-1.5 pr-4 shadow-sm backdrop-blur">
            <BrandLogo brand={brand} size={32} />
            <div className="min-w-0">
              <p className="break-words text-sm font-medium">{brand?.name ?? 'Your brand'}</p>
              <p className="text-[11px] font-medium uppercase tracking-wide text-neutral-500">Brand workspace</p>
            </div>
          </div>
        </div>
      </aside>

      {/* Centre card */}
      <main className="flex min-w-0 flex-1 flex-col p-0 lg:py-3 lg:pr-3">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white/70 backdrop-blur-xl lg:rounded-card lg:border lg:border-white/80 lg:shadow-[0_10px_30px_-12px_rgba(40,30,80,0.12)]">
          <header className={cn('relative z-10 border-b border-neutral-900/5 px-5 py-5 transition-shadow sm:px-6', scrolled && 'shadow-[0_6px_16px_-12px_rgba(0,0,0,0.25)]')}>
            <div className="flex items-start gap-3">
              <button type="button" onClick={exit} aria-label="Save and exit" className="grid size-9 shrink-0 place-items-center rounded-full border border-white/80 bg-white/70 lg:hidden">
                <X className="size-5" strokeWidth={1.7} aria-hidden />
              </button>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-neutral-500 lg:hidden">
                  Step {draft.step + 1} of {STEPS.length}
                </p>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div key={step.key} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.16 }}>
                    <h1 className="text-[26px] font-medium tracking-tight text-neutral-950">{step.title}</h1>
                    <p className="text-sm text-neutral-500">{step.sub}</p>
                  </motion.div>
                </AnimatePresence>
              </div>
              {!sidekickOpen && (
                <Button variant="outline" size="sm" leftIcon={Sparkles} onClick={() => setSidekickOpen(true)}>
                  Sidekick
                </Button>
              )}
            </div>
            <ProgressBar value={draft.step + 1} max={STEPS.length} className="mt-3 lg:hidden [&>div]:bg-neutral-950" />
          </header>

          <div ref={bodyRef} onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 4)} className="min-h-0 flex-1 overflow-y-auto">
            <div className={cn('mx-auto px-5 py-8 sm:px-6', last ? 'max-w-[1000px]' : 'max-w-[850px]')}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={step.key} initial={{ opacity: 0, y: 8, filter: 'blur(3px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -6, filter: 'blur(3px)' }} transition={{ duration: 0.22, ease: 'easeOut' }}>
                  <StepComponent draft={draft} update={update} errors={errors} brand={brand} goTo={goTo} />
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          <footer className="flex flex-wrap items-center gap-3 border-t border-neutral-900/5 px-5 py-3.5 sm:px-6">
            <p className="flex min-w-0 flex-1 items-center gap-1.5 text-xs text-neutral-500" aria-live="polite">
              {saveState === 'saving' ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" aria-hidden /> Saving…
                </>
              ) : (
                <>
                  <Check className="size-3.5 text-neutral-900" aria-hidden />
                  <span>Saved on this device · we'll keep it as a draft when you leave</span>
                </>
              )}
            </p>
            <div className="flex gap-2">
              <Button variant="outline" onClick={back} disabled={create.isPending || !!published}>
                Back
              </Button>
              {last ? (
                <>
                  <Button variant="outline" onClick={saveDraft} loading={create.isPending && create.variables === 'draft'} disabled={create.isPending || !!published}>
                    Save as draft
                  </Button>
                  <Button variant="primary" onClick={publish} loading={create.isPending && create.variables === 'active'} disabled={create.isPending || !!published}>
                    Publish to marketplace
                  </Button>
                </>
              ) : (
                <Button variant="primary" onClick={next}>
                  Continue
                </Button>
              )}
            </div>
          </footer>
        </div>
      </main>

      {/* Sidekick: docked on wide screens, overlay drawer otherwise */}
      {wide ? (
        <AnimatePresence initial={false}>
          {sidekickOpen && (
            <motion.aside key="sk" aria-label="Sidekick" initial={{ width: 0, opacity: 0 }} animate={{ width: 372, opacity: 1 }} exit={{ width: 0, opacity: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 40 }} className="shrink-0 overflow-hidden">
              <div className="h-full w-[372px]">{sidekick}</div>
            </motion.aside>
          )}
        </AnimatePresence>
      ) : (
        <AnimatePresence>
          {sidekickOpen && (
            <>
              <motion.button type="button" aria-label="Close Sidekick" className="fixed inset-0 z-40 bg-neutral-950/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSidekickOpen(false)} />
              <motion.aside aria-label="Sidekick" role="dialog" aria-modal="true" className="fixed inset-y-0 right-0 z-50 w-[372px] max-w-full shadow-2xl" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 38 }}>
                {sidekick}
              </motion.aside>
            </>
          )}
        </AnimatePresence>
      )}

      <Modal
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="Clear this draft?"
        description="Everything you've entered will be removed from this device."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmClear(false)}>
              Keep it
            </Button>
            <Button variant="danger" onClick={clear}>
              Clear draft
            </Button>
          </>
        }
      >
        <p className="text-sm text-neutral-600">This can't be undone.</p>
      </Modal>

      <AnimatePresence>{published && <PublishedOverlay title={published.title} />}</AnimatePresence>
    </div>
  )
}

function Stepper({ draft, onJump }) {
  return (
    <ol className="relative mt-6 space-y-1" aria-label="Steps">
      <span className="absolute bottom-4 left-[13px] top-4 w-px bg-neutral-900/10" aria-hidden />
      {STEPS.map((s, i) => {
        const st = stepState(i, draft)
        const reachable = i <= draft.furthest
        return (
          <li key={s.key} className="relative">
            <button
              type="button"
              disabled={!reachable || st === 'current'}
              onClick={() => onJump(i)}
              aria-current={st === 'current' ? 'step' : undefined}
              className={cn('flex w-full items-center gap-3 rounded-inner py-2 text-left transition', reachable && st !== 'current' && 'hover:translate-x-0.5', !reachable && 'cursor-not-allowed')}
            >
              <span className={cn('relative grid size-[27px] shrink-0 place-items-center rounded-lg text-xs font-medium transition-colors', st === 'done' && 'bg-neutral-950 text-white', st === 'current' && 'bg-blue-600 text-white', st === 'todo' && 'border border-neutral-300 bg-white/80 text-neutral-500')}>
                {st === 'done' ? <Check className="size-4" strokeWidth={3} aria-hidden /> : i + 1}
              </span>
              <span className={cn('text-[16px] font-medium', st === 'done' && 'text-neutral-700', st === 'current' && 'text-neutral-950', st === 'todo' && 'text-neutral-400')}>{s.label}</span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}

function PublishedOverlay({ title }) {
  const dots = Array.from({ length: 18 }, (_, i) => i)
  const colors = ['#2563EB', '#0a0a0a', '#60A5FA', '#a3a3a3', '#1D4ED8']
  return (
    <motion.div className="fixed inset-0 z-[60] grid place-items-center bg-white/80 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} role="status" aria-live="assertive">
      <div className="relative flex flex-col items-center text-center">
        {dots.map((i) => {
          const angle = (i / dots.length) * Math.PI * 2
          return (
            <motion.span
              key={i}
              className="absolute left-1/2 top-10 size-2.5 rounded-sm"
              style={{ background: colors[i % colors.length] }}
              initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
              animate={{ x: Math.cos(angle) * 160, y: Math.sin(angle) * 120 + 40, opacity: 0, rotate: 180 }}
              transition={{ duration: 1.1, ease: 'easeOut' }}
            />
          )
        })}
        <motion.span initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 18 }} className="grid place-items-center text-neutral-950">
          <PartyPopper className="size-14" strokeWidth={1.5} aria-hidden />
        </motion.span>
        <h2 className="mt-5 text-2xl font-medium tracking-tight text-neutral-950">Your campaign is live</h2>
        <p className="mt-1 max-w-sm text-sm text-neutral-500">“{title}” is now on the marketplace.</p>
      </div>
    </motion.div>
  )
}

function WizardSkeleton() {
  return (
    <div className="creatory-bg flex h-dvh overflow-hidden" aria-busy="true">
      <aside className="hidden w-[232px] shrink-0 flex-col gap-4 p-4 lg:flex">
        <Skeleton className="size-10 rounded-full bg-white/70" />
        {STEPS.map((s) => (
          <div key={s.key} className="flex items-center gap-3">
            <Skeleton className="size-7 rounded-lg bg-white/70" />
            <Skeleton className="h-4 w-24 rounded-md bg-white/70" />
          </div>
        ))}
      </aside>
      <main className="flex min-w-0 flex-1 flex-col lg:py-3 lg:pr-3">
        <div className="flex flex-1 flex-col overflow-hidden bg-white/70 backdrop-blur-xl lg:rounded-card lg:border lg:border-white/80">
          <div className="space-y-2 border-b border-neutral-900/5 px-5 py-5 sm:px-6">
            <Skeleton className="h-7 w-64 rounded-md" />
            <Skeleton className="h-4 w-80 rounded-md" />
          </div>
          <div className="mx-auto w-full max-w-[850px] space-y-6 px-5 py-8 sm:px-6">
            <Skeleton className="h-5 w-40 rounded-md" />
            <Skeleton className="h-11 w-full rounded-full" />
            <Skeleton className="h-5 w-40 rounded-md" />
            <div className="grid gap-3 sm:grid-cols-2">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-[74px] rounded-inner" />
              ))}
            </div>
          </div>
          <div className="mt-auto flex justify-end gap-2 border-t border-neutral-900/5 px-5 py-3.5 sm:px-6">
            <Skeleton className="h-10 w-20 rounded-full" />
            <Skeleton className="h-10 w-28 rounded-full" />
          </div>
        </div>
      </main>
      <aside className="hidden w-[372px] shrink-0 xl:block">
        <SidekickSkeleton />
      </aside>
    </div>
  )
}
