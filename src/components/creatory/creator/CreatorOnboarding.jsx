// Creator onboarding: same full-screen shell as the brand wizard (left rail with close X and a
// vertical stepper, big rounded gradient panel, slide-up/blur step transitions).
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { AnimatePresence, motion, MotionConfig } from 'framer-motion'
import { ArrowLeft, ArrowRight, ChevronRight, Info, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { useSession } from '@/lib/creatory/session'
import { Button, ErrorState, Field, inputClass, OptionCard, ProgressBar, VerticalStepper, Modal } from '../ui'
import { Logo } from '../shell'
import {
  BIO_MAX,
  ColorPicker,
  CONTENT_TYPE_CREATOR_COPY,
  CONTENT_TYPE_ICONS,
  CONTENT_TYPES,
  draftToPayload,
  emptyDraft,
  firstName,
  MAX_NICHES,
  NichePicker,
  PlatformEditor,
  ProfilePreview,
  validateDraft,
} from './shared'

const STEPS = ['What you make', 'Niches', 'Platforms', 'About you', 'Preview']
const LAST = STEPS.length - 1
const EASE = [0.22, 1, 0.36, 1]

const panel = {
  initial: { opacity: 0, y: 90 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.45, ease: EASE, staggerChildren: 0.06, delayChildren: 0.04 } },
  exit: { opacity: 0, y: -70, transition: { duration: 0.26, ease: 'easeIn' } },
}
const rise = {
  initial: { opacity: 0, y: 24, filter: 'blur(6px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: 0.4, ease: EASE } },
}

export default function CreatorOnboarding() {
  const { user, updateUser } = useSession()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const storageKey = `creatory.creator_onboarding.v1.${user.id}`

  const [step, setStep] = useState(0)
  const [draft, setDraft] = useState(() => emptyDraft(user.name))
  const [hydrated, setHydrated] = useState(false)
  const [showErrors, setShowErrors] = useState(false)
  const [serverErrors, setServerErrors] = useState({})
  const [confirmClose, setConfirmClose] = useState(false)

  // Resume saved progress after a reload.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey))
      if (saved?.draft) {
        setDraft({ ...emptyDraft(user.name), ...saved.draft })
        setStep(Math.min(LAST, Math.max(0, Number(saved.step) || 0)))
      }
    } catch {
      // ignore unreadable progress
    }
    setHydrated(true)
  }, [storageKey, user.name])

  useEffect(() => {
    if (hydrated) localStorage.setItem(storageKey, JSON.stringify({ step, draft }))
  }, [hydrated, step, draft, storageKey])

  const errors = useMemo(() => ({ ...(showErrors ? validateDraft(draft, step) : {}), ...serverErrors }), [showErrors, draft, step, serverErrors])
  const patch = (p) => {
    setDraft((d) => ({ ...d, ...p }))
    setServerErrors({})
  }

  const goTo = (next) => {
    setShowErrors(false)
    setStep(next)
    window.scrollTo?.({ top: 0 })
  }
  const next = () => {
    if (Object.keys(validateDraft(draft, step)).length) return setShowErrors(true)
    // Suggest the profile handle from the first platform handle.
    if (step === 2 && !draft.handle && draft.platforms[0]?.handle) patch({ handle: draft.platforms[0].handle })
    goTo(step + 1)
  }

  const finish = useMutation({
    mutationFn: () => api.saveCreator({ ...(user.creator_id ? { creator_id: user.creator_id } : {}), ...draftToPayload(draft) }),
    onSuccess: ({ creator }) => {
      localStorage.removeItem(storageKey)
      updateUser({ creator_id: creator.id, onboarded: true, name: creator.name || user.name })
      qc.invalidateQueries()
      toast.success('Your profile is live. Time to find your first job.')
      navigate({ to: '/creator' })
    },
    onError: (err) => {
      setServerErrors(err.field_errors ?? {})
      // Send the creator back to the step that holds the first bad field.
      const keys = Object.keys(err.field_errors ?? {})
      if (keys.length) {
        const k = keys[0]
        const target = k === 'content_types' ? 0 : k === 'categories' ? 1 : k.startsWith('platforms') ? 2 : 3
        setStep(target)
        setShowErrors(true)
      }
    },
  })

  if (!hydrated) return <div className="min-h-screen bg-[#EEEEEE]" />

  const first = firstName(draft.name || user.name)
  const canContinue = step === 0 ? draft.content_types.length > 0 : step === 1 ? draft.categories.length > 0 : step === 2 ? draft.platforms.length > 0 : true

  return (
    <MotionConfig reducedMotion="user">
      <motion.div className="flex min-h-screen bg-[#EEEEEE] text-neutral-900" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}>
        {/* Left rail */}
        <aside className="sticky top-0 hidden h-screen w-[232px] shrink-0 flex-col px-6 py-6 md:flex">
          <button type="button" onClick={() => setConfirmClose(true)} aria-label="Close setup" className="grid size-10 place-items-center rounded-full bg-white text-neutral-500 shadow-[0_4px_12px_rgba(0,0,0,0.10)] transition hover:text-neutral-900">
            <X className="size-[18px]" aria-hidden />
          </button>
          <VerticalStepper steps={STEPS} current={step} className="mt-8" />
          <div className="mt-auto">
            <Logo className="text-[15px] [&>span]:size-7" />
          </div>
        </aside>

        {/* Main panel */}
        <main className="relative flex min-w-0 flex-1 flex-col md:pt-2">
          {/* Mobile header */}
          <div className="flex items-center gap-3 px-4 pb-3 pt-4 md:hidden">
            <button type="button" onClick={() => setConfirmClose(true)} aria-label="Close setup" className="grid size-9 place-items-center rounded-full bg-white text-neutral-500 shadow">
              <X className="size-4" aria-hidden />
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-neutral-500">
                Step {step + 1} of {STEPS.length} · <span className="text-neutral-900">{STEPS[step]}</span>
              </p>
              <ProgressBar value={step + 1} max={STEPS.length} className="mt-1.5" />
            </div>
          </div>

          <div
            className="relative flex-1 overflow-hidden rounded-t-[24px] border border-b-0 border-white/70 shadow-[0_1px_3px_rgba(0,0,0,0.06)] md:rounded-tr-none md:border-r-0"
            style={{ background: 'radial-gradient(120% 80% at 50% 0%, #FFFFFF 0%, #F5F6F8 55%, #EEF0F4 100%), radial-gradient(40% 30% at 50% 100%, rgba(59,130,246,0.10), transparent)' }}
          >
            <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-[radial-gradient(50%_60%_at_50%_100%,rgba(59,130,246,0.10),transparent)]" />
            <div className="relative mx-auto w-full max-w-[760px] px-5 pb-16 pt-10 sm:px-8 md:pt-[12vh]">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={step} variants={panel} initial="initial" animate="animate" exit="exit">
                  {step === 0 && (
                    <StepShell eyebrow="Your creator profile" title={`Hey ${first}. What kind of videos do you make?`} helper="Pick all that fit. You can change this any time.">
                      <FieldLabel label="Your content" required hint="Brands filter by these when they look for creators." error={errors.content_types} />
                      <div className="grid gap-3 sm:grid-cols-2">
                        {CONTENT_TYPES.map((t) => {
                          const selected = draft.content_types.includes(t.value)
                          return (
                            <motion.div key={t.value} variants={rise}>
                              <OptionCard
                                icon={CONTENT_TYPE_ICONS[t.value]}
                                title={t.label}
                                description={CONTENT_TYPE_CREATOR_COPY[t.value]}
                                selected={selected}
                                onClick={() => patch({ content_types: selected ? draft.content_types.filter((x) => x !== t.value) : [...draft.content_types, t.value] })}
                                className="h-full"
                              />
                            </motion.div>
                          )
                        })}
                      </div>
                    </StepShell>
                  )}

                  {step === 1 && (
                    <StepShell eyebrow="Your creator profile" title="What are your niches?" helper="We match you with campaigns in these first.">
                      <FieldLabel label="Your niches" required hint={`Pick up to ${MAX_NICHES}. ${draft.categories.length} of ${MAX_NICHES} picked.`} error={errors.categories} />
                      <motion.div variants={rise}>
                        <NichePicker value={draft.categories} onChange={(categories) => patch({ categories })} />
                      </motion.div>
                    </StepShell>
                  )}

                  {step === 2 && (
                    <StepShell eyebrow="Your creator profile" title="Where do you post?" helper="Add each account brands can look at. Follower counts can be rough.">
                      <FieldLabel label="Your platforms" required hint="Turn on a platform, then add your handle and followers." error={errors.platforms} />
                      <motion.div variants={rise}>
                        <PlatformEditor value={draft.platforms} onChange={(platforms) => patch({ platforms })} errors={errors} />
                      </motion.div>
                    </StepShell>
                  )}

                  {step === 3 && (
                    <StepShell eyebrow="Your creator profile" title="Tell brands about you." helper="This is the first thing they read before inviting you.">
                      <motion.div variants={rise} className="grid gap-4 sm:grid-cols-2">
                        <Field label="Display name" required error={errors.name}>
                          {(p) => <input {...p} value={draft.name} onChange={(e) => patch({ name: e.target.value })} autoComplete="name" className={inputClass} />}
                        </Field>
                        <Field label="Handle" required error={errors.handle}>
                          {(p) => (
                            <div className="relative">
                              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-neutral-400">@</span>
                              <input {...p} value={draft.handle} onChange={(e) => patch({ handle: e.target.value.replace(/^@+/, '') })} placeholder="yourhandle" autoComplete="off" className={cn(inputClass, 'pl-8')} />
                            </div>
                          )}
                        </Field>
                        <Field label="Location" required error={errors.location}>
                          {(p) => <input {...p} value={draft.location} onChange={(e) => patch({ location: e.target.value })} placeholder="Austin, TX" autoComplete="address-level2" className={inputClass} />}
                        </Field>
                        <Field label="Age" required error={errors.age}>
                          {(p) => <input {...p} value={draft.age} onChange={(e) => patch({ age: e.target.value.replace(/\D/g, '').slice(0, 2) })} inputMode="numeric" placeholder="24" className={inputClass} />}
                        </Field>
                      </motion.div>
                      <motion.div variants={rise} className="mt-4">
                        <Field label="Short bio" hint="One or two lines about what you film and who watches." error={errors.bio}>
                          {(p) => (
                            <div className="relative">
                              <textarea {...p} rows={3} value={draft.bio} onChange={(e) => patch({ bio: e.target.value })} placeholder="Beauty creator filming honest routines for sensitive skin." className={cn(inputClass, 'resize-none pb-6')} />
                              <span className={cn('absolute bottom-2 right-3 text-[11px] tabular-nums', draft.bio.length > BIO_MAX ? 'font-semibold text-red-600' : 'text-neutral-400')}>
                                {draft.bio.length}/{BIO_MAX}
                              </span>
                            </div>
                          )}
                        </Field>
                      </motion.div>
                      <motion.div variants={rise} className="mt-5">
                        <p className="mb-2 text-sm font-semibold text-neutral-900">Avatar color</p>
                        <ColorPicker value={draft.avatar_color} onChange={(avatar_color) => patch({ avatar_color })} name={draft.name} />
                      </motion.div>
                    </StepShell>
                  )}

                  {step === LAST && (
                    <StepShell eyebrow="All set" title="Your profile is ready." helper="This is how brands see you when they browse creators.">
                      <Confetti />
                      <motion.div variants={rise} className="mx-auto max-w-sm">
                        <ProfilePreview draft={draft} />
                      </motion.div>
                      {finish.isError && !Object.keys(finish.error?.field_errors ?? {}).length && (
                        <motion.div variants={rise} className="mt-5">
                          <ErrorState error={finish.error} onRetry={() => finish.mutate()} />
                        </motion.div>
                      )}
                    </StepShell>
                  )}

                  {/* Footer actions */}
                  <motion.div variants={rise} className="mt-10 flex flex-wrap items-center justify-between gap-3">
                    {step > 0 ? (
                      <Button variant="ghost" leftIcon={ArrowLeft} onClick={() => goTo(step - 1)} disabled={finish.isPending}>
                        {step === LAST ? 'Edit details' : 'Back'}
                      </Button>
                    ) : (
                      <span />
                    )}
                    {step < LAST ? (
                      <Button variant="black" size="lg" rightIcon={ChevronRight} onClick={next} disabled={!canContinue}>
                        Continue
                      </Button>
                    ) : (
                      <Button size="lg" rightIcon={ArrowRight} loading={finish.isPending} onClick={() => finish.mutate()}>
                        Find your first job
                      </Button>
                    )}
                  </motion.div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </main>

        <Modal
          open={confirmClose}
          onClose={() => setConfirmClose(false)}
          title="Leave setup?"
          description="Your answers stay saved on this device, so you can pick up where you left off."
          size="sm"
          footer={
            <>
              <Button variant="outline" onClick={() => setConfirmClose(false)}>
                Keep going
              </Button>
              <Button variant="black" onClick={() => navigate({ to: '/' })}>
                Leave
              </Button>
            </>
          }
        >
          <p className="text-sm text-neutral-600">You need a finished profile before you can apply to campaigns.</p>
        </Modal>
      </motion.div>
    </MotionConfig>
  )
}

function StepShell({ eyebrow, title, helper, children }) {
  return (
    <>
      <motion.p variants={rise} className="text-xs font-semibold uppercase tracking-[0.1em] text-neutral-500">
        {eyebrow}
      </motion.p>
      <motion.h1 variants={rise} className="mt-2 text-[30px] font-extrabold leading-[1.1] tracking-[-0.02em] text-neutral-950 sm:text-[40px]">
        {title}
      </motion.h1>
      <motion.p variants={rise} className="mt-3 text-base text-neutral-500">
        {helper}
      </motion.p>
      <div className="mt-10 sm:mt-12">{children}</div>
    </>
  )
}

function FieldLabel({ label, required, hint, error }) {
  return (
    <motion.div variants={rise} className="mb-3">
      <p className="flex items-center gap-1.5 text-[15px] font-semibold text-neutral-950">
        {label}
        {required && <span className="text-red-500" aria-hidden>*</span>}
        <Info className="size-3.5 text-neutral-400" aria-hidden />
      </p>
      {hint && <p className="mt-0.5 text-[13px] text-neutral-500">{hint}</p>}
      {error && (
        <p role="alert" className="mt-1 text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </motion.div>
  )
}

// Small celebratory burst for the "profile is ready" moment.
const BURST = Array.from({ length: 22 }, (_, i) => ({
  angle: (i / 22) * Math.PI * 2,
  dist: 120 + ((i * 37) % 90),
  color: ['#3B82F6', '#F472B6', '#FBBF24', '#34D399', '#A78BFA'][i % 5],
  size: 6 + (i % 3) * 2,
}))
function Confetti() {
  return (
    <div aria-hidden className="pointer-events-none absolute left-1/2 top-24 z-10">
      {BURST.map((b, i) => (
        <motion.span
          key={i}
          className="absolute rounded-sm"
          style={{ width: b.size, height: b.size, background: b.color }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 0.6 }}
          animate={{ x: Math.cos(b.angle) * b.dist, y: Math.sin(b.angle) * b.dist + 60, opacity: 0, rotate: 220, scale: 1 }}
          transition={{ duration: 1.3, ease: 'easeOut', delay: 0.25 }}
        />
      ))}
    </div>
  )
}
