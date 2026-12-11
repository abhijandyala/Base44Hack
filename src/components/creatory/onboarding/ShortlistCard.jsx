// One creator in the onboarding shortlist deck: story-style video on the left, profile details on
// the right (stats, accounts, categories, audience, experiences, reviews) and a sticky Invite / skip bar.
import { useQuery } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import {
  BadgeCheck,
  Briefcase,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Crown,
  Dumbbell,
  Flame,
  Gamepad2,
  Gem,
  House,
  Landmark,
  Mountain,
  PawPrint,
  Plane,
  Shirt,
  Smartphone,
  Sparkles,
  Sprout,
  Star,
  UtensilsCrossed,
  X,
} from 'lucide-react'
import { useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { CONTENT_TYPE_LABELS, formatCompact, formatPercent, gradientFor, platformLabel } from '@/lib/creatory/format'
import { Avatar, BrandLogo, Button, PlatformIcon, Skeleton, VideoThumb } from '../ui'

const CATEGORY_ICONS = {
  Beauty: Sparkles,
  Fashion: Shirt,
  Fitness: Dumbbell,
  'Food & Drink': UtensilsCrossed,
  Tech: Cpu,
  Gaming: Gamepad2,
  Travel: Plane,
  Home: House,
  Pets: PawPrint,
  Finance: Landmark,
  Apps: Smartphone,
  Outdoors: Mountain,
}
const TIERS = {
  top: { icon: Crown, label: 'Top creator', cls: 'text-amber-500' },
  pro: { icon: Gem, label: 'Pro creator', cls: 'text-violet-500' },
  rising: { icon: Flame, label: 'Rising creator', cls: 'text-orange-500' },
  new: { icon: Sprout, label: 'New creator', cls: 'text-green-500' },
}
export const flag = (code = '') => (code.length === 2 ? String.fromCodePoint(...[...code.toUpperCase()].map((c) => 127397 + c.charCodeAt(0))) : '')
const COUNTRY_OF = (location = '') => (/,\s*[A-Z]{2}$/.test(location) ? 'US' : '')

// ---------- Story player ----------
const CLIP_MS = 5000
function StoryPlayer({ creator }) {
  const videos = creator.videos.length ? creator.videos : [{ id: `${creator.id}_x`, title: '', views: 0 }]
  const [active, setActive] = useState(0)
  const v = videos[active]
  return (
    <div className="relative h-[420px] overflow-hidden bg-black sm:h-[520px] lg:h-full">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div key={v.id} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}>
          <VideoThumb seed={v.id} aspect="auto" views={v.views} className="h-full rounded-none" />
        </motion.div>
      </AnimatePresence>
      {v.title && (
        <motion.p
          key={`cap-${v.id}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
          className="pointer-events-none absolute inset-x-6 top-[22%] text-center text-[22px] font-extrabold uppercase leading-tight text-white [text-shadow:0_2px_8px_rgba(0,0,0,0.55)]"
        >
          {v.title}
        </motion.p>
      )}
      <div className="absolute inset-x-3 top-3 flex gap-1.5" aria-hidden>
        {videos.map((x, i) => (
          <span key={x.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/40">
            {i < active && <span className="block h-full w-full bg-white" />}
            {i === active && (
              <motion.span
                key={`${x.id}-bar`}
                className="block h-full bg-white"
                initial={{ width: '0%' }}
                animate={{ width: '100%' }}
                transition={{ duration: CLIP_MS / 1000, ease: 'linear' }}
                onAnimationComplete={() => setActive((a) => (a + 1) % videos.length)}
              />
            )}
          </span>
        ))}
      </div>
      {videos.length > 1 && (
        <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5" role="group" aria-label="Sample videos">
          {videos.map((x, i) => (
            <button
              key={x.id}
              type="button"
              aria-label={`Play video ${i + 1}${x.title ? `: ${x.title}` : ''}`}
              aria-pressed={i === active}
              onClick={() => setActive(i)}
              className={cn(
                'h-[52px] w-9 rounded-md border-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400',
                i === active ? 'border-white' : 'border-transparent opacity-75 hover:opacity-100',
              )}
              style={{ background: gradientFor(x.id) }}
            />
          ))}
        </div>
      )}
    </div>
  )
}

// ---------- Detail sections ----------
function Section({ title, meta, children, right }) {
  return (
    <section className="mt-6">
      <div className="mb-2.5 flex items-center gap-2">
        <h3 className="text-[15px] font-bold text-neutral-950">{title}</h3>
        {meta != null && <span className="text-sm text-neutral-400">{meta}</span>}
        {right && <div className="ml-auto">{right}</div>}
      </div>
      {children}
    </section>
  )
}

function Audience({ creator }) {
  const a = creator.audience ?? { female: 50, male: 50, countries: [] }
  const unknown = Math.max(0, 100 - a.female - a.male)
  const source = platformLabel(creator.platforms[0]?.platform ?? 'tiktok')
  return (
    <Section title="Audience" meta={`From ${source}`}>
      <div className="grid gap-5 rounded-xl border border-zinc-200 p-4 sm:grid-cols-2">
        <div>
          <p className="text-[13px] text-neutral-500">Gender</p>
          <div className="mt-2 flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={`Female ${a.female}%, male ${a.male}%`}>
            <motion.span className="h-full rounded-l-full bg-blue-500" initial={{ width: 0 }} animate={{ width: `${a.female}%` }} transition={{ duration: 0.6 }} />
            <motion.span className="h-full bg-green-500" initial={{ width: 0 }} animate={{ width: `${a.male}%` }} transition={{ duration: 0.6, delay: 0.1 }} />
            {unknown > 0 && <span className="h-full rounded-r-full bg-red-500" style={{ width: `${unknown}%` }} />}
          </div>
          <p className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-neutral-600">
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-blue-500" aria-hidden /> Female <b className="text-neutral-950">{a.female}%</b>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-green-500" aria-hidden /> Male <b className="text-neutral-950">{a.male}%</b>
            </span>
            {unknown > 0 && (
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-red-500" aria-hidden /> Unknown <b className="text-neutral-950">{unknown}%</b>
              </span>
            )}
          </p>
        </div>
        <div>
          <p className="text-[13px] text-neutral-500">Country</p>
          <ul className="mt-2 space-y-2">
            {a.countries.slice(0, 3).map((c) => (
              <li key={c.code} className="flex items-center gap-2 text-[13px]">
                <span aria-hidden>{flag(c.code)}</span>
                <span className="w-6 font-medium text-neutral-800">{c.code}</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-100">
                  <motion.span className="block h-full rounded-full bg-blue-500" initial={{ width: 0 }} animate={{ width: `${c.share}%` }} transition={{ duration: 0.6 }} />
                </span>
                <b className="w-9 text-right text-neutral-950">{c.share}%</b>
              </li>
            ))}
            {!a.countries.length && <li className="text-[13px] text-neutral-400">No country data yet.</li>}
          </ul>
        </div>
      </div>
    </Section>
  )
}

function Experiences({ history, loading }) {
  if (loading) return <Skeleton className="mt-6 h-32" />
  if (!history.length) {
    return (
      <div className="mt-8 flex flex-col items-center py-6 text-center">
        <span className="grid size-10 place-items-center rounded-full border border-zinc-200 bg-white text-neutral-500 shadow-sm">
          <Briefcase className="size-4" aria-hidden />
        </span>
        <p className="mt-3 text-[15px] font-semibold text-neutral-950">No campaigns yet</p>
        <p className="mt-0.5 text-sm text-neutral-500">Their Creatory campaign results will show up here.</p>
      </div>
    )
  }
  return (
    <Section title="Experiences" meta={history.length}>
      <ul className="divide-y divide-zinc-100">
        {history.map((c) => {
          const posts = (c.deliverables ?? []).reduce((s, d) => s + d.count, 0)
          return (
            <li key={c.id} className="flex items-center gap-3 py-3">
              <BrandLogo brand={c.brand} size={40} className="rounded-[10px]" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-neutral-950">{c.brand?.name ?? 'Brand'}</p>
                <div className="mt-1 flex items-center gap-1.5">
                  <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[11px] font-semibold text-neutral-600">{CONTENT_TYPE_LABELS[c.content_type] ?? 'UGC'}</span>
                  {c.platforms?.map((p) => (
                    <PlatformIcon key={p} platform={p} size={16} className="ring-0" />
                  ))}
                </div>
              </div>
              <div className="hidden text-right sm:block">
                <p className="text-sm font-bold text-neutral-950">{posts}</p>
                <p className="text-[11px] text-neutral-500">posts</p>
              </div>
              <div className="max-w-[40%] text-right">
                <p className="truncate text-sm font-bold text-neutral-950">{c.title}</p>
                <p className="text-[11px] text-neutral-500">campaign</p>
              </div>
            </li>
          )
        })}
      </ul>
    </Section>
  )
}

function Reviews({ creator, history }) {
  const scroller = useRef(null)
  if (!creator.rating?.count) return null
  const cards = history.length
    ? history.map((c) => ({
        id: c.id,
        brand: c.brand,
        score: creator.rating.score,
      }))
    : [{ id: 'avg', brand: null, score: creator.rating.score }]
  const scroll = (dir) => scroller.current?.scrollBy({ left: dir * 260, behavior: 'smooth' })
  return (
    <Section
      title="Reviews"
      meta={creator.rating.count}
      right={
        cards.length > 2 && (
          <div className="flex gap-1">
            <button type="button" aria-label="Previous reviews" onClick={() => scroll(-1)} className="grid size-7 place-items-center rounded-full border border-zinc-200 hover:bg-zinc-50">
              <ChevronLeft className="size-4" aria-hidden />
            </button>
            <button type="button" aria-label="Next reviews" onClick={() => scroll(1)} className="grid size-7 place-items-center rounded-full border border-zinc-200 hover:bg-zinc-50">
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </div>
        )
      }
    >
      <div ref={scroller} className="flex snap-x gap-2 overflow-x-auto pb-1">
        {cards.map((r) => (
          <div key={r.id} className="flex min-w-[240px] snap-start items-center gap-2.5 rounded-xl border border-zinc-200 p-3">
            {r.brand ? (
              <BrandLogo brand={r.brand} size={28} className="rounded-md" />
            ) : (
              <span className="grid size-7 place-items-center rounded-md bg-amber-50 text-amber-500">
                <Star className="size-4 fill-current" aria-hidden />
              </span>
            )}
            <span className="flex-1 truncate text-sm font-semibold text-neutral-900">{r.brand?.name ?? `Average of ${creator.rating.count} reviews`}</span>
            <span className="flex items-center gap-1 text-sm font-bold">
              <Star className="size-3.5 fill-amber-400 text-amber-400" aria-hidden /> {r.score.toFixed(1)}
            </span>
          </div>
        ))}
      </div>
    </Section>
  )
}

// ---------- Card ----------
export function ShortlistCard({ creator, onInvite, onSkip, inviting }) {
  const [accountsOpen, setAccountsOpen] = useState(false)
  const detail = useQuery({
    queryKey: ['creator', creator.id],
    queryFn: () => api.getCreator({ creator_id: creator.id }),
  })
  const history = detail.data?.history ?? []
  const tier = TIERS[creator.tier]
  const country = COUNTRY_OF(creator.location)
  const cats = creator.categories
  const stats = [
    ['Views', formatCompact(creator.stats.views)],
    ['Posts', formatCompact(creator.stats.posts)],
    ['Eng.', formatPercent(creator.stats.engagement_rate)],
    ['Approved', creator.stats.approved],
  ]
  return (
    <article
      className="grid overflow-hidden rounded-[20px] bg-white shadow-[0_20px_60px_-20px_rgba(0,0,0,0.25),0_2px_8px_rgba(0,0,0,0.06)] lg:h-[min(660px,calc(100vh-48px))] lg:grid-cols-[minmax(0,38%)_minmax(0,1fr)]"
      aria-label={`${creator.name}'s profile`}
    >
      <StoryPlayer creator={creator} />
      <div className="flex min-h-0 flex-col">
        <div className="min-h-0 flex-1 px-5 pb-4 pt-6 sm:px-8 lg:overflow-y-auto">
          {/* Header */}
          <div className="flex flex-wrap items-start gap-4">
            <Avatar name={creator.name} color={creator.avatar_color} size={60} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h2 className="truncate text-[19px] font-bold text-neutral-950">{creator.name}</h2>
                {tier && (
                  <span title={tier.label} className={tier.cls}>
                    <tier.icon className="size-4 fill-current" aria-label={tier.label} />
                  </span>
                )}
                {creator.is_verified && <BadgeCheck className="size-[18px] text-green-500" aria-label="Verified" />}
              </div>
              <p className="mt-0.5 text-sm text-neutral-500">
                {country && (
                  <span className="mr-1" aria-hidden>
                    {flag(country)}
                  </span>
                )}
                {creator.location} · {creator.age}
              </p>
            </div>
            <div className="text-right">
              {creator.rating?.count > 0 && (
                <p className="flex items-center justify-end gap-1 text-sm font-bold text-neutral-950">
                  <Star className="size-4 fill-amber-400 text-amber-400" aria-hidden /> {creator.rating.score.toFixed(1)} <span className="font-normal text-neutral-400">({creator.rating.count})</span>
                </p>
              )}
              <p className="mt-0.5 text-xs text-neutral-500">
                {creator.stats.approved} approved · {creator.stats.rejected} rejected
              </p>
            </div>
          </div>

          {/* Stats strip */}
          <dl className="mt-5 grid grid-cols-2 gap-y-3 rounded-xl border border-zinc-200 py-3 sm:grid-cols-4 sm:divide-x sm:divide-zinc-100">
            {stats.map(([l, v]) => (
              <div key={l} className="text-center">
                <dt className="text-[13px] text-neutral-500">{l}</dt>
                <dd className="mt-0.5 text-[20px] font-bold tabular-nums text-neutral-950">{v}</dd>
              </div>
            ))}
          </dl>

          {/* Accounts + categories */}
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
            <button type="button" aria-expanded={accountsOpen} onClick={() => setAccountsOpen((o) => !o)} className="flex items-center gap-2 rounded-lg py-1 text-sm font-medium text-neutral-800 hover:text-neutral-950">
              <span className="flex -space-x-1.5">
                {creator.platforms.map((p) => (
                  <PlatformIcon key={p.platform} platform={p.platform} size={22} />
                ))}
              </span>
              {creator.platforms.length} {creator.platforms.length === 1 ? 'account' : 'accounts'}
              <ChevronDown className={cn('size-4 text-neutral-400 transition-transform', accountsOpen && 'rotate-180')} aria-hidden />
            </button>
            {cats.slice(0, 3).map((c) => {
              const Icon = CATEGORY_ICONS[c] ?? Sparkles
              return (
                <span key={c} className="flex items-center gap-1.5 text-sm text-neutral-700">
                  <Icon className="size-4 text-neutral-500" aria-hidden /> {c}
                </span>
              )
            })}
            {cats.length > 3 && <span className="text-sm font-medium text-neutral-500">+{cats.length - 3}</span>}
          </div>
          <AnimatePresence initial={false}>
            {accountsOpen && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <ul className="mt-2 space-y-1.5 rounded-xl bg-zinc-50 p-3">
                  {creator.platforms.map((p) => (
                    <li key={p.platform} className="flex items-center gap-2 text-sm">
                      <PlatformIcon platform={p.platform} size={18} className="ring-0" />
                      <span className="font-medium text-neutral-900">{p.handle}</span>
                      <span className="ml-auto text-neutral-500">{formatCompact(p.followers)} followers</span>
                    </li>
                  ))}
                </ul>
              </motion.div>
            )}
          </AnimatePresence>

          <Audience creator={creator} />
          <Experiences history={history} loading={detail.isLoading} />
          <Reviews creator={creator} history={history} />
        </div>

        {/* Sticky action bar */}
        <div className="sticky bottom-0 z-10 flex gap-2 border-t border-zinc-100 bg-white/95 px-5 py-4 backdrop-blur sm:px-8">
          <Button className="h-11 flex-1 bg-gradient-to-b from-[#4A86F7] to-[#3B7BF6] text-[15px] shadow-md shadow-blue-500/20" onClick={onInvite} loading={inviting} aria-keyshortcuts="ArrowRight">
            Invite
          </Button>
          <button
            type="button"
            onClick={onSkip}
            disabled={inviting}
            aria-label={`Skip ${creator.name}`}
            aria-keyshortcuts="ArrowLeft"
            className="grid size-11 place-items-center rounded-[10px] border border-zinc-200 bg-white text-neutral-700 transition hover:bg-zinc-50 active:scale-95 disabled:opacity-50"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
      </div>
    </article>
  )
}

export function ShortlistCardSkeleton({ name }) {
  return (
    <div className="grid overflow-hidden rounded-[20px] bg-white shadow-xl lg:h-[min(660px,calc(100vh-48px))] lg:grid-cols-[minmax(0,38%)_minmax(0,1fr)]" aria-busy="true" aria-label="Loading creator">
      <div className="h-[420px] bg-zinc-200 sm:h-[520px] lg:h-full" />
      <div className="space-y-5 p-8">
        <div className="flex items-center gap-4">
          <span className="size-[60px] rounded-full bg-zinc-100" />
          {name ? <span className="text-[19px] font-bold text-neutral-950">{name}</span> : <Skeleton className="h-5 w-40" />}
        </div>
        <Skeleton className="h-[76px]" />
        <div className="flex gap-3">
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-6 w-24" />
          <Skeleton className="h-6 w-24" />
        </div>
        <p className="pt-2 text-[15px] font-bold text-neutral-950">Experiences</p>
        <Skeleton className="h-48" />
      </div>
    </div>
  )
}
