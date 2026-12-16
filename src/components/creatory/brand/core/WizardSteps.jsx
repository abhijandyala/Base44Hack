// The six step forms of the New Campaign wizard. Each gets { draft, update, errors, brand, goTo }.
import { AnimatePresence, motion } from 'framer-motion'
import { CalendarDays, Check, CircleAlert, Film, GraduationCap, Info, Megaphone, Minus, Package, Pencil, Plus, Share2, Star, Trash2, Trophy, Video } from 'lucide-react'
import { cn } from '@/lib/utils'
import { CATEGORIES, CONTENT_TYPES } from '@/lib/creatory/fixtures'
import { bonusLabel, CONTENT_TYPE_LABELS, formatCompact, formatDate, formatMoney, platformLabel, rateLabel } from '@/lib/creatory/format'
import { BrandLogo, Button, Chip, Counter, CoverImage, inputClass, OptionCard, PlatformIcon, SegmentedControl, Switch } from '@/components/creatory/ui'
import { AGE_OPTIONS, ALL_PLATFORMS, FOLLOWER_PRESETS, LOCATIONS, previewCampaign, STEPS, stepSummary, totalVideos, typeLabel } from './wizard-model'

const TYPE_ICONS = { ugc_video: Video, organic_post: Share2, influencer_post: Megaphone, review: Star, unboxing: Package, tutorial: GraduationCap }

// ---------- small shared pieces ----------
function Label({ htmlFor, children, required, info, as: Tag = 'label', id }) {
  return (
    <Tag htmlFor={Tag === 'label' ? htmlFor : undefined} id={id} className="flex items-center gap-1.5 text-lg font-medium tracking-tight text-neutral-950">
      {children}
      {required && <span className="text-red-500" aria-hidden>*</span>}
      {info && (
        <span title={info} className="text-neutral-400">
          <Info className="size-4" aria-label={info} />
        </span>
      )}
    </Tag>
  )
}

function FieldError({ id, children }) {
  return (
    <AnimatePresence initial={false}>
      {children && (
        <motion.p id={id} role="alert" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="flex items-center gap-1 overflow-hidden pt-1.5 text-xs font-medium text-red-600">
          <CircleAlert className="size-3.5 shrink-0" aria-hidden />
          {children}
        </motion.p>
      )}
    </AnimatePresence>
  )
}

const invalid = (err) => (err ? { 'aria-invalid': true } : {})

// Flat option tile inside the wizard panel: no border/shadow, black when selected.
const optionClass = (on) => (on ? 'bg-none bg-neutral-950 shadow-none' : 'border-transparent bg-neutral-900/[0.03] backdrop-blur-none hover:border-transparent hover:bg-neutral-900/[0.06] hover:shadow-none')

// Plain icon (no container).
function IconTile({ icon: Icon }) {
  return (
    <Icon className="size-6 shrink-0 text-neutral-900" strokeWidth={1.7} aria-hidden />
  )
}

function Block({ children, className }) {
  return <section className={cn('space-y-3', className)}>{children}</section>
}

// ---------- 1. Basics ----------
export function StepBasics({ draft, update, errors }) {
  return (
    <div className="space-y-9">
      <Block>
        <Label htmlFor="wiz-title" required info="Creators see this name first on the marketplace.">
          Campaign name
        </Label>
        <input
          id="wiz-title"
          value={draft.title}
          maxLength={80}
          onChange={(e) => update({ title: e.target.value })}
          placeholder="e.g. Spring trail pack review"
          className={inputClass}
          aria-describedby={errors.title ? 'wiz-title-err' : undefined}
          {...invalid(errors.title)}
        />
        <div className="flex justify-between">
          <FieldError id="wiz-title-err">{errors.title}</FieldError>
          <span className="ml-auto pt-1.5 text-xs text-neutral-400">{draft.title.length}/80</span>
        </div>
      </Block>

      <Block>
        <Label as="h3" id="wiz-type-label" required info="Sets what creators deliver and how your listing is tagged.">
          Campaign type
        </Label>
        <div id="wiz-content_type" tabIndex={-1} role="group" aria-labelledby="wiz-type-label" className="grid gap-3 outline-none sm:grid-cols-2">
          {CONTENT_TYPES.map((t) => (
            <OptionCard key={t.value} icon={TYPE_ICONS[t.value]} title={t.label} description={t.description} selected={draft.content_type === t.value} onClick={() => update({ content_type: t.value })} className={cn(optionClass(draft.content_type === t.value), errors.content_type && 'border-red-200')} />
          ))}
        </div>
        <FieldError>{errors.content_type}</FieldError>
      </Block>

      <Block>
        <Label as="h3" info="When creators can start applying. Ongoing campaigns stay open until you archive them.">
          Campaign dates
        </Label>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="wiz-starts_on" className="mb-1.5 block text-sm font-medium text-neutral-700">
              Starts
            </label>
            <div className="relative">
              <input id="wiz-starts_on" type="date" value={draft.starts_on} onChange={(e) => update({ starts_on: e.target.value })} className={inputClass} {...invalid(errors.starts_on)} />
            </div>
            <FieldError>{errors.starts_on}</FieldError>
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="wiz-ends_on" className="text-sm font-medium text-neutral-700">
                Ends
              </label>
              <Switch checked={draft.ongoing} onChange={(v) => update({ ongoing: v })} label={<span className="text-sm text-neutral-700">Ongoing</span>} />
            </div>
            {draft.ongoing ? (
              <div className="relative">
                <input id="wiz-ends_on" disabled value="Never" readOnly className={inputClass} />
                <CalendarDays className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-neutral-400" aria-hidden />
              </div>
            ) : (
              <input id="wiz-ends_on" type="date" min={draft.starts_on || undefined} value={draft.ends_on} onChange={(e) => update({ ends_on: e.target.value })} className={inputClass} {...invalid(errors.ends_on)} />
            )}
            <FieldError>{errors.ends_on}</FieldError>
          </div>
        </div>
      </Block>
    </div>
  )
}

// ---------- 2. Platforms ----------
function CountCard({ platform, value, onChange, error, stacked }) {
  const set = (v) => onChange(Math.max(0, Math.min(20, v)))
  return (
    <div className={cn('flex flex-wrap items-center gap-3 py-3', stacked && 'sm:flex-nowrap')}>
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <PlatformIcon platform={platform} size={36} className="ring-0" />
        <div className="min-w-0">
          <p className="text-[15px] font-medium text-neutral-950">{platformLabel(platform)}</p>
          <p className={cn('text-xs', error ? 'font-medium text-red-600' : 'text-neutral-500')}>{error || 'Videos per creator'}</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button type="button" aria-label={`Fewer ${platformLabel(platform)} videos`} onClick={() => set((value || 0) - 1)} className="grid size-9 shrink-0 place-items-center rounded-full border border-neutral-300/70 bg-white/70 hover:bg-white">
          <Minus className="size-5" strokeWidth={1.7} aria-hidden />
        </button>
        <input
          id={`wiz-count_${platform}`}
          inputMode="numeric"
          aria-label={`${platformLabel(platform)} videos per creator`}
          placeholder="Count"
          value={value || ''}
          onChange={(e) => set(Number(e.target.value.replace(/\D/g, '')) || 0)}
          className={cn('h-9 w-16 rounded-full border bg-white/80 text-center text-sm font-medium tabular-nums focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-500/10', error ? 'border-red-300 bg-red-50' : 'border-neutral-300/70')}
        />
        <button type="button" aria-label={`More ${platformLabel(platform)} videos`} onClick={() => set((value || 0) + 1)} className="grid size-9 shrink-0 place-items-center rounded-full border border-neutral-300/70 bg-white/70 hover:bg-white">
          <Plus className="size-5" strokeWidth={1.7} aria-hidden />
        </button>
      </div>
    </div>
  )
}

export function StepPlatforms({ draft, update, errors }) {
  const toggle = (p) => update((d) => ({ platforms: d.platforms.includes(p) ? d.platforms.filter((x) => x !== p) : [...d.platforms, p] }))
  const stacked = draft.platforms.length >= 3
  const allCounted = draft.platforms.length > 0 && draft.platforms.every((p) => draft.counts[p] > 0)
  const total = totalVideos(draft)
  return (
    <div className="space-y-9">
      <Block>
        <Label as="h3" id="wiz-platforms-label" required info="Where creators will post the videos.">
          Platforms
        </Label>
        <div id="wiz-platforms" tabIndex={-1} role="group" aria-labelledby="wiz-platforms-label" className="flex flex-wrap gap-2 outline-none">
          {ALL_PLATFORMS.map((p) => {
            const on = draft.platforms.includes(p)
            return (
              <Chip key={p} selected={on} onClick={() => toggle(p)} className={cn('h-9 gap-2 pl-2', errors.platforms && !on && 'border-red-200')}>
                <PlatformIcon platform={p} size={20} className={on ? 'ring-white/40' : 'ring-0'} />
                {platformLabel(p)}
              </Chip>
            )
          })}
        </div>
        <FieldError>{errors.platforms}</FieldError>
      </Block>

      <Block>
        <Label as="h3" required info="How many videos each creator delivers per platform.">
          Videos per creator
        </Label>
        {draft.platforms.length === 0 ? (
          <p className="text-sm text-neutral-500">Pick a platform above to set how many videos each creator delivers.</p>
        ) : (
          <motion.div layout className="divide-y divide-neutral-900/5">
            <AnimatePresence initial={false}>
              {draft.platforms.map((p) => (
                <motion.div key={p} layout initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}>
                  <CountCard platform={p} value={draft.counts[p]} stacked={stacked} error={errors[`count_${p}`]} onChange={(v) => update((d) => ({ counts: { ...d.counts, [p]: v } }))} />
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>
        )}
        <div className="flex items-center gap-3 border-t border-neutral-900/5 pt-4">
          <IconTile icon={Film} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-neutral-900">Total videos per creator</p>
            <p className="text-xs text-neutral-500">{allCounted ? `Across ${draft.platforms.length} platform${draft.platforms.length === 1 ? '' : 's'}` : 'Enter every count to set the total'}</p>
          </div>
          <p className="text-sm text-neutral-500">
            <span className="text-2xl font-medium tabular-nums text-neutral-950">{allCounted ? total : '—'}</span> videos
          </p>
        </div>
        {allCounted && (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-[13px] text-neutral-500">
            Each creator delivers {total} video{total === 1 ? '' : 's'}. {draft.platforms.length > 1 ? 'A creator can cross-post one video to several platforms, but each platform count still applies.' : ''}
          </motion.p>
        )}
      </Block>
    </div>
  )
}

// ---------- 3. Brief ----------
export function StepBrief({ draft, update, errors }) {
  const setShot = (i, v) => update((d) => ({ shot_list: d.shot_list.map((s, j) => (j === i ? v : s)) }))
  const addShot = (after) => {
    update((d) => {
      const next = [...d.shot_list]
      next.splice(after + 1, 0, '')
      return { shot_list: next.slice(0, 8) }
    })
    requestAnimationFrame(() => document.getElementById(`wiz-shot-${after + 1}`)?.focus())
  }
  const removeShot = (i) => update((d) => ({ shot_list: d.shot_list.length > 1 ? d.shot_list.filter((_, j) => j !== i) : [''] }))
  const toggleCat = (c) => update((d) => ({ categories: d.categories.includes(c) ? d.categories.filter((x) => x !== c) : d.categories.length >= 3 ? d.categories : [...d.categories, c] }))

  return (
    <div className="space-y-9">
      <Block>
        <Label htmlFor="wiz-description" required info="Shown on your public listing.">
          What's the video about?
        </Label>
        <textarea
          id="wiz-description"
          rows={6}
          maxLength={1200}
          value={draft.description}
          onChange={(e) => update({ description: e.target.value })}
          placeholder="Describe the product, the story you want told, and the tone. Mention anything creators must show."
          className={cn(inputClass, 'resize-y leading-relaxed')}
          {...invalid(errors.description)}
        />
        <div className="flex justify-between">
          <FieldError>{errors.description}</FieldError>
          <span className="ml-auto pt-1.5 text-xs text-neutral-400">{draft.description.length}/1200</span>
        </div>
      </Block>

      <Block>
        <Label as="h3" id="wiz-cat-label" required info="Up to 3. Helps the right creators find you.">
          Categories
        </Label>
        <div id="wiz-categories" tabIndex={-1} role="group" aria-labelledby="wiz-cat-label" className="flex flex-wrap gap-2 outline-none">
          {CATEGORIES.map((c) => (
            <Chip key={c} selected={draft.categories.includes(c)} onClick={() => toggleCat(c)} disabled={!draft.categories.includes(c) && draft.categories.length >= 3} className="disabled:opacity-40">
              {c}
            </Chip>
          ))}
        </div>
        <FieldError>{errors.categories}</FieldError>
      </Block>

      <Block>
        <Label as="h3" info="Optional. A short shot list keeps videos on brief.">
          What to film
        </Label>
        <ol className="space-y-2">
          <AnimatePresence initial={false}>
            {draft.shot_list.map((s, i) => (
              <motion.li key={i} layout initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className="flex items-center gap-2">
                <span className="grid size-7 shrink-0 place-items-center rounded-thumb bg-neutral-950 text-xs font-medium text-white">{i + 1}</span>
                <input
                  id={`wiz-shot-${i}`}
                  value={s}
                  maxLength={120}
                  aria-label={`Shot ${i + 1}`}
                  placeholder={i === 0 ? 'e.g. Close-up of the product in your hand' : 'Another shot'}
                  onChange={(e) => setShot(i, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      if (s.trim()) addShot(i)
                    }
                  }}
                  className={inputClass}
                />
                <button type="button" aria-label={`Remove shot ${i + 1}`} onClick={() => removeShot(i)} className="grid size-9 shrink-0 place-items-center rounded-full text-neutral-400 hover:bg-white hover:text-neutral-700">
                  <Trash2 className="size-5" strokeWidth={1.7} aria-hidden />
                </button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ol>
        {draft.shot_list.length < 8 && (
          <Button variant="outline" size="sm" leftIcon={Plus} onClick={() => addShot(draft.shot_list.length - 1)}>
            Add a shot
          </Button>
        )}
      </Block>
    </div>
  )
}

// ---------- 4. Creators ----------
export function StepCreators({ draft, update, errors }) {
  const toggleLoc = (c) => update((d) => ({ locations: d.locations.includes(c) ? d.locations.filter((x) => x !== c) : [...d.locations, c] }))
  return (
    <div className="space-y-9">
      <Block>
        <Label htmlFor="wiz-min_followers" info="Total followers across the creator's connected accounts.">
          Minimum followers
        </Label>
        <div className="flex flex-wrap gap-2">
          {FOLLOWER_PRESETS.map((n) => (
            <Chip key={n} selected={Number(draft.min_followers) === n} onClick={() => update({ min_followers: n })}>
              {n ? `${formatCompact(n)}+` : 'Any'}
            </Chip>
          ))}
        </div>
        <div className="relative max-w-xs">
          <input id="wiz-min_followers" inputMode="numeric" value={draft.min_followers} onChange={(e) => update({ min_followers: Number(e.target.value.replace(/\D/g, '')) || 0 })} className={cn(inputClass, 'pr-24')} {...invalid(errors.min_followers)} />
          <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-neutral-400">followers</span>
        </div>
        <FieldError>{errors.min_followers}</FieldError>
      </Block>

      <Block>
        <Label as="h3" id="wiz-loc-label" required info="Where creators are based.">
          Locations
        </Label>
        <div id="wiz-locations" tabIndex={-1} role="group" aria-labelledby="wiz-loc-label" className="flex flex-wrap gap-2 outline-none">
          {LOCATIONS.map((l) => (
            <Chip key={l.code} selected={draft.locations.includes(l.code)} onClick={() => toggleLoc(l.code)}>
              {l.label}
            </Chip>
          ))}
        </div>
        <FieldError>{errors.locations}</FieldError>
      </Block>

      <div className="grid gap-9 sm:grid-cols-2">
        <Block>
          <Label as="h3">Minimum age</Label>
          <SegmentedControl options={AGE_OPTIONS.map((a) => ({ value: a, label: `${a}+` }))} value={Number(draft.age_min)} onChange={(v) => update({ age_min: v })} />
        </Block>
        <Block>
          <Label as="h3" required info="How many creators you plan to accept.">
            Creator spots
          </Label>
          <div id="wiz-spots" tabIndex={-1} className="flex items-center gap-3 outline-none">
            <Counter value={Number(draft.spots)} min={0} max={100} onChange={(v) => update({ spots: v })} label="Creator spots" />
            <span className="text-sm text-neutral-500">creators</span>
          </div>
          <FieldError>{errors.spots}</FieldError>
        </Block>
      </div>
    </div>
  )
}

// ---------- 5. Rate (progressive sections with collapsible summary rows) ----------
function Section({ index, current, title, description, required, summary, onEdit, onNext, nextDisabled, children }) {
  const state = index < current ? 'done' : index === current ? 'active' : 'locked'
  if (state === 'done') {
    return (
      <motion.div layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-3 border-b border-neutral-900/5 pb-4">
        <Check className="size-5 shrink-0 text-neutral-900" strokeWidth={2.5} aria-hidden />
        <p className="min-w-0 flex-1 break-words text-[15px] font-medium text-neutral-900">{summary}</p>
        <Button variant="outline" size="sm" leftIcon={Pencil} onClick={onEdit} aria-label={`Edit ${title}`}>
          Edit
        </Button>
      </motion.div>
    )
  }
  return (
    <motion.section layout aria-disabled={state === 'locked' || undefined} className={cn('space-y-3 transition-opacity', state === 'locked' && 'pointer-events-none select-none opacity-40')}>
      <div>
        <h3 className="text-lg font-medium tracking-tight text-neutral-950">
          {title}
          {required && <span className="text-red-500"> *</span>}
        </h3>
        <p className="text-[13px] text-neutral-500">{description}</p>
      </div>
      {state === 'active' && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
          {children}
          {onNext && (
            <div className="flex justify-end">
              <Button variant="primary" size="sm" onClick={onNext} disabled={nextDisabled}>
                Next
              </Button>
            </div>
          )}
        </motion.div>
      )}
    </motion.section>
  )
}

export function StepRate({ draft, update, errors }) {
  const sec = draft.rate_section
  const unitWord = draft.rate_unit === 'month' ? 'month' : 'video'
  return (
    <div className="space-y-6">
      <p className="text-[13px] text-neutral-500">Pick how the rate works, then the amount. You can change it later.</p>
      <Section
        index={0}
        current={sec}
        title="How the rate works"
        required
        description="Choose whether your listing shows a per-video or a monthly rate."
        summary={draft.rate_unit === 'month' ? 'Per month — a monthly rate for ongoing content' : 'Per video — a flat rate for each approved video'}
        onEdit={() => update({ rate_section: 0 })}
        onNext={() => update({ rate_section: 1 })}
        nextDisabled={!draft.rate_unit}
      >
        <div id="wiz-rate_unit" tabIndex={-1} className="grid gap-3 outline-none sm:grid-cols-2">
          <OptionCard icon={Film} title="Per video" description="A flat rate for each approved video." selected={draft.rate_unit === 'video'} onClick={() => update({ rate_unit: 'video' })} className={optionClass(draft.rate_unit === 'video')} />
          <OptionCard icon={CalendarDays} title="Per month" description="A monthly rate for ongoing content." selected={draft.rate_unit === 'month'} onClick={() => update({ rate_unit: 'month' })} className={optionClass(draft.rate_unit === 'month')} />
        </div>
        <FieldError>{errors.rate_unit}</FieldError>
      </Section>

      <Section
        index={1}
        current={sec}
        title="Rate"
        required
        description="You can change this later, even after creators have joined."
        summary={`${formatMoney(Number(draft.rate_amount) || 0)} per ${unitWord}`}
        onEdit={() => update({ rate_section: 1 })}
        onNext={() => update({ rate_section: 2 })}
        nextDisabled={!(Number(draft.rate_amount) > 0)}
      >
        <label htmlFor="wiz-rate_amount" className="block text-sm font-medium text-neutral-800">
          Rate shown on your listing <span className="font-normal text-neutral-500">(Creatory doesn't process payments)</span>
        </label>
        <div className="relative">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-neutral-500">$</span>
          <input id="wiz-rate_amount" inputMode="decimal" placeholder="15" value={draft.rate_amount} onChange={(e) => update({ rate_amount: e.target.value.replace(/[^\d.]/g, '').slice(0, 7) })} className={cn(inputClass, 'pl-7 pr-20')} {...invalid(errors.rate_amount)} />
          <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-neutral-400">/ {unitWord}</span>
        </div>
        <FieldError>{errors.rate_amount}</FieldError>
      </Section>

      <Section index={2} current={sec} title="Views bonus" description="Optional. Show creators an extra amount per 1K views on top of the rate.">
        <div>
          <div className="flex items-start gap-3">
            <IconTile icon={Trophy} />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-medium text-neutral-950">Bonus per 1K views</p>
              <p className="text-[13px] text-neutral-500">Shown next to the rate, like “+$1/1K views”.</p>
            </div>
            <Switch checked={draft.bonus_on} onChange={(v) => update({ bonus_on: v })} label={<span className="sr-only">Add a views bonus</span>} />
          </div>
          <AnimatePresence initial={false}>
            {draft.bonus_on && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                <div className="ml-4 mt-4 border-l-2 border-neutral-900/10 pl-5">
                  <label htmlFor="wiz-bonus" className="mb-1.5 block text-sm font-medium text-neutral-700">
                    Amount per 1K views
                  </label>
                  <div className="relative max-w-xs">
                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-neutral-500">$</span>
                    <input id="wiz-bonus" inputMode="decimal" placeholder="1" value={draft.bonus} onChange={(e) => update({ bonus: e.target.value.replace(/[^\d.]/g, '').slice(0, 5) })} className={cn(inputClass, 'pl-7 pr-24')} {...invalid(errors.bonus)} />
                    <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-neutral-400">/ 1K views</span>
                  </div>
                  <FieldError>{errors.bonus}</FieldError>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </Section>

      <p className="flex items-start gap-2 border-t border-neutral-900/5 pt-4 text-[13px] text-neutral-500">
        <Info className="mt-0.5 size-4 shrink-0 text-neutral-400" aria-hidden />
        The rate is information on your listing so creators know what the job pays. Creatory doesn't process or hold payments.
      </p>
    </div>
  )
}

// ---------- 6. Review ----------
function ReviewCard({ title, onEdit, rows }) {
  return (
    <section className="py-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-lg font-medium tracking-tight text-neutral-950">{title}</h3>
        <button type="button" onClick={onEdit} aria-label={`Edit ${title}`} className="inline-flex h-8 items-center gap-1 rounded-full border border-neutral-300/70 bg-white/70 px-3 text-[13px] font-medium text-neutral-900 hover:bg-white">
          <Pencil className="size-3.5" aria-hidden /> Edit
        </button>
      </div>
      <dl className="space-y-1.5">
        {rows.map(([k, v]) => (
          <div key={k} className="flex gap-4 text-sm">
            <dt className="w-32 shrink-0 text-neutral-500">{k}</dt>
            <dd className="min-w-0 flex-1 break-words font-medium text-neutral-900">{v || <span className="text-neutral-400">Not set</span>}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export function StepReview({ draft, brand, goTo }) {
  const shots = draft.shot_list.filter((s) => s.trim())
  const cards = [
    { title: STEPS[0].label, step: 0, rows: [['Name', draft.title], ['Type', typeLabel(draft.content_type)], ['Dates', `${formatDate(`${draft.starts_on}T00:00:00Z`)} → ${draft.ongoing ? 'Ongoing' : draft.ends_on ? formatDate(`${draft.ends_on}T00:00:00Z`) : ''}`]] },
    { title: STEPS[1].label, step: 1, rows: [['Deliverables', stepSummary(1, draft)], ['Total', `${totalVideos(draft)} videos per creator`]] },
    { title: STEPS[2].label, step: 2, rows: [['Brief', draft.description.length > 140 ? `${draft.description.slice(0, 140)}…` : draft.description], ['Categories', draft.categories.join(', ')], ['What to film', shots.length ? shots.join(' · ') : 'No shot list']] },
    { title: STEPS[3].label, step: 3, rows: [['Min followers', draft.min_followers ? `${formatCompact(draft.min_followers)}+` : 'Any'], ['Locations', draft.locations.map((c) => LOCATIONS.find((l) => l.code === c)?.label ?? c).join(', ')], ['Min age', `${draft.age_min}+`], ['Spots', `${draft.spots} creators`]] },
    { title: STEPS[4].label, step: 4, rows: [['Listing rate', stepSummary(4, draft)]] },
  ]
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="divide-y divide-neutral-900/5">
        {cards.map((c, i) => (
          <motion.div key={c.title} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
            <ReviewCard title={c.title} rows={c.rows} onEdit={() => goTo(c.step)} />
          </motion.div>
        ))}
      </div>
      <div className="lg:sticky lg:top-0 lg:self-start">
        <p className="mb-2 text-sm font-medium text-neutral-700">Marketplace preview</p>
        <div inert className="pointer-events-none select-none">
          <ListingPreview campaign={previewCampaign(draft, brand)} />
        </div>
        <p className="mt-2 text-xs text-neutral-500">This is how creators see your listing.</p>
      </div>
    </div>
  )
}

// Marketplace listing preview (overlay look). Local rather than the shared CampaignCard so it shows
// no brand verification tag and no applicant count for a listing that doesn't exist yet.
const PREVIEW_PILL = 'rounded-full border border-white/60 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm'

function ListingPreview({ campaign }) {
  const type = CONTENT_TYPE_LABELS[campaign.content_type] ?? campaign.content_type
  return (
    <div className="relative overflow-hidden rounded-card shadow-[0_14px_34px_-14px_rgba(40,30,80,0.35)]">
      <CoverImage seed={campaign.cover_seed} image={campaign.cover_url} className="aspect-[4/5]">
        <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/10 to-black/65" />
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-5">
          <span className="text-[15px] font-medium text-white/90">{type}</span>
          <span className="rounded-full bg-white/85 px-3 py-1.5 text-sm font-semibold text-neutral-950 backdrop-blur">
            {rateLabel(campaign.rate)}
            {bonusLabel(campaign.rate) && <span className="ml-1.5 text-[11px] font-medium opacity-70">{bonusLabel(campaign.rate)}</span>}
          </span>
        </div>
        <div className="absolute inset-x-0 top-14 px-5">
          <h2 className="line-clamp-3 text-[26px] font-medium leading-[1.1] tracking-tight text-white drop-shadow-sm">{campaign.title}</h2>
          {campaign.brand && (
            <div className="mt-2.5 flex min-w-0 items-center gap-1.5 text-sm text-white/90">
              <BrandLogo brand={campaign.brand} size={20} />
              <span className="truncate">{campaign.brand.name}</span>
            </div>
          )}
        </div>
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-5">
          <div className="flex flex-wrap gap-1.5">
            {(campaign.categories ?? []).slice(0, 2).map((c) => (
              <span key={c} className={PREVIEW_PILL}>
                {c}
              </span>
            ))}
          </div>
          <span className="flex items-center -space-x-1.5">
            {(campaign.platforms ?? []).map((p) => (
              <PlatformIcon key={p} platform={p} size={28} />
            ))}
          </span>
        </div>
      </CoverImage>
    </div>
  )
}
