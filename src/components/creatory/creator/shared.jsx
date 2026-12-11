// Creator-side helpers shared by onboarding, home, jobs, workspace and profile.
import { AnimatePresence, motion } from 'framer-motion'
import { AlertCircle, Check, CheckCircle2, Clock, GraduationCap, Hourglass, Mail, Megaphone, Package, Star, TrendingUp, Video, XCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { CATEGORIES, CONTENT_TYPES, PLATFORMS } from '@/lib/creatory/fixtures'
import { CONTENT_TYPE_LABELS, formatCompact, platformLabel } from '@/lib/creatory/format'
import { CreatorCard } from '../cards'
import { Avatar, Card, Chip, Field, inputClass, Pill, PlatformIcon } from '../ui'

export { CATEGORIES, CONTENT_TYPES, PLATFORMS }

export const MAX_NICHES = 3
export const BIO_MAX = 160
export const AVATAR_COLORS = ['#F472B6', '#FB923C', '#FBBF24', '#34D399', '#2DD4BF', '#22D3EE', '#60A5FA', '#6366F1', '#A78BFA', '#0A0A0A']

export const CONTENT_TYPE_ICONS = {
  ugc_video: Video,
  organic_post: TrendingUp,
  influencer_post: Megaphone,
  review: Star,
  unboxing: Package,
  tutorial: GraduationCap,
}

// Creator-facing copy for each content type (fixtures describe them from the brand side).
export const CONTENT_TYPE_CREATOR_COPY = {
  ugc_video: 'Videos brands run as ads on their own accounts.',
  organic_post: 'Posts that go live on your own channels.',
  influencer_post: 'Sponsored posts for your engaged audience.',
  review: 'Honest hands-on reviews of products you try.',
  unboxing: 'First-impression unboxings on camera.',
  tutorial: 'How-to videos that show a product in use.',
}

// ---------- Draft <-> creator record ----------
export const firstName = (name = '') => name.trim().split(/\s+/)[0] || 'there'

export function emptyDraft(name = '') {
  return { content_types: [], categories: [], platforms: [], name: name || '', handle: '', location: '', age: '', bio: '', avatar_color: AVATAR_COLORS[6] }
}

export function draftFromCreator(c) {
  if (!c) return emptyDraft()
  return {
    content_types: c.content_types ?? [],
    categories: c.categories ?? [],
    platforms: (c.platforms ?? []).map((p) => ({ platform: p.platform, handle: (p.handle ?? '').replace(/^@/, ''), followers: p.followers != null ? String(p.followers) : '' })),
    name: c.name ?? '',
    handle: c.handle ?? '',
    location: c.location ?? '',
    age: c.age != null ? String(c.age) : '',
    bio: c.bio ?? '',
    avatar_color: c.avatar_color ?? AVATAR_COLORS[6],
  }
}

// "12.5k" -> 12500, "1.2m" -> 1200000, "3,400" -> 3400. NaN when unreadable.
export function parseFollowers(value) {
  const raw = String(value ?? '').trim().toLowerCase().replace(/[,\s]/g, '')
  if (!raw) return NaN
  const m = raw.match(/^(\d+(?:\.\d+)?)([km]?)$/)
  if (!m) return NaN
  const mult = m[2] === 'k' ? 1e3 : m[2] === 'm' ? 1e6 : 1
  return Math.round(Number(m[1]) * mult)
}

const cleanHandle = (h) => String(h ?? '').trim().replace(/^@+/, '')

export function draftToPayload(d) {
  return {
    name: d.name.trim(),
    handle: cleanHandle(d.handle),
    location: d.location.trim(),
    age: Number(d.age),
    bio: d.bio.trim(),
    categories: d.categories,
    content_types: d.content_types,
    platforms: d.platforms.map((p) => ({ platform: p.platform, handle: `@${cleanHandle(p.handle)}`, followers: parseFollowers(p.followers) })),
    avatar_color: d.avatar_color,
  }
}

const HANDLE_RE = /^[a-z0-9._]{2,30}$/i

// Field errors for one onboarding step (0-3), or every step when step is null.
export function validateDraft(d, step = null) {
  const e = {}
  const on = (s) => step == null || step === s
  if (on(0) && d.content_types.length === 0) e.content_types = 'Pick at least one kind of video.'
  if (on(1)) {
    if (d.categories.length === 0) e.categories = 'Pick at least one niche.'
    if (d.categories.length > MAX_NICHES) e.categories = `Pick up to ${MAX_NICHES} niches.`
  }
  if (on(2)) {
    if (d.platforms.length === 0) e.platforms = 'Add at least one platform you post on.'
    for (const p of d.platforms) {
      if (!HANDLE_RE.test(cleanHandle(p.handle))) e[`platforms.${p.platform}.handle`] = 'Use 2–30 letters, numbers, dots or underscores.'
      const f = parseFollowers(p.followers)
      if (Number.isNaN(f) || f < 0) e[`platforms.${p.platform}.followers`] = 'Enter a number, like 12500 or 12.5k.'
    }
  }
  if (on(3)) {
    if (d.name.trim().length < 2) e.name = 'Add the name brands will see.'
    if (!HANDLE_RE.test(cleanHandle(d.handle))) e.handle = 'Use 2–30 letters, numbers, dots or underscores.'
    if (!d.location.trim()) e.location = 'Add your city so brands can match you to local campaigns.'
    const age = Number(d.age)
    if (!d.age || !Number.isInteger(age) || age < 13 || age > 99) e.age = 'Enter your age as a number.'
    if (d.bio.length > BIO_MAX) e.bio = `Keep it under ${BIO_MAX} characters.`
  }
  return e
}

export const totalFollowers = (platforms = []) => platforms.reduce((n, p) => n + (Number.isNaN(parseFollowers(p.followers)) ? 0 : parseFollowers(p.followers)), 0)

// ---------- Pickers ----------
export function NichePicker({ value, onChange, size = 'lg' }) {
  const full = value.length >= MAX_NICHES
  const toggle = (c) => onChange(value.includes(c) ? value.filter((x) => x !== c) : full ? value : [...value, c])
  return (
    <div className="flex flex-wrap gap-2">
      {CATEGORIES.map((c) => {
        const selected = value.includes(c)
        return (
          <Chip
            key={c}
            selected={selected}
            onClick={() => toggle(c)}
            disabled={!selected && full}
            icon={selected ? Check : undefined}
            className={cn(size === 'lg' && 'h-10 rounded-xl px-4 text-sm', !selected && full && 'cursor-not-allowed opacity-40 hover:border-zinc-200')}
          >
            {c}
          </Chip>
        )
      })}
    </div>
  )
}

export function ContentTypeChips({ value, onChange }) {
  const toggle = (v) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v])
  return (
    <div className="flex flex-wrap gap-2">
      {CONTENT_TYPES.map((t) => (
        <Chip key={t.value} selected={value.includes(t.value)} icon={CONTENT_TYPE_ICONS[t.value]} onClick={() => toggle(t.value)}>
          {t.label}
        </Chip>
      ))}
    </div>
  )
}

export function ColorPicker({ value, onChange, name }) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Avatar name={name || 'You'} color={value} size={56} />
      <div role="radiogroup" aria-label="Avatar color" className="flex flex-wrap gap-2">
        {AVATAR_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={value === c}
            aria-label={`Color ${c}`}
            onClick={() => onChange(c)}
            className={cn('grid size-8 place-items-center rounded-full ring-offset-2 transition hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500', value === c && 'ring-2 ring-neutral-950')}
            style={{ background: c }}
          >
            {value === c && <Check className="size-4 text-white" aria-hidden />}
          </button>
        ))}
      </div>
    </div>
  )
}

// Toggle tiles for each platform, then a handle + follower row per selected platform.
export function PlatformEditor({ value, onChange, errors = {}, compact = false }) {
  const selected = new Set(value.map((p) => p.platform))
  const toggle = (platform) =>
    onChange(selected.has(platform) ? value.filter((p) => p.platform !== platform) : [...value, { platform, handle: '', followers: '' }])
  const update = (platform, patch) => onChange(value.map((p) => (p.platform === platform ? { ...p, ...patch } : p)))
  return (
    <div className="space-y-4">
      <div className={cn('grid gap-2', compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3')}>
        {PLATFORMS.map((p) => {
          const on = selected.has(p)
          return (
            <button
              key={p}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(p)}
              className={cn(
                'flex items-center gap-2.5 rounded-[14px] border text-left font-semibold transition-all',
                compact ? 'h-11 px-3 text-sm' : 'h-14 px-4 text-[15px]',
                on ? 'border-transparent bg-gradient-to-br from-blue-500 to-blue-600 text-white shadow-md shadow-blue-500/20' : 'border-zinc-200 bg-white text-neutral-900 hover:border-zinc-400',
              )}
            >
              <PlatformIcon platform={p} size={compact ? 22 : 26} className={on ? 'ring-white/40' : ''} />
              <span className="flex-1 truncate">{platformLabel(p)}</span>
              {on && <Check className="size-4" aria-hidden />}
            </button>
          )
        })}
      </div>
      <AnimatePresence initial={false}>
        {value.map((p) => (
          <motion.div key={p.platform} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.22 }} className="overflow-hidden">
            <div className="flex flex-col gap-3 rounded-[14px] border border-zinc-200 bg-white p-3 sm:flex-row sm:items-start">
              <div className="flex items-center gap-2 pt-0 sm:w-32 sm:pt-2.5">
                <PlatformIcon platform={p.platform} size={22} />
                <span className="text-sm font-semibold">{platformLabel(p.platform)}</span>
              </div>
              <Field label={`${platformLabel(p.platform)} handle`} error={errors[`platforms.${p.platform}.handle`]} className="flex-1 [&>label]:sr-only">
                {(props) => (
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-neutral-400">@</span>
                    <input {...props} value={p.handle} onChange={(e) => update(p.platform, { handle: e.target.value.replace(/^@+/, '') })} placeholder="yourhandle" autoComplete="off" className={cn(inputClass, 'pl-8')} />
                  </div>
                )}
              </Field>
              <Field label={`${platformLabel(p.platform)} followers`} error={errors[`platforms.${p.platform}.followers`]} className="sm:w-40 [&>label]:sr-only">
                {(props) => (
                  <div className="relative">
                    <input {...props} value={p.followers} onChange={(e) => update(p.platform, { followers: e.target.value })} placeholder="Followers" inputMode="decimal" className={cn(inputClass, 'pr-12')} />
                    {!Number.isNaN(parseFollowers(p.followers)) && (
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-neutral-400">{formatCompact(parseFollowers(p.followers))}</span>
                    )}
                  </div>
                )}
              </Field>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

// ---------- Profile preview (discover card + details, like the brand's creator deck) ----------
export function previewCreator(draft, base) {
  const seed = base?.id ?? (cleanHandle(draft.handle) || 'preview')
  return {
    stats: { views: 0, engagement_rate: 0, posts: 0, approved: 0, rejected: 0 },
    rating: { score: 0, count: 0 },
    is_verified: false,
    last_active_at: new Date().toISOString(),
    ...base,
    id: seed,
    videos: base?.videos?.length ? base.videos : [0, 1, 2].map((i) => ({ id: `${seed}_v${i}`, title: '' })),
    name: draft.name.trim() || 'Your name',
    location: draft.location.trim() || 'Your city',
    age: draft.age || '—',
    avatar_color: draft.avatar_color,
    categories: draft.categories,
    platforms: draft.platforms.map((p) => ({ platform: p.platform, handle: `@${cleanHandle(p.handle)}`, followers: parseFollowers(p.followers) || 0 })),
    bio: draft.bio,
  }
}

export function ProfilePreview({ draft, base, className }) {
  const creator = previewCreator(draft, base)
  return (
    <div className={cn('space-y-3', className)}>
      <CreatorCard creator={creator} />
      <Card className="space-y-4 p-4">
        <div>
          <p className="text-sm font-semibold text-neutral-950">
            {draft.handle ? `@${cleanHandle(draft.handle)}` : '@yourhandle'}
            <span className="ml-2 font-normal text-neutral-500">{formatCompact(totalFollowers(draft.platforms))} followers</span>
          </p>
          <p className={cn('mt-1 text-sm', draft.bio ? 'text-neutral-700' : 'italic text-neutral-400')}>{draft.bio || 'Your bio shows here.'}</p>
        </div>
        {draft.platforms.length > 0 && (
          <ul className="space-y-1.5">
            {draft.platforms.map((p) => (
              <li key={p.platform} className="flex items-center gap-2 text-sm">
                <PlatformIcon platform={p.platform} size={18} />
                <span className="flex-1 truncate text-neutral-700">@{cleanHandle(p.handle) || 'handle'}</span>
                <span className="font-semibold tabular-nums">{Number.isNaN(parseFollowers(p.followers)) ? '—' : formatCompact(parseFollowers(p.followers))}</span>
              </li>
            ))}
          </ul>
        )}
        {(draft.categories.length > 0 || draft.content_types.length > 0) && (
          <div className="flex flex-wrap gap-1.5">
            {draft.categories.map((c) => (
              <Pill key={c} tone="blue">
                {c}
              </Pill>
            ))}
            {draft.content_types.map((t) => (
              <Pill key={t}>{CONTENT_TYPE_LABELS[t] ?? t}</Pill>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}

// ---------- Job status helpers ----------
export const APPLICATION_STATUS = {
  accepted: { label: 'Active', tone: 'green', icon: CheckCircle2 },
  applied: { label: 'Applied', tone: 'blue', icon: Hourglass },
  invited: { label: 'Invited', tone: 'purple', icon: Mail },
  rejected: { label: 'Declined', tone: 'neutral', icon: XCircle },
  completed: { label: 'Completed', tone: 'dark', icon: Check },
}

export const SUBMISSION_STATUS = {
  in_review: { label: 'In review', tone: 'orange', icon: Clock },
  approved: { label: 'Approved', tone: 'green', icon: CheckCircle2 },
  changes_requested: { label: 'Changes requested', tone: 'red', icon: AlertCircle },
}

export function SubmissionPill({ status, className }) {
  const s = SUBMISSION_STATUS[status]
  if (!s) return null
  return (
    <Pill tone={s.tone} icon={s.icon} className={className}>
      {s.label}
    </Pill>
  )
}

export function StagePill({ stage, className }) {
  const s = APPLICATION_STATUS[stage] ?? APPLICATION_STATUS.applied
  return (
    <Pill tone={s.tone} icon={s.icon} className={className}>
      {s.label}
    </Pill>
  )
}

export const subsFor = (subs = [], campaignId) => subs.filter((s) => s.campaign_id === campaignId).sort((a, b) => b.created_at.localeCompare(a.created_at))

export function deliverableProgress(campaign, subs = []) {
  const total = (campaign?.deliverables ?? []).reduce((n, d) => n + (d.count || 0), 0)
  const approved = subs.filter((s) => s.status === 'approved').length
  return { total, approved, done: total > 0 && approved >= total }
}

// Stage of a job from the creator's point of view: invited | applied | accepted | completed | rejected.
export function jobStage(application, subs = []) {
  if (!application) return null
  if (application.status !== 'accepted') return application.status
  const campaign = application.campaign
  if (campaign?.status === 'completed' || deliverableProgress(campaign, subs).done) return 'completed'
  return 'accepted'
}
