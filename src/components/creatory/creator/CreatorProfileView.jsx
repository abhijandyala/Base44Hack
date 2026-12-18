// The creator profile (Phase 4 card 5, docs/product/13-profile-and-postings-ux.md):
// big photo and four measured tiles ("New", never 0%), fit for this question, the
// intro video, things they own with proof marks, about-me facts, approved answers.
// One view for everyone; get_creator_profile has already removed what this viewer
// may not see. The creator's own page adds editing and "See it as".
import { BadgeCheck, Briefcase, Check, CircleHelp, Clock, EyeOff, Globe, MapPin, Package, Play, ShieldQuestion, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ATTRIBUTE_LABELS, attributeValue, heightLabel } from '@/lib/creatory/attributes'
import { cn } from '@/lib/utils'
import { IntroPlayer } from './IntroVideo'

const CARD = 'rounded-card border border-white/80 bg-white/90 p-6 shadow-sm'
const BLUE = '#1269C1'

export function monthYear(iso) {
  const d = iso ? new Date(iso) : null
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : null
}
function ownedFor(ownedSince) {
  const m = /^(\d{4})-(\d{2})/.exec(ownedSince ?? '')
  if (!m) return null
  const now = new Date()
  const months = (now.getFullYear() - Number(m[1])) * 12 + (now.getMonth() + 1 - Number(m[2]))
  if (months < 1) return 'New'
  if (months < 12) return `${months} mo`
  const years = Math.floor(months / 12)
  return `${years} yr${years > 1 ? 's' : ''}`
}
const chipText = (a) => {
  const v = attributeValue(a.key, a.value)
  if (a.key === 'height_cm') return v
  if (a.key === 'top_size') return `Top ${v}`
  if (a.key === 'bottom_size') return `Bottom ${v}`
  if (a.key === 'shoe_size_us') return `Shoe ${v}`
  if (a.key === 'use_case') return v
  return `${String(v).charAt(0).toUpperCase()}${String(v).slice(1)} ${(ATTRIBUTE_LABELS[a.key] ?? '').toLowerCase()}`.trim()
}

const VIS_ICON = { public: Globe, brands_applied: Briefcase, hidden: EyeOff }
const VIS_LABEL = { public: 'Public', brands_applied: 'Brands I apply to', hidden: 'Only you' }
function VisIcon({ visibility }) {
  const Icon = VIS_ICON[visibility]
  if (!Icon) return null
  return <Icon className="size-4 shrink-0 text-neutral-500" aria-label={VIS_LABEL[visibility]} />
}

// ---------- Hero ----------
function Tile({ value, label, isNew }) {
  return (
    <div className="flex min-w-0 flex-col justify-between gap-3 rounded-inner bg-white p-5 shadow-sm ring-1 ring-neutral-200/70">
      <span className={cn('text-[36px] font-semibold leading-none tracking-tight', isNew ? 'text-[#1269C1]' : 'text-neutral-950')}>{value}</span>
      <span className="text-[16px] font-medium text-neutral-800">{label}</span>
    </div>
  )
}

function Hero({ data, actions }) {
  const { profile, stats } = data
  const facts = [profile.region, profile.age_range ? `Age ${profile.age_range}` : null].filter(Boolean)
  const joined = monthYear(stats.joined_at)
  return (
    <section className={cn(CARD, 'grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(240px,340px)_minmax(0,1fr)] lg:gap-8')}>
      <div className="relative overflow-hidden rounded-inner bg-neutral-100">
        {profile.photo_url ? (
          <img src={profile.photo_url} alt={profile.first_name ?? 'Creator'} className="aspect-square w-full object-cover" />
        ) : (
          <div className="grid aspect-square w-full place-items-center text-[96px] font-semibold text-neutral-300">{(profile.first_name ?? '?').charAt(0)}</div>
        )}
        {stats.verified_items > 0 && (
          <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-[#1269C1] px-3 py-1.5 text-[15px] font-semibold text-white shadow">
            <BadgeCheck className="size-4" aria-hidden /> Proven owner
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-3">
            <h1 className="break-words text-[44px] font-medium leading-[1.02] tracking-tight text-neutral-950 sm:text-[60px]">{profile.first_name ?? 'Creator'}</h1>
            {(facts.length > 0 || joined) && (
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[18px] text-neutral-700">
                {profile.region && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="size-5 text-neutral-500" aria-hidden /> {profile.region}
                  </span>
                )}
                {profile.age_range && <span>Age {profile.age_range}</span>}
                {joined && <span>Joined {joined}</span>}
              </p>
            )}
          </div>
          {actions}
        </div>
        <div className="mt-auto grid grid-cols-2 gap-4 xl:grid-cols-4">
          <Tile value={stats.approved_answers || 'New'} isNew={!stats.approved_answers} label={stats.approved_answers === 1 ? 'Approved answer' : 'Approved answers'} />
          <Tile value={stats.on_time_rate === null ? 'New' : `${Math.round(stats.on_time_rate * 100)}%`} isNew={stats.on_time_rate === null} label="On time" />
          <Tile value={stats.rating === null ? 'New' : stats.rating.toFixed(1)} isNew={stats.rating === null} label="Brand rating" />
          <Tile value={stats.owned_items ? `${stats.verified_items}/${stats.owned_items}` : '—'} label="Things proven" />
        </div>
      </div>
    </section>
  )
}

// ---------- Fit for this question ----------
const RESULT = {
  meets: { Icon: Check, cls: 'bg-[#1269C1] text-white' },
  unknown: { Icon: CircleHelp, cls: 'bg-neutral-100 text-neutral-800' },
  does_not_meet: { Icon: X, cls: 'bg-red-50 text-red-700' },
}
function ruleText(r) {
  const label = ATTRIBUTE_LABELS[r.attribute] ?? r.attribute
  const fmt = (v) => (r.attribute === 'height_cm' ? heightLabel(v) : r.attribute === 'months_owned' ? `${v} months` : v)
  const want = `${r.op === '>=' ? 'at least ' : r.op === '<=' ? 'at most ' : ''}${fmt(r.want)}`
  return r.value !== null && r.value !== undefined ? `${label}: ${fmt(r.value)} (wants ${want})` : `${label}: wants ${want}`
}

function FitCard({ fit }) {
  const ownsText = fit.owns ? ['Owns it', fit.item?.variant_label, fit.item?.months_owned ? ownedFor(fit.item.owned_since) : null].filter(Boolean).join(' · ') : "Doesn't list this item"
  return (
    <section className="grid gap-6 rounded-card border-2 border-[#1269C1]/30 bg-[#1269C1]/[0.04] p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <h2 className="text-[30px] font-medium leading-tight tracking-tight text-neutral-950">Fit for this question</h2>
        {fit.question && <p className="text-[22px] leading-snug text-neutral-900">“{fit.question}”</p>}
        {fit.product && (
          <div className="flex items-center gap-4">
            <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-thumb bg-white">
              {fit.product.image_url ? <img src={fit.product.image_url} alt="" className="size-full object-cover" /> : <Package className="size-7 text-neutral-400" aria-hidden />}
            </div>
            <p className="min-w-0 text-[18px] font-medium text-neutral-950">{fit.product.title}</p>
          </div>
        )}
      </div>
      <ul className="space-y-3 self-center">
        <li className={cn('flex items-center gap-3 rounded-inner px-4 py-3 text-[17px] font-medium', fit.owns ? 'bg-[#1269C1] text-white' : 'bg-white text-neutral-800')}>
          {fit.owns ? <BadgeCheck className="size-5 shrink-0" aria-hidden /> : <CircleHelp className="size-5 shrink-0" aria-hidden />}
          <span className="min-w-0 flex-1">{ownsText}</span>
          {fit.owns && <ProofPill proof={fit.proof} onDark />}
        </li>
        {fit.rules.map((r) => {
          const { Icon, cls } = RESULT[r.result] ?? RESULT.unknown
          return (
            <li key={`${r.attribute}${r.op}${r.want}`} className={cn('flex items-center gap-3 rounded-inner px-4 py-3 text-[17px] font-medium', cls)}>
              <Icon className="size-5 shrink-0" aria-hidden />
              <span className="min-w-0">{ruleText(r)}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

// ---------- Proof marks ----------
const PROOF = {
  verified: { Icon: BadgeCheck, text: 'Photo verified' },
  self_declared: { Icon: null, text: 'Self-declared' },
  none: { Icon: ShieldQuestion, text: 'Not verified yet' },
  pending: { Icon: Clock, text: 'Checking' },
  needs_admin: { Icon: Clock, text: "We're checking it" },
  rejected: { Icon: ShieldQuestion, text: 'Try again' },
}
function ProofPill({ proof, onDark }) {
  const p = PROOF[proof] ?? PROOF.self_declared
  const verified = proof === 'verified'
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-[15px] font-medium',
        verified ? (onDark ? 'bg-white text-[#1269C1]' : 'bg-[#1269C1] text-white') : onDark ? 'bg-white/20 text-white' : 'bg-neutral-100 text-neutral-800',
      )}
    >
      {p.Icon && <p.Icon className="size-4" aria-hidden />}
      {p.text}
    </span>
  )
}

// ---------- Sections ----------
function SectionTitle({ children, action }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-[26px] font-medium tracking-tight text-neutral-950">{children}</h2>
      {action}
    </div>
  )
}

function IntroSection({ intro, self, introSlot }) {
  const ready = intro?.status === 'ready' && intro.playback
  return (
    <section className={cn(CARD, 'space-y-4')}>
      <SectionTitle>Say hi</SectionTitle>
      {introSlot ?? (ready ? (
        <IntroPlayer playback={intro.playback} />
      ) : (
        <div className="grid aspect-[9/16] w-full place-items-center rounded-inner bg-neutral-100 px-6 text-center text-[18px] font-medium text-neutral-700">
          {self ? 'Record a 10–20 second hello' : 'No intro video yet'}
        </div>
      ))}
    </section>
  )
}

function AboutSection({ attributes, self }) {
  if (attributes.length === 0) {
    return self ? (
      <section className={cn(CARD, 'space-y-4')}>
        <SectionTitle>About me</SectionTitle>
        <p className="text-[18px] text-neutral-700">Add your height and sizes so brands know your fit.</p>
      </section>
    ) : null
  }
  return (
    <section className={cn(CARD, 'space-y-4')}>
      <SectionTitle>About me</SectionTitle>
      <ul className="flex flex-wrap gap-3">
        {attributes.map((a) => (
          <li key={a.key} className="inline-flex items-center gap-2 rounded-full bg-neutral-100 px-4 py-2 text-[17px] font-medium text-neutral-900">
            {chipText(a)}
            {self && <VisIcon visibility={a.visibility} />}
          </li>
        ))}
      </ul>
    </section>
  )
}

function OwnedSection({ items, self, ownedAction }) {
  return (
    <section className={cn(CARD, 'space-y-4')}>
      <SectionTitle action={ownedAction}>Things I own</SectionTitle>
      {items.length === 0 ? (
        <p className="text-[18px] text-neutral-700">{self ? 'Add what you own to match with jobs.' : 'Nothing listed yet.'}</p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
          {items.map((o) => (
            <li key={o.id} className={cn('flex min-w-0 gap-4 rounded-inner p-4 ring-1', o.pinned ? 'bg-[#1269C1]/[0.05] ring-[#1269C1]/40' : 'bg-white ring-neutral-200/70')}>
              <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-thumb bg-neutral-100">
                {o.product?.image_url ? <img src={o.product.image_url} alt="" className="size-full object-cover" /> : <Package className="size-8 text-neutral-400" aria-hidden />}
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <p className="line-clamp-2 break-words text-[17px] font-medium leading-snug text-neutral-950">{o.product?.title ?? o.item_label}</p>
                <p className="text-[16px] text-neutral-700">{[o.variant_label, ownedFor(o.owned_since) && `Owned ${ownedFor(o.owned_since)}`].filter(Boolean).join(' · ') || o.product?.brand?.name || ''}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <ProofPill proof={o.proof} />
                  {self && <VisIcon visibility={o.visibility} />}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

// Hover (or tap) to play; HLS through hls.js outside Safari.
function AnswerTile({ a }) {
  const ref = useRef(null)
  const [playing, setPlaying] = useState(false)
  const hlsRef = useRef(null)
  useEffect(() => () => hlsRef.current?.destroy(), [])
  const start = async () => {
    const el = ref.current
    if (!el || !a.video) return
    if (!el.src && !hlsRef.current) {
      if (a.video.kind === 'hls' && !el.canPlayType('application/vnd.apple.mpegurl')) {
        const { default: Hls } = await import('hls.js')
        if (Hls.isSupported()) {
          hlsRef.current = new Hls()
          hlsRef.current.loadSource(a.video.url)
          hlsRef.current.attachMedia(el)
        } else el.src = a.video.url
      } else el.src = a.video.url
    }
    el.play().then(() => setPlaying(true)).catch(() => {})
  }
  const stop = () => {
    ref.current?.pause()
    setPlaying(false)
  }
  return (
    <li className="space-y-3">
      <button
        type="button"
        onMouseEnter={start}
        onMouseLeave={stop}
        onClick={() => (playing ? stop() : start())}
        aria-label={a.question ? `Play answer: ${a.question}` : 'Play answer'}
        className="relative block aspect-[9/16] w-full overflow-hidden rounded-inner bg-neutral-900"
      >
        {a.poster && <img src={a.poster} alt="" className={cn('absolute inset-0 size-full object-cover transition-opacity', playing && 'opacity-0')} />}
        {a.video && <video ref={ref} muted playsInline loop preload="none" className="absolute inset-0 size-full object-cover" />}
        {!playing && a.video && (
          <span className="absolute inset-0 grid place-items-center">
            <span className="grid size-14 place-items-center rounded-full bg-white/90 shadow">
              <Play className="size-6 translate-x-0.5 text-neutral-950" aria-hidden />
            </span>
          </span>
        )}
        {a.brand && (
          <span className="absolute left-3 top-3 inline-flex max-w-[85%] items-center gap-2 truncate rounded-full bg-black/55 px-3 py-1 text-[15px] font-medium text-white backdrop-blur">
            {a.brand.logo_url && <img src={a.brand.logo_url} alt="" className="size-5 rounded-full object-cover" />}
            {a.brand.name}
          </span>
        )}
      </button>
      <p className="line-clamp-3 text-[17px] font-medium leading-snug text-neutral-950">{a.question ?? a.product?.title}</p>
    </li>
  )
}

function AnswersSection({ answers, self }) {
  return (
    <section className={cn(CARD, 'space-y-4')}>
      <SectionTitle>Approved answers</SectionTitle>
      {answers.length === 0 ? (
        <p className="text-[18px] text-neutral-700">{self ? 'Your first approved answer shows up here.' : 'No approved answers yet.'}</p>
      ) : (
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6">
          {answers.map((a) => (
            <AnswerTile key={a.id} a={a} />
          ))}
        </ul>
      )}
    </section>
  )
}

// ---------- Page body ----------
export default function CreatorProfileView({ data, self = false, heroActions, introSlot, ownedAction }) {
  // Others only see the intro column when there's a video to play.
  const showIntro = self || !!introSlot || (data.profile.intro?.status === 'ready' && !!data.profile.intro.playback)
  return (
    <div className="space-y-4">
      <Hero data={data} actions={heroActions} />
      {data.fit && <FitCard fit={data.fit} />}
      <div className={cn('grid gap-4', showIntro && 'lg:grid-cols-[360px_minmax(0,1fr)]')}>
        {showIntro && (
          <div className="lg:sticky lg:top-4 lg:self-start">
            <IntroSection intro={data.profile.intro} self={self} introSlot={introSlot} />
          </div>
        )}
        <div className="min-w-0 space-y-4">
          <OwnedSection items={data.owned_items} self={self} ownedAction={ownedAction} />
          <AboutSection attributes={data.profile.attributes} self={self} />
        </div>
      </div>
      <AnswersSection answers={data.approved_answers} self={self} />
    </div>
  )
}

// What others see, worked out from the creator's own (self) response.
export function viewAs(data, as) {
  if (as === 'self') return data
  const canSee = (v) => v === 'public' || (as === 'brand' && v === 'brands_applied')
  const items = data.owned_items.filter((o) => canSee(o.visibility)).map((o) => ({ ...o, proof: o.proof === 'verified' ? 'verified' : 'self_declared', visibility: undefined }))
  return {
    ...data,
    viewer: as,
    profile: {
      ...data.profile,
      age_range: as === 'public' ? null : data.profile.age_range,
      attributes: data.profile.attributes.filter((a) => canSee(a.visibility)).map(({ key, value }) => ({ key, value })),
    },
    stats: { ...data.stats, owned_items: items.length, verified_items: items.filter((o) => o.proof === 'verified').length },
    owned_items: items,
  }
}
