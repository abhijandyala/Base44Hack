// /brand/onboarding — the 7-step "Your first campaign" wizard for a brand that just signed up.
// Lavender canvas with a left rail (close + round step dots); each step puts its title on the canvas
// and its controls in frosted glass panels. Steps slide up with a blur.
// Progress lives in localStorage (see store.js), so a reload resumes on the same step.
import { useNavigate } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useSession } from '@/lib/creatory/session'
import BuildLoader from './BuildLoader'
import { Spinner } from '../ui'
import { CloseButton, OnboardingStepper, Splash, stepMotion, useLeaveSetup } from './common'
import { firstName, loadProgress, METRICS, planFor, saveProgress, STEPS } from './store'
import { ExperienceStep, GoalStep, ManualStep, PlanStep, ResearchLoader, ReviewStep, TargetStep, WebsiteStep } from './WizardSteps'

export default function BrandOnboarding() {
  const { user, updateUser } = useSession()
  const navigate = useNavigate()
  const [state, setState] = useState(() => loadProgress(user.id))
  const [splash, setSplash] = useState(true)
  const leave = useLeaveSetup()

  useEffect(() => {
    const t = setTimeout(() => setSplash(false), 950)
    return () => clearTimeout(t)
  }, [])
  useEffect(() => saveProgress(state), [state])

  const patch = useCallback((p) => setState((s) => ({ ...s, ...(typeof p === 'function' ? p(s) : p) })), [])
  const go = (step, extra = {}) => {
    patch({ step, ...extra })
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // Came back after the campaign was already built: jump straight to the deck (or launch).
  const initial = useRef(state)
  const resumeTo = (() => {
    const s = initial.current
    if (s.step !== 6 || !s.campaign_id || !s.shortlist?.length) return null
    return s.launched || s.shortlist.every((id) => s.decisions?.[id]) ? '/brand/onboarding/launch' : '/brand/onboarding/creators'
  })()
  useEffect(() => {
    if (resumeTo)
      navigate({
        to: resumeTo,
        search: { draft: initial.current.campaign_id },
        replace: true,
      })
  }, [resumeTo, navigate])

  const onFinished = useCallback(
    (campaignId) =>
      navigate({
        to: '/brand/onboarding/creators',
        search: { draft: campaignId },
      }),
    [navigate],
  )

  // Guard against a half-restored record (e.g. reload mid-research without a profile).
  let step = state.step
  if (step >= 5 && !state.profile) step = 4
  if (step >= 4 && !state.profile && state.research !== 'loading') step = 3
  if (step >= 3 && !state.target) step = state.goal ? (state.experience ? 2 : 1) : 0

  const name = firstName(user.name)
  const plan = planFor({
    metric: state.metric,
    target: state.target ?? METRICS[state.metric].tiers[0],
    posts: state.posts ?? undefined,
  })

  if (resumeTo) {
    return (
      <div className="creatory-bg grid min-h-screen place-items-center">
        <Spinner className="size-6" />
      </div>
    )
  }

  if (step === 6) {
    return (
      <div className="creatory-bg min-h-screen">
        <div className="fixed left-4 top-4 z-10 sm:left-6 sm:top-6">
          <CloseButton onClick={leave.ask} />
        </div>
        <BuildLoader state={state} plan={plan} user={user} patch={patch} updateUser={updateUser} onFinished={onFinished} />
        {leave.modal}
      </div>
    )
  }

  let key = `s${step}`
  let body = null
  let wide = false
  if (step === 0) body = <GoalStep state={state} name={name} onDone={(goal) => go(1, { goal })} />
  else if (step === 1) body = <ExperienceStep state={state} onDone={(experience) => go(2, { experience })} />
  else if (step === 2) body = <TargetStep state={state} patch={patch} onDone={(target) => go(3, { target, posts: null })} />
  else if (step === 3 && state.manual) {
    key = 's3-manual'
    body = <ManualStep state={state} patch={patch} onSubmit={(profile) => go(4, { profile, research: 'review' })} />
  } else if (step === 3) {
    body = <WebsiteStep state={state} patch={patch} onSubmit={(domain) => go(4, { research: 'loading', research_domain: domain, profile: null })} />
  } else if (step === 4 && state.research === 'loading') {
    key = 's4-loading'
    body = (
      <ResearchLoader
        domain={state.research_domain || state.source}
        onDone={(profile) =>
          patch({
            research: 'review',
            profile: { ...profile, niches: profile.niches ?? [] },
          })
        }
        onError={(err) =>
          go(3, {
            research: 'idle',
            source_error: err?.field_errors?.domain || err?.message || 'We could not read that site. Check the address and try again.',
          })
        }
      />
    )
  } else if (step === 4) {
    key = 's4-review'
    wide = true
    body = <ReviewStep profile={state.profile} onChange={(profile) => patch({ profile })} onContinue={() => go(5)} />
  } else if (step === 5) {
    body = <PlanStep state={state} patch={patch} onContinue={() => go(6)} />
  }

  // Completed steps can be revisited (not while a loader runs).
  const canJump = !(step === 4 && state.research === 'loading')
  const jump = (i) => go(i, i <= 3 ? { research: state.profile ? 'review' : 'idle' } : {})

  return (
    <div className="creatory-bg min-h-screen lg:flex">
      <AnimatePresence>{splash && <Splash key="splash" />}</AnimatePresence>

      {/* Rail (desktop) */}
      <aside className="sticky top-0 hidden h-screen w-[220px] shrink-0 flex-col px-6 py-6 lg:flex">
        <CloseButton onClick={leave.ask} />
        <OnboardingStepper className="mt-8" steps={STEPS} current={step} onSelect={canJump ? jump : undefined} />
      </aside>

      {/* Top bar (mobile) */}
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-white/60 bg-white/40 px-4 py-3 backdrop-blur-xl lg:hidden">
        <CloseButton onClick={leave.ask} />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-neutral-500">
            Step {step + 1} of {STEPS.length} · <span className="text-neutral-900">{STEPS[step]}</span>
          </p>
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-neutral-900/10">
            <motion.div className="h-full rounded-full bg-neutral-900" animate={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
          </div>
        </div>
      </header>

      <main className="relative min-h-[calc(100vh-64px)] flex-1 overflow-x-clip lg:min-h-screen">
        <motion.div
          initial={{ opacity: 0.3 }}
          animate={{ opacity: splash ? 0 : 1 }}
          transition={{ duration: 0.5 }}
          className={wide ? 'mx-auto max-w-[880px] px-5 pb-24 pt-10 sm:px-8 lg:pt-[11vh]' : 'mx-auto max-w-[720px] px-5 pb-24 pt-10 sm:px-8 lg:pt-[13vh]'}
        >
          <AnimatePresence mode="wait" initial={false}>
            {!splash && (
              <motion.section key={key} variants={stepMotion.container} initial="hidden" animate="show" exit="exit" aria-label={STEPS[step]}>
                {body}
              </motion.section>
            )}
          </AnimatePresence>
        </motion.div>
      </main>
      {leave.modal}
    </div>
  )
}
