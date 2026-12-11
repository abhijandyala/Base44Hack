// The step bodies of the brand onboarding wizard (Goal → Experience → Target → Website →
// Research loader → "Here's what we found" review → Plan). BrandOnboarding.jsx owns the shell.
import { useQuery } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { BadgeCheck, ChevronRight, Eye, Pencil, Plus, Users, Video, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { CATEGORIES } from '@/lib/creatory/fixtures'
import { formatCompact, initials } from '@/lib/creatory/format'
import { Button } from '../ui'
import { AiTile, Eyebrow, FieldLabel, LoaderRow, stepMotion } from './common'
import { EXPERIENCES, GOALS, guessNiches, LOGO_COLORS, METRICS, parseSource, planFor, POSTS_MAX, POSTS_MIN, targetLabel } from './store'

const Item = ({ className, children, as = 'div' }) => {
  const Tag = motion[as]
  return (
    <Tag variants={stepMotion.item} className={className}>
      {children}
    </Tag>
  )
}

function Header({ title, subtitle, eyebrow = 'Your first campaign' }) {
  return (
    <>
      {eyebrow && (
        <Item>
          <Eyebrow>{eyebrow}</Eyebrow>
        </Item>
      )}
      <Item as="h1" className="mt-2 text-[30px] font-extrabold leading-[1.08] tracking-[-0.02em] text-neutral-950 sm:text-[40px]">
        {title}
      </Item>
      {subtitle && (
        <Item as="p" className="mt-3 text-[16px] text-neutral-500">
          {subtitle}
        </Item>
      )}
    </>
  )
}

// Clicking an option shows the blue selected state briefly, then advances.
function useAutoAdvance(onPick) {
  const locked = useRef(false)
  const [picked, setPicked] = useState(null)
  return {
    picked,
    pick: (value) => {
      if (locked.current) return
      locked.current = true
      setPicked(value)
      setTimeout(() => onPick(value), 260)
    },
  }
}

function ChoiceCard({ icon: Icon, title, description, selected, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        'group relative flex w-full items-center gap-4 overflow-hidden rounded-[13px] border p-4 text-left transition-[border-color,box-shadow,background] duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/25 sm:p-[18px]',
        selected ? 'border-transparent bg-gradient-to-br from-[#4C88FB] to-[#3B7BF9] text-white shadow-lg shadow-blue-500/25' : 'border-zinc-200 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.06)] hover:border-zinc-400',
      )}
    >
      {selected && <span className="pointer-events-none absolute -left-10 top-0 h-full w-24 -skew-x-12 bg-white/15" aria-hidden />}
      <span className={cn('grid size-11 shrink-0 place-items-center rounded-[10px] border transition-colors', selected ? 'border-white bg-white text-blue-500' : 'border-zinc-200 bg-zinc-50 text-neutral-600')}>
        <Icon className="size-[18px]" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold">{title}</span>
        <span className={cn('mt-0.5 block text-[13px]', selected ? 'text-white/85' : 'text-neutral-500')}>{description}</span>
      </span>
      <ChevronRight className={cn('size-4 shrink-0', selected ? 'text-white' : 'text-neutral-400')} aria-hidden />
    </button>
  )
}

// ---------- 1. Goal ----------
export function GoalStep({ state, name, onDone }) {
  const { picked, pick } = useAutoAdvance(onDone)
  const current = picked ?? state.goal
  return (
    <>
      <Header title={name ? `Hi ${name}. What should creators make for you?` : 'What should creators make for you?'} subtitle="Choose one to start. You can add the others later." />
      <Item className="mt-12">
        <FieldLabel info="This sets the content type of your first campaign." hint="We'll shape your whole first campaign around it.">
          Your goal
        </FieldLabel>
      </Item>
      <div className="space-y-3" role="group" aria-label="Your goal">
        {GOALS.map((g) => (
          <Item key={g.value}>
            <ChoiceCard icon={g.icon} title={g.title} description={g.description} selected={current === g.value} onClick={() => pick(g.value)} />
          </Item>
        ))}
      </div>
    </>
  )
}

// ---------- 2. Experience ----------
export function ExperienceStep({ state, onDone }) {
  const { picked, pick } = useAutoAdvance(onDone)
  const current = picked ?? state.experience
  return (
    <>
      <Header title="How far along are you with creator marketing?" subtitle="This helps us set things up the right way for you." />
      <Item className="mt-12">
        <FieldLabel info="We tailor tips and defaults to where you are." hint="How your content gets made today.">
          Your experience
        </FieldLabel>
      </Item>
      <div className="space-y-3" role="group" aria-label="Your experience">
        {EXPERIENCES.map((g) => (
          <Item key={g.value}>
            <ChoiceCard icon={g.icon} title={g.title} description={g.description} selected={current === g.value} onClick={() => pick(g.value)} />
          </Item>
        ))}
      </div>
    </>
  )
}

// ---------- 3. Target ----------
function MetricSwitch({ value, onChange }) {
  const id = useId()
  return (
    <div role="radiogroup" aria-label="Your metric" className="grid h-[46px] grid-cols-3 rounded-[11px] bg-zinc-200/70 p-[3px]">
      {Object.entries(METRICS).map(([key, m]) => {
        const active = key === value
        return (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(key)}
            className={cn(
              'relative rounded-[9px] text-[15px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
              active ? 'text-neutral-950' : 'text-neutral-500 hover:text-neutral-800',
            )}
          >
            {active && <motion.span layoutId={`metric-${id}`} className="absolute inset-0 rounded-[9px] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.12)]" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            <span className="relative">{m.label}</span>
          </button>
        )
      })}
    </div>
  )
}

export function TargetStep({ state, patch, onDone }) {
  const { picked, pick } = useAutoAdvance((value) => onDone(value))
  const metric = METRICS[state.metric] ?? METRICS.views
  const current = picked ?? state.target
  return (
    <>
      <Header title="What does a win look like?" subtitle="Content does the work. Choose the outcome it should drive." />
      <Item className="mt-12">
        <FieldLabel info="Views, app installs or new customers." hint="What we'll tune your first campaign for.">
          Your metric
        </FieldLabel>
        <MetricSwitch
          value={state.metric}
          onChange={(m) =>
            patch({
              metric: m,
              target: METRICS[m].tiers.includes(state.target) ? state.target : null,
            })
          }
        />
      </Item>
      <Item className="mt-6">
        <FieldLabel info="Used to size your plan. Nothing is locked in." hint="A rough number to size your plan. You can change it any time.">
          Your target, per month
        </FieldLabel>
      </Item>
      <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="Your monthly target">
        {metric.tiers.map((t) => {
          const selected = current === t
          return (
            <Item key={`${state.metric}-${t}`}>
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => pick(t)}
                className={cn(
                  'h-[58px] w-full rounded-[12px] border text-[15px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/25',
                  selected ? 'border-blue-500 bg-blue-500 text-white shadow-md shadow-blue-500/25' : 'border-zinc-200 bg-white text-neutral-950 shadow-[0_1px_3px_rgba(0,0,0,0.06)] hover:border-zinc-400',
                )}
              >
                {targetLabel(state.metric, t)}
              </button>
            </Item>
          )
        })}
      </div>
    </>
  )
}

// ---------- 4. Website ----------
export function WebsiteStep({ state, patch, onSubmit }) {
  const [value, setValue] = useState(state.source || '')
  const [submitting, setSubmitting] = useState(false)
  const domain = parseSource(value, state.source_type)
  const isApp = state.source_type === 'app'
  const submit = (e) => {
    e.preventDefault()
    if (!domain || submitting) return
    setSubmitting(true)
    patch({ source: value, source_error: null })
    setTimeout(() => onSubmit(domain), 450)
  }
  return (
    <form onSubmit={submit} noValidate>
      <Header title="Share your site or app and we'll draft your campaign in minutes." subtitle="We read it and draft your brief, niches and creator matches, so you never type the same thing twice." />
      <Item className="mt-12">
        <FieldLabel htmlFor="ob-source" info="We only read public pages." hint="Whichever explains your product best.">
          Your site or app
        </FieldLabel>
        <div role="radiogroup" aria-label="Source type" className="mb-3 flex gap-1.5">
          {[
            ['website', 'Website'],
            ['app', 'App'],
          ].map(([v, label]) => {
            const active = state.source_type === v
            return (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => patch({ source_type: v, source_error: null })}
                className={cn(
                  'h-8 rounded-full border px-3.5 text-[13px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
                  active ? 'border-blue-500 bg-gradient-to-b from-[#5C95FF] to-[#3B7BF6] text-white' : 'border-transparent bg-zinc-200/70 text-neutral-800 hover:border-zinc-300 hover:bg-white hover:shadow-sm',
                )}
              >
                {label}
              </button>
            )
          })}
        </div>
        <input
          id="ob-source"
          type="text"
          inputMode="url"
          autoComplete="url"
          spellCheck={false}
          value={value}
          onChange={(e) => {
            setValue(e.target.value)
            if (state.source_error) patch({ source_error: null })
          }}
          placeholder={isApp ? 'App Store or Google Play link, or yourapp.com' : 'yourbrand.com'}
          aria-invalid={state.source_error ? true : undefined}
          aria-describedby={state.source_error ? 'ob-source-err' : undefined}
          className="block h-14 w-full rounded-[12px] border border-zinc-200 bg-white px-4 text-[15px] font-semibold text-neutral-950 shadow-[inset_0_1px_2px_rgba(0,0,0,0.04),0_1px_2px_rgba(0,0,0,0.04)] placeholder:font-normal placeholder:text-neutral-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 aria-[invalid=true]:border-red-300"
        />
        {state.source_error && (
          <p id="ob-source-err" role="alert" className="mt-2 text-xs font-medium text-red-600">
            {state.source_error}
          </p>
        )}
      </Item>
      <Item className="mt-10 flex flex-col-reverse items-start justify-between gap-5 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={() => patch({ manual: true, source_error: null })}
          className="text-[13px] text-neutral-500 underline-offset-4 hover:text-neutral-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          No site or app? Answer two quick questions instead
        </button>
        <Button
          type="submit"
          variant="black"
          disabled={!domain}
          loading={submitting}
          rightIcon={submitting ? undefined : ChevronRight}
          className="self-end shadow-[0_2px_6px_rgba(0,0,0,0.2)] disabled:bg-[#7D7F81] disabled:text-white/70"
        >
          Build my campaign
        </Button>
      </Item>
    </form>
  )
}

export function ManualStep({ state, patch, onSubmit }) {
  const [name, setName] = useState(state.manual_name || '')
  const [what, setWhat] = useState(state.manual_what || '')
  const valid = name.trim().length >= 2 && what.trim().length >= 10
  const submit = (e) => {
    e.preventDefault()
    if (!valid) return
    patch({ manual_name: name.trim(), manual_what: what.trim() })
    onSubmit({
      name: name.trim(),
      domain: '',
      description: what.trim(),
      niches: guessNiches(what),
      logo_color: '#3B82F6',
      source: 'answers',
    })
  }
  return (
    <form onSubmit={submit} noValidate>
      <Header title="No problem. Tell us the basics." subtitle="Two quick answers and we'll draft the rest of your campaign." />
      <Item className="mt-12">
        <FieldLabel htmlFor="ob-name" hint="The name creators will see.">
          Brand name
        </FieldLabel>
        <input
          id="ob-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Brightside Candles"
          className="block h-12 w-full rounded-[12px] border border-zinc-200 bg-white px-4 text-[15px] font-semibold placeholder:font-normal placeholder:text-neutral-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      </Item>
      <Item className="mt-6">
        <FieldLabel htmlFor="ob-what" hint="One or two sentences is plenty.">
          What do you sell?
        </FieldLabel>
        <textarea
          id="ob-what"
          rows={3}
          value={what}
          onChange={(e) => setWhat(e.target.value)}
          placeholder="Hand-poured soy candles with scents inspired by national parks."
          className="block w-full resize-none rounded-[14px] border border-zinc-200 bg-white px-4 py-3 text-[15px] font-medium placeholder:font-normal placeholder:text-neutral-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      </Item>
      <Item className="mt-10 flex flex-col-reverse items-start justify-between gap-5 sm:flex-row sm:items-center">
        <button type="button" onClick={() => patch({ manual: false })} className="text-[13px] text-neutral-500 underline-offset-4 hover:text-neutral-900 hover:underline">
          I have a site or app after all
        </button>
        <Button type="submit" variant="black" disabled={!valid} rightIcon={ChevronRight} className="self-end disabled:bg-[#7D7F81] disabled:text-white/70">
          Continue
        </Button>
      </Item>
    </form>
  )
}

// ---------- 5a. Research loader ----------
const RESEARCH_STEP_MS = 1200

function ProofCard() {
  const q = useQuery({
    queryKey: ['campaigns', 'onboarding-proof'],
    queryFn: () => api.listCampaigns(),
  })
  const brands = []
  for (const c of q.data?.campaigns ?? []) {
    let b = brands.find((x) => x.brand.id === c.brand_id)
    if (!b && c.brand) brands.push((b = { brand: c.brand, live: 0, applicants: 0, creators: 0 }))
    if (b) {
      b.live += 1
      b.applicants += c.applicants_count ?? 0
      b.creators += c.creators_count ?? 0
    }
  }
  const top = brands.sort((a, b) => b.live - a.live).slice(0, 3)
  const [i, setI] = useState(0)
  useEffect(() => {
    if (top.length < 2) return
    const t = setInterval(() => setI((n) => n + 1), 3000)
    return () => clearInterval(t)
  }, [top.length])
  if (!top.length) return <div className="h-[150px] animate-pulse rounded-2xl bg-white/70" aria-hidden />
  const item = top[i % top.length]
  return (
    <div className="relative min-h-[150px] overflow-hidden rounded-2xl bg-white p-5 shadow-[0_4px_16px_rgba(0,0,0,0.06)]" aria-live="off">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={item.brand.id} initial={{ opacity: 0.2 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-[10px] text-sm font-bold text-white" style={{ background: item.brand.logo_color }} aria-hidden>
              {initials(item.brand.name)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-bold text-neutral-950">{item.brand.name}</p>
              <p className="truncate text-xs text-neutral-500">{item.brand.niches?.join(' · ')}</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-3 divide-x divide-zinc-200 border-t border-zinc-100 pt-3">
            {[
              [item.live, 'Live campaigns'],
              [item.applicants, 'Applicants'],
              [item.creators, 'Creators hired'],
            ].map(([v, l], k) => (
              <div key={l} className={cn(k > 0 && 'pl-4')}>
                <p className="text-[19px] font-bold text-neutral-950">{v}</p>
                <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-neutral-500">{l}</p>
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2 text-[11px] text-neutral-500">
            {item.brand.is_verified && (
              <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 font-semibold text-green-700">
                <BadgeCheck className="size-3" aria-hidden /> Verified brand
              </span>
            )}
            Live on Creatory right now
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

export function ResearchLoader({ domain, onDone, onError }) {
  const [stage, setStage] = useState(0) // 0..3 (3 = finished)
  const result = useRef(null)
  const cb = useRef({ onDone, onError })
  cb.current = { onDone, onError }

  useEffect(() => {
    let cancelled = false
    const start = Date.now()
    result.current = null
    api.researchBrand({ domain }).then(
      (r) => {
        if (!cancelled) result.current = r.brand_profile
      },
      (err) => {
        if (!cancelled) cb.current.onError(err)
      },
    )
    const timers = [1, 2].map((n) => setTimeout(() => !cancelled && setStage(n), RESEARCH_STEP_MS * n))
    // Finish once both the timers and the request are done.
    const finish = setInterval(() => {
      if (cancelled) return
      if (result.current && Date.now() - start >= RESEARCH_STEP_MS * 3) {
        clearInterval(finish)
        setStage(3)
        timers.push(setTimeout(() => !cancelled && cb.current.onDone({ ...result.current, source: 'site' }), 1500))
      }
    }, 100)
    return () => {
      cancelled = true
      timers.forEach(clearTimeout)
      clearInterval(finish)
    }
  }, [domain])

  const titles = [`Reading ${domain}`, 'Working out what you sell', 'Building your profile']
  const done = stage === 3
  return (
    <div className="mx-auto max-w-[520px]">
      <Item className="flex justify-center">
        <AiTile done={done} />
      </Item>
      <Item className="mt-3 text-center" as="div">
        <h1 className="text-[22px] font-bold tracking-tight text-neutral-950" aria-live="polite">
          {done ? 'Profile ready.' : titles[stage]}
        </h1>
        <p className="mt-1.5 text-[13px] text-neutral-500">{done ? 'You can fix anything we got wrong on the next screen.' : 'We read your site once and use it for your brief, niches and creator matches.'}</p>
      </Item>
      <Item className="mt-7">
        <ol className="space-y-2 rounded-[18px] bg-zinc-200/60 p-2">
          {titles.map((t, i) => (
            <LoaderRow key={t} index={i} title={t} status={stage > i ? 'done' : stage === i ? 'active' : 'todo'} />
          ))}
        </ol>
      </Item>
      <Item className="mt-3">
        <ProofCard />
      </Item>
    </div>
  )
}

// ---------- 5b. Review ("Here's what we found") ----------
function NichePicker({ niches, onChange, onClose }) {
  const ref = useRef(null)
  useEffect(() => {
    const onDown = (e) => ref.current && !ref.current.contains(e.target) && onClose()
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [onClose])
  return (
    <motion.div
      ref={ref}
      role="dialog"
      aria-label="Choose your niches"
      initial={{ opacity: 0, y: -6, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -6, scale: 0.97 }}
      transition={{ duration: 0.16 }}
      className="absolute left-0 top-full z-30 mt-2 w-[min(340px,calc(100vw-40px))] rounded-2xl border border-zinc-200 bg-white p-3 shadow-xl"
    >
      <p className="px-1 pb-2 text-xs font-semibold text-neutral-500">Pick up to 4</p>
      <div className="flex flex-wrap gap-1.5">
        {CATEGORIES.map((c) => {
          const on = niches.includes(c)
          return (
            <button
              key={c}
              type="button"
              aria-pressed={on}
              disabled={!on && niches.length >= 4}
              onClick={() => onChange(on ? niches.filter((n) => n !== c) : [...niches, c])}
              className={cn(
                'h-8 rounded-full border px-3 text-[13px] font-medium transition disabled:opacity-40',
                on ? 'border-blue-500 bg-blue-500 text-white' : 'border-zinc-200 bg-white text-neutral-800 hover:border-zinc-400',
              )}
            >
              {c}
            </button>
          )
        })}
      </div>
      <div className="mt-3 flex justify-end">
        <Button size="sm" variant="black" onClick={onClose}>
          Done
        </Button>
      </div>
    </motion.div>
  )
}

export function ReviewStep({ profile, onChange, onContinue }) {
  const [picker, setPicker] = useState(false)
  const [colors, setColors] = useState(false)
  const set = (p) => onChange({ ...profile, ...p })
  const valid = profile.name.trim().length > 1 && profile.description.trim().length > 5 && profile.niches.length > 0
  return (
    <>
      <Header eyebrow={null} title="Here's what we found." subtitle="Fix anything that's off, then continue." />
      <div className="mt-12 grid gap-6 md:grid-cols-[260px_1fr]">
        <Item className="self-start rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
          <div className="relative inline-block">
            <button
              type="button"
              onClick={() => setColors((v) => !v)}
              aria-label="Change logo color"
              aria-expanded={colors}
              className="grid size-[100px] place-items-center rounded-[16px] border border-zinc-200 text-[34px] font-bold text-white transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/30"
              style={{ background: profile.logo_color }}
            >
              {initials(profile.name) || '?'}
            </button>
            <span className="pointer-events-none absolute -bottom-1.5 -right-1.5 grid size-7 place-items-center rounded-full bg-neutral-900 text-white ring-2 ring-white" aria-hidden>
              <Pencil className="size-3.5" />
            </span>
          </div>
          <AnimatePresence>
            {colors && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <div className="flex flex-wrap gap-1.5 pt-3" role="radiogroup" aria-label="Logo color">
                  {LOGO_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      role="radio"
                      aria-checked={profile.logo_color === c}
                      aria-label={c}
                      onClick={() => {
                        set({ logo_color: c })
                        setColors(false)
                      }}
                      className={cn('size-6 rounded-full ring-offset-2 transition hover:scale-110', profile.logo_color === c && 'ring-2 ring-blue-500')}
                      style={{ background: c }}
                    />
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <label htmlFor="ob-brand-name" className="sr-only">
            Brand name
          </label>
          <input
            id="ob-brand-name"
            value={profile.name}
            onChange={(e) => set({ name: e.target.value })}
            className="-mx-1.5 mt-4 block w-[calc(100%+12px)] rounded-md border border-transparent px-1.5 py-0.5 text-[18px] font-semibold text-neutral-950 hover:border-zinc-200 focus:border-blue-500 focus:outline-none"
          />
          <p className="truncate text-[13px] text-neutral-500">{profile.domain || 'No website'}</p>
          <div className="my-4 h-px bg-zinc-100" />
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-neutral-500">Source</span>
            <span className="flex items-center gap-1.5 font-medium text-neutral-900">
              <span className="size-1.5 rounded-full bg-green-500" aria-hidden />
              {profile.source === 'answers' ? 'your answers' : 'your site'}
            </span>
          </div>
          <p className="mt-4 text-xs text-neutral-400">Wrong color? Click the mark.</p>
        </Item>
        <div className="min-w-0">
          <Item>
            <FieldLabel htmlFor="ob-business" upper info="Creators read this in your campaign brief.">
              Your business
            </FieldLabel>
            <textarea
              id="ob-business"
              rows={3}
              value={profile.description}
              onChange={(e) => set({ description: e.target.value })}
              className="block min-h-[110px] w-full resize-y rounded-[14px] border border-zinc-200 bg-white px-[18px] py-4 text-[15px] font-semibold leading-relaxed text-neutral-950 shadow-[0_1px_2px_rgba(0,0,0,0.04)] focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </Item>
          <Item className="mt-7">
            <FieldLabel upper info="We match creators who post in these niches.">
              Your niches
            </FieldLabel>
            <div className="relative flex flex-wrap items-center gap-2">
              <AnimatePresence initial={false}>
                {profile.niches.map((n) => (
                  <motion.span
                    key={n}
                    layout
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.8 }}
                    className="group inline-flex h-[34px] items-center gap-1 rounded-full bg-blue-500 pl-3.5 pr-1.5 text-[13px] font-medium text-white transition-colors hover:bg-blue-600"
                  >
                    {n}
                    <button
                      type="button"
                      aria-label={`Remove ${n}`}
                      onClick={() => set({ niches: profile.niches.filter((x) => x !== n) })}
                      className="grid size-6 place-items-center rounded-full text-white/70 hover:bg-white/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      <X className="size-3.5" aria-hidden />
                    </button>
                  </motion.span>
                ))}
              </AnimatePresence>
              <motion.button
                layout
                type="button"
                aria-expanded={picker}
                onClick={() => setPicker((v) => !v)}
                className="inline-flex h-[34px] items-center gap-1.5 rounded-full border border-dashed border-zinc-300 px-3.5 text-[13px] font-medium text-neutral-500 hover:border-zinc-400 hover:text-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <Plus className="size-3.5" aria-hidden /> Change
              </motion.button>
              <AnimatePresence>{picker && <NichePicker niches={profile.niches} onChange={(niches) => set({ niches })} onClose={() => setPicker(false)} />}</AnimatePresence>
            </div>
            {profile.niches.length === 0 && <p className="mt-2 text-xs font-medium text-red-600">Pick at least one niche.</p>}
          </Item>
          <Item className="mt-10 flex justify-end">
            <Button variant="black" size="lg" disabled={!valid} rightIcon={ChevronRight} onClick={onContinue} className="shadow-[0_2px_6px_rgba(0,0,0,0.2)]">
              Continue
            </Button>
          </Item>
        </div>
      </div>
    </>
  )
}

// ---------- 6. Plan ----------
function Metric({ icon: Icon, value, label }) {
  return (
    <div className="flex items-center gap-3 px-5 py-5">
      <Icon className="size-6 shrink-0 text-blue-500" strokeWidth={1.75} aria-hidden />
      <div className="min-w-0">
        <motion.p key={value} initial={{ opacity: 0.4, y: 3 }} animate={{ opacity: 1, y: 0 }} className="text-[22px] font-bold leading-tight tabular-nums text-neutral-950">
          {value}
        </motion.p>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-neutral-500">{label}</p>
      </div>
    </div>
  )
}

export function PlanStep({ state, patch, onContinue }) {
  const plan = planFor({
    metric: state.metric,
    target: state.target ?? METRICS[state.metric].tiers[0],
    posts: state.posts ?? undefined,
  })
  const custom = state.posts != null && state.posts !== plan.presetPosts
  const pct = ((plan.posts - POSTS_MIN) / (POSTS_MAX - POSTS_MIN)) * 100
  return (
    <>
      <Header eyebrow={null} title="Your plan is ready, and it hits your number." subtitle="Built from your answers. Keep it as is, or move the one slider that matters." />
      <Item className="mt-12 overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
        <div className="grid sm:grid-cols-2">
          <div className="p-6">
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-neutral-500">Your target</p>
            <p className="mt-2 flex items-baseline gap-2">
              <span className="text-[40px] font-bold leading-none tracking-tight text-neutral-950">{formatCompact(state.target)}</span>
              <span className="text-neutral-500">{plan.unit} / mo</span>
            </p>
            <p className="mt-4 text-sm text-neutral-500">A projection, not a promise.</p>
          </div>
          <div className="border-t border-zinc-100 p-6 sm:border-l sm:border-t-0">
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-neutral-500">This plan projects</p>
            <p className="mt-2 flex items-baseline gap-2">
              <motion.span
                key={plan.projected}
                initial={{ opacity: 0.5 }}
                animate={{ opacity: 1 }}
                className={cn('text-[40px] font-bold leading-none tracking-tight tabular-nums', plan.hits ? 'text-blue-600' : 'text-amber-600')}
              >
                {formatCompact(plan.projected)}
              </motion.span>
              <span className="text-neutral-500">{plan.unit} / mo</span>
            </p>
            {!plan.hits && <p className="mt-4 text-sm font-medium text-amber-700">Below your target. Add a few posts to get there.</p>}
          </div>
        </div>
        <div className="grid grid-cols-1 divide-y divide-zinc-100 border-t border-zinc-100 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <Metric icon={Users} value={plan.creators} label="Creators" />
          <Metric icon={Video} value={plan.posts} label="Posts / mo" />
          <Metric icon={Eye} value={formatCompact(plan.projectedViews)} label="Views / mo" />
        </div>
        <div className="border-t border-zinc-100 p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <label htmlFor="ob-posts" className="text-[15px] font-bold text-neutral-950">
              Posts this month · {plan.posts}
            </label>
            <span className="text-xs text-neutral-500">{custom ? 'Custom' : 'Preset to hit your target'}</span>
          </div>
          <input
            id="ob-posts"
            type="range"
            min={POSTS_MIN}
            max={POSTS_MAX}
            step={1}
            value={plan.posts}
            onChange={(e) => patch({ posts: Number(e.target.value) })}
            className="mt-4 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-zinc-200 accent-blue-500 [&::-moz-range-thumb]:size-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-blue-500 [&::-webkit-slider-thumb]:size-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-blue-500 [&::-webkit-slider-thumb]:shadow-md"
            style={{
              background: `linear-gradient(90deg, #3B82F6 ${pct}%, #E4E4E7 ${pct}%)`,
            }}
          />
          <div className="mt-3 flex items-center justify-between gap-3">
            <p className="text-sm text-neutral-500">You review every video before it goes live.</p>
            {custom && (
              <button type="button" onClick={() => patch({ posts: null })} className="shrink-0 text-xs font-semibold text-blue-600 hover:underline">
                Reset to preset
              </button>
            )}
          </div>
        </div>
      </Item>
      <Item className="mt-8 flex justify-end">
        <Button variant="black" size="lg" rightIcon={ChevronRight} onClick={() => onContinue(plan)} className="shadow-[0_2px_6px_rgba(0,0,0,0.2)]">
          Create &amp; review campaign
        </Button>
      </Item>
    </>
  )
}
