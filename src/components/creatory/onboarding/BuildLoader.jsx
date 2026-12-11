// Step 7 "Build": full-screen AI loader with 5 stage cards. While it plays we persist the brand,
// link it to the session, create the draft campaign and pick the 8-creator shortlist.
// Re-running it (reload) is safe: ids already created are reused from the progress record.
import { useQuery } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { Check } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { formatCompact } from '@/lib/creatory/format'
import { Avatar, ErrorState } from '../ui'
import { AiTile, Confetti, LoaderRow, panelClass, ShimmerText } from './common'
import { deliverablesFor, EXPERIENCES, GOALS, pickShortlist, targetLabel } from './store'

const STAGES = [
  {
    title: 'Reading your answers',
    headline: 'Starting from your answers',
    ms: 1500,
  },
  {
    title: 'Projecting your results',
    headline: 'Projecting your plan',
    ms: 1500,
  },
  {
    title: 'Writing your description',
    headline: 'Writing your brief',
    ms: null,
  },
  {
    title: 'Finding creators that match',
    headline: 'Finding creators for your campaign',
    ms: 3200,
  },
  {
    title: 'Finalizing your campaign',
    headline: 'Locking in your goal',
    ms: 1000,
  },
]
const PROGRESS = [0.04, 0.18, 0.34, 0.55, 0.8, 1]

function Typewriter({ text, onDone }) {
  const [n, setN] = useState(0)
  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    const step = Math.max(1, Math.ceil(text.length / 110)) // keep it under ~3s for long text
    const t = setInterval(() => {
      setN((v) => {
        const next = Math.min(text.length, v + step)
        if (next >= text.length) {
          clearInterval(t)
          setTimeout(() => done.current?.(), 400)
        }
        return next
      })
    }, 25)
    return () => clearInterval(t)
  }, [text])
  const solid = text.slice(0, Math.max(0, n - 3))
  const fresh = text.slice(Math.max(0, n - 3), n)
  return (
    <p className="text-[13px] leading-relaxed text-neutral-800">
      {solid}
      <span className="text-blue-600">{fresh}</span>
      <motion.span className="ml-px inline-block h-[1.05em] w-[2px] translate-y-[2px] bg-neutral-950" animate={{ opacity: [1, 0, 1] }} transition={{ duration: 0.9, repeat: Infinity }} aria-hidden />
    </p>
  )
}

function Bubbles({ creators }) {
  const bubbles = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        id: i,
        creator: creators.length ? creators[i % creators.length] : null,
        blank: i % 5 === 3,
        left: 4 + ((i * 37) % 88),
        size: 24 + ((i * 13) % 18),
        delay: (i * 0.23) % 2.6,
        dur: 2.4 + ((i * 7) % 10) / 10,
      })),
    [creators],
  )
  return (
    <div className="relative h-[120px] overflow-hidden" aria-hidden>
      {bubbles.map((b) => (
        <motion.div
          key={b.id}
          className="absolute bottom-0"
          style={{ left: `${b.left}%` }}
          initial={{ y: 40, opacity: 0 }}
          animate={{
            y: [40, -10, -90],
            opacity: [0, 1, 0],
            filter: ['blur(2px)', 'blur(0px)', 'blur(1px)'],
          }}
          transition={{
            duration: b.dur,
            delay: b.delay,
            repeat: Infinity,
            ease: 'easeOut',
          }}
        >
          {b.blank || !b.creator ? (
            <span className="block rounded-full bg-white/80" style={{ width: b.size, height: b.size }} />
          ) : (
            <Avatar name={b.creator.name} color={b.creator.avatar_color} src={b.creator.cover_url ?? undefined} size={b.size} className="rounded-full ring-2 ring-white" />
          )}
        </motion.div>
      ))}
    </div>
  )
}

function KV({ k, children }) {
  return (
    <div className="flex items-baseline gap-3 py-0.5">
      <dt className="w-24 shrink-0 text-[12px] text-neutral-500">{k}</dt>
      <dd className="text-[13px] font-medium text-neutral-900">{children}</dd>
    </div>
  )
}

export default function BuildLoader({ state, plan, user, patch, updateUser, onFinished }) {
  const [stage, setStage] = useState(0) // 0..4 running, 5 = success
  const [error, setError] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const job = useRef(null)
  const result = useRef(null)
  const creatorsQ = useQuery({
    queryKey: ['creators', 'onboarding'],
    queryFn: () => api.listCreators(),
  })
  const creators = creatorsQ.data?.creators ?? []

  const profile = state.profile
  const goal = GOALS.find((g) => g.value === state.goal) ?? GOALS[1]
  const experience = EXPERIENCES.find((e) => e.value === state.experience)

  // Persist everything once per attempt (refs survive StrictMode's double effect run).
  useEffect(() => {
    if (job.current?.attempt === attempt) return
    const run = async () => {
      const { brand } = await api.saveBrand({
        brand_id: state.brand_id || user.brand_id || undefined,
        name: profile.name.trim(),
        domain: profile.domain,
        description: profile.description.trim(),
        niches: profile.niches,
        logo_color: profile.logo_color,
        goal: state.goal,
        experience: state.experience,
        target: { metric: state.metric, value: state.target },
      })
      patch({ brand_id: brand.id })
      if (user.brand_id !== brand.id) updateUser({ brand_id: brand.id, onboarded: false })
      let campaignId = state.campaign_id
      const fields = {
        title: `${brand.name} creator campaign`,
        content_type: goal.content_type,
        platforms: ['tiktok', 'instagram'],
        deliverables: deliverablesFor(plan),
        rate: { amount: 15, unit: 'video', bonus_per_1k_views: 0 },
        categories: profile.niches,
        description: profile.description.trim(),
        spots: 8,
      }
      if (campaignId) {
        await api.updateCampaign({ campaign_id: campaignId, ...fields })
      } else {
        const { campaign } = await api.createCampaign({
          brand_id: brand.id,
          status: 'draft',
          is_on_marketplace: false,
          ...fields,
        })
        campaignId = campaign.id
      }
      const { creators: all } = await api.listCreators()
      const shortlist = state.shortlist?.length === 8 ? state.shortlist : pickShortlist(all, profile.niches)
      patch({ campaign_id: campaignId, shortlist })
      return campaignId
    }
    const promise = run()
    job.current = { attempt, promise }
    promise.then(
      (id) => {
        result.current = id
      },
      (err) => setError(err),
    )
  }, [attempt])

  // Stage timers. Stage 2 (typing) advances itself; stage 4 waits for persistence.
  useEffect(() => {
    if (error || stage > 4) return
    const ms = STAGES[stage].ms
    if (ms == null) return
    let cancelled = false
    const t = setTimeout(async () => {
      if (stage === 4) {
        try {
          await job.current?.promise
        } catch {
          return
        }
      }
      if (!cancelled) setStage((s) => s + 1)
    }, ms)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [stage, error])

  // Success: hold for the confetti, then hand off to the deck.
  useEffect(() => {
    if (stage !== 5 || !result.current) return
    const t = setTimeout(() => onFinished(result.current), 1900)
    return () => clearTimeout(t)
  }, [stage, onFinished])

  const success = stage === 5
  const bodyFor = (i) => {
    if (success && i === 4) {
      return (
        <div className="relative">
          <p className="flex items-center gap-2 text-[14px] font-medium text-neutral-950">
            <Check className="size-5 text-neutral-900" strokeWidth={2} aria-hidden /> Locked to your goal, ready to launch
          </p>
          <div className="my-3 h-px bg-neutral-900/5" />
          <p className="text-[13px] text-neutral-600">
            <b className="text-neutral-950">{goal.title}</b> · <b className="text-neutral-950">{formatCompact(plan.projected)}</b> {plan.unit} / mo · <b className="text-neutral-950">8</b> creators shortlisted
          </p>
        </div>
      )
    }
    if (stage !== i) return null
    switch (i) {
      case 0:
        return (
          <dl>
            <KV k="Niche">
              <span className="mr-1.5 inline-block size-1.5 -translate-y-px rounded-full bg-neutral-950" aria-hidden />
              {profile.niches.join(', ')}
            </KV>
            <KV k="Goal">{goal.title}</KV>
            <KV k="Experience">{experience?.title ?? '—'}</KV>
            <KV k="Target">{targetLabel(state.metric, state.target)}</KV>
          </dl>
        )
      case 1:
        return (
          <div>
            <p className="flex items-baseline gap-1.5">
              <span className="text-[28px] font-medium tracking-tight text-neutral-950">{formatCompact(plan.projected)}</span>
              <span className="text-sm text-neutral-500">{plan.unit} / mo</span>
            </p>
            <div className="relative mt-3 h-2 rounded-full bg-neutral-900/10">
              <motion.div className="h-full rounded-full bg-gradient-to-r from-neutral-950 to-blue-600" initial={{ width: 0 }} animate={{ width: '62%' }} transition={{ duration: 1, ease: 'easeOut' }} />
              <motion.span
                className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-neutral-950 bg-white shadow"
                initial={{ left: '0%' }}
                animate={{ left: '62%' }}
                transition={{ duration: 1, ease: 'easeOut' }}
              />
            </div>
            <p className="mt-2 pl-[50%] text-[11px] text-neutral-500">your plan projects</p>
          </div>
        )
      case 2:
        return <Typewriter text={profile.description} onDone={() => setStage(3)} />
      case 3:
        return (
          <div>
            <p className="text-[13px] text-neutral-500">Scanning creators…</p>
            <Bubbles creators={creators} />
          </div>
        )
      case 4:
        return (
          <p className="flex items-center gap-2 text-[13px] font-medium">
            <span className="size-1.5 rounded-full bg-neutral-950" aria-hidden />
            <ShimmerText>Assembling your campaign…</ShimmerText>
          </p>
        )
      default:
        return null
    }
  }

  return (
    <motion.div className="mx-auto w-full max-w-[560px] px-4 pb-16 pt-16 sm:pt-20" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}>
      <div className="flex justify-center">
        <AiTile done={success} />
      </div>
      <div className="mt-3 text-center">
        <AnimatePresence mode="wait" initial={false}>
          <motion.h1
            key={success ? 'ok' : stage}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="text-[30px] font-medium tracking-tight text-neutral-950"
            aria-live="polite"
          >
            {success ? 'Your shortlist is ready.' : STAGES[stage].headline}
          </motion.h1>
        </AnimatePresence>
        <p className="mt-1 text-sm text-neutral-500">{success ? 'Now pick your favorites.' : 'We are matching creators to your brief, at about $15 a video.'}</p>
        <div
          className="mx-auto mt-4 h-1 w-40 overflow-hidden rounded-full bg-neutral-900/10"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(PROGRESS[stage] * 100)}
          aria-label="Build progress"
        >
          <motion.div className="h-full rounded-full bg-neutral-950" animate={{ width: `${PROGRESS[stage] * 100}%` }} transition={{ duration: 0.6, ease: 'easeOut' }} />
        </div>
      </div>
      {error && (
        <div className="mt-6">
          <ErrorState
            error={error}
            onRetry={() => {
              setError(null)
              setAttempt((a) => a + 1)
            }}
          />
        </div>
      )}
      <div className="relative">
        <ol className={cn(panelClass, 'mt-7 divide-y divide-neutral-900/5 px-5 py-4 sm:px-6')}>
          {STAGES.map((s, i) => (
            <LoaderRow key={s.title} index={i} title={s.title} status={stage > i ? 'done' : stage === i ? 'active' : 'todo'}>
              {bodyFor(i)}
            </LoaderRow>
          ))}
        </ol>
        {success && <Confetti className="top-[88%]" />}
      </div>
    </motion.div>
  )
}
