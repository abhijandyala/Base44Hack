// Creator onboarding (Phase 4 cards 1 and 4), mobile first: 1. What do you own?
// 2. A few details, each with Public / Brands I apply to / Hidden. 3. Photo and
// first name, then everything is saved: save_creator_profile, then one
// add_owned_item per thing. 4. A 10-20 s intro video (optional; the profile
// exists by then, so it can upload). UI rules: main text and visuals only, card rule.
import { ArrowLeft, ArrowRight, Camera, Check, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { api } from '@/lib/creatory/api'
import { AGE_RANGES, ftInToCm, SHOE_SIZES, TOP_SIZES, VISIBILITY, defaultVisibility } from '@/lib/creatory/attributes'
import { cn } from '@/lib/utils'
import { Button, Field, inputClass, Spinner } from '../ui'
import { IntroRecorder } from '../creator/IntroVideo'

const SUGGESTIONS = ['Rain jacket', 'Running shoes', 'Backpack', 'Headphones', 'Jeans', 'Moisturizer', 'Carry-on suitcase', 'Water bottle']
const STEPS = ['What do you own?', 'A bit about you.', 'Add a photo of you.', 'Say hi on video.']
const CARD = 'rounded-card border border-white/80 bg-white/90 p-6 shadow-sm'
const fieldError = (error, field) => error?.field_errors?.[field] ?? null

export default function CreatorSetup({ user, onDone }) {
  const [step, setStep] = useState(0)
  const [items, setItems] = useState([])
  const [details, setDetails] = useState({ region: '', age_range: '', ft: '', inch: '', top_size: '', shoe_size_us: '' })
  const [vis, setVis] = useState({ height_cm: defaultVisibility('height_cm'), top_size: defaultVisibility('top_size'), shoe_size_us: defaultVisibility('shoe_size_us') })
  const [firstName, setFirstName] = useState(user.has_creator ? user.name : (user.name || '').split(/[\s@]/)[0])
  const [photoUrl, setPhotoUrl] = useState(user.photo_url ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [intro, setIntro] = useState(null)

  const attributes = () => {
    const list = []
    if (details.ft !== '') list.push({ key: 'height_cm', value: String(ftInToCm(details.ft, details.inch || 0)), visibility: vis.height_cm })
    if (details.top_size) list.push({ key: 'top_size', value: details.top_size, visibility: vis.top_size })
    if (details.shoe_size_us) list.push({ key: 'shoe_size_us', value: details.shoe_size_us, visibility: vis.shoe_size_us })
    return list
  }

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      await api.saveCreatorProfile({
        first_name: firstName.trim(),
        photo_url: photoUrl,
        region: details.region.trim(),
        age_range: details.age_range || null,
        attributes: attributes(),
      })
    } catch (err) {
      setError(err)
      setSaving(false)
      if (err?.field_errors?.region || err?.field_errors?.attributes) setStep(1)
      return
    }
    for (const label of items) {
      try {
        await api.addOwnedItem({ item_label: label })
      } catch (err) {
        if (err?.reason !== 'duplicate') console.warn('add_owned_item', err?.message)
      }
    }
    setSaving(false)
    setStep(3)
  }
  // Read straight from get_me: refreshing the session here would leave onboarding.
  const reloadIntro = async () => (await api.getMe()).creator?.intro ?? null
  const finish = async () => {
    setSaving(true)
    await onDone()
  }

  const canNext = step === 0 ? items.length > 0 : step === 1 || step === 3 ? true : !!firstName.trim() && !!photoUrl
  const next = () => (step < 2 ? setStep(step + 1) : step === 2 ? save() : finish())
  const introReady = intro?.status === 'ready'

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-6 pb-28 sm:pb-0">
        <div className="flex gap-2" aria-hidden>
          {STEPS.map((_, i) => (
            <span key={i} className={cn('h-1.5 flex-1 rounded-full transition-colors', i <= step ? 'bg-[#1269C1]' : 'bg-neutral-200')} />
          ))}
        </div>
        <h1 className="text-[40px] font-medium leading-[1.05] tracking-tight text-neutral-950 sm:text-[56px]">{STEPS[step]}</h1>

        {step === 0 && <OwnStep items={items} setItems={setItems} />}
        {step === 1 && <DetailsStep details={details} setDetails={setDetails} vis={vis} setVis={setVis} error={error} />}
        {step === 2 && <PhotoStep firstName={firstName} setFirstName={setFirstName} photoUrl={photoUrl} setPhotoUrl={setPhotoUrl} error={error} setError={setError} />}
        {step === 3 && <IntroRecorder intro={intro} reload={reloadIntro} onChange={setIntro} className={CARD} />}

        {error && !fieldError(error, 'first_name') && !fieldError(error, 'photo_url') && <p className="text-[16px] text-red-600">{error.message}</p>}

        <div className="fixed inset-x-0 bottom-0 z-20 flex gap-3 border-t border-white/80 bg-white/90 p-4 backdrop-blur sm:static sm:border-0 sm:bg-transparent sm:p-0">
          {step > 0 && step < 3 && (
            <Button variant="outline" size="lg" leftIcon={ArrowLeft} onClick={() => setStep(step - 1)} disabled={saving}>
              Back
            </Button>
          )}
          <Button variant="black" size="lg" className="flex-1 sm:flex-none sm:px-10" rightIcon={ArrowRight} onClick={next} loading={saving} disabled={!canNext}>
            {step === 3 ? (introReady ? 'Start earning' : 'Skip for now') : step === 2 ? 'Next' : step === 1 && attributes().length === 0 && !details.region && !details.age_range ? 'Skip for now' : 'Next'}
          </Button>
        </div>
      </div>

      <aside className="hidden lg:block">
        <div className={cn(CARD, 'space-y-4')}>
          <p className="text-[22px] font-medium tracking-tight text-neutral-950">Your stuff</p>
          {items.length === 0 ? (
            <p className="text-[17px] text-neutral-700">Things you add show here.</p>
          ) : (
            <ul className="space-y-2">
              {items.map((label) => (
                <li key={label} className="flex items-center gap-3 rounded-inner bg-neutral-50 px-4 py-3 text-[17px] text-neutral-900">
                  <Check className="size-4 text-[#1269C1]" aria-hidden /> {label}
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  )
}

function OwnStep({ items, setItems }) {
  const [text, setText] = useState('')
  const add = (label) => {
    const clean = label.replace(/\s+/g, ' ').trim().slice(0, 80)
    if (clean.length < 2 || items.some((i) => i.toLowerCase() === clean.toLowerCase())) return
    setItems([...items, clean])
    setText('')
  }
  return (
    <div className="space-y-5">
      <form
        className="flex gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          add(text)
        }}
      >
        <label className="flex-1">
          <span className="sr-only">Something you own</span>
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={80} placeholder="Patagonia rain jacket" className={cn(inputClass, 'h-14 text-[18px]')} autoFocus />
        </label>
        <Button type="submit" variant="primary" size="lg" leftIcon={Plus} disabled={text.trim().length < 2}>
          Add
        </Button>
      </form>

      {items.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {items.map((label) => (
            <li key={label} className="flex items-center gap-2 rounded-full bg-[#1269C1] py-2 pl-4 pr-2 text-[17px] font-medium text-white">
              {label}
              <button type="button" onClick={() => setItems(items.filter((i) => i !== label))} className="grid size-7 place-items-center rounded-full hover:bg-white/20" aria-label={`Remove ${label}`}>
                <X className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-2">
        {SUGGESTIONS.filter((s) => !items.some((i) => i.toLowerCase() === s.toLowerCase())).map((s) => (
          <button key={s} type="button" onClick={() => add(s)} className="flex h-11 items-center gap-2 rounded-full border border-white/80 bg-white/80 px-4 text-[16px] font-medium text-neutral-800 transition hover:border-[#1269C1]/40">
            <Plus className="size-4" aria-hidden /> {s}
          </button>
        ))}
      </div>
    </div>
  )
}

function Chips({ options, value, onChange, label }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o} type="button" role="radio" aria-checked={value === o} onClick={() => onChange(value === o ? '' : o)} className={cn('h-11 min-w-12 rounded-full border px-4 text-[16px] font-medium transition', value === o ? 'border-[#1269C1] bg-[#1269C1] text-white' : 'border-neutral-200 bg-neutral-50 text-neutral-800 hover:border-[#1269C1]/40')}>
          {o}
        </button>
      ))}
    </div>
  )
}

function Visibility({ value, onChange, label }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={`Who sees your ${label}`} className="h-10 rounded-full border border-neutral-200 bg-neutral-50 px-3 text-[15px] font-medium text-neutral-800">
      {VISIBILITY.map((v) => (
        <option key={v.value} value={v.value}>
          {v.label}
        </option>
      ))}
    </select>
  )
}

function Row({ title, visibility, children }) {
  return (
    <section className={cn(CARD, 'space-y-4')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[20px] font-medium tracking-tight text-neutral-950">{title}</h2>
        {visibility}
      </div>
      {children}
    </section>
  )
}

export function DetailsStep({ details, setDetails, vis, setVis, error }) {
  const set = (patch) => setDetails({ ...details, ...patch })
  const visFor = (key, label) => <Visibility value={vis[key]} onChange={(v) => setVis({ ...vis, [key]: v })} label={label} />
  return (
    <div className="space-y-4">
      <Row title="Where you are">
        <input value={details.region} onChange={(e) => set({ region: e.target.value })} maxLength={60} placeholder="Austin area" autoComplete="off" aria-label="Your area" className={inputClass} />
        {fieldError(error, 'region') && <p className="text-[16px] text-red-600">{fieldError(error, 'region')}</p>}
      </Row>
      <Row title="Age">
        <Chips options={AGE_RANGES} value={details.age_range} onChange={(v) => set({ age_range: v })} label="Age range" />
      </Row>
      <Row title="Height" visibility={visFor('height_cm', 'height')}>
        <div className="flex gap-3">
          <select value={details.ft} onChange={(e) => set({ ft: e.target.value })} aria-label="Feet" className={cn(inputClass, 'w-32')}>
            <option value="">ft</option>
            {[4, 5, 6, 7].map((f) => (
              <option key={f} value={f}>
                {f} ft
              </option>
            ))}
          </select>
          <select value={details.inch} onChange={(e) => set({ inch: e.target.value })} aria-label="Inches" className={cn(inputClass, 'w-32')} disabled={details.ft === ''}>
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i} value={i}>
                {i} in
              </option>
            ))}
          </select>
        </div>
      </Row>
      <Row title="Top size" visibility={visFor('top_size', 'top size')}>
        <Chips options={TOP_SIZES} value={details.top_size} onChange={(v) => set({ top_size: v })} label="Top size" />
      </Row>
      <Row title="Shoe size (US)" visibility={visFor('shoe_size_us', 'shoe size')}>
        <select value={details.shoe_size_us} onChange={(e) => set({ shoe_size_us: e.target.value })} aria-label="Shoe size" className={cn(inputClass, 'w-40')}>
          <option value="">Pick</option>
          {SHOE_SIZES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </Row>
      {fieldError(error, 'attributes') && <p className="text-[16px] text-red-600">{fieldError(error, 'attributes')}</p>}
    </div>
  )
}

export function PhotoStep({ firstName, setFirstName, photoUrl, setPhotoUrl, error, setError }) {
  const [uploading, setUploading] = useState(false)
  const upload = async (file) => {
    if (!file) return
    setUploading(true)
    setError(null)
    try {
      const { base44 } = await import('@/api/base44Client')
      const { file_url } = await base44.integrations.Core.UploadFile({ file })
      setPhotoUrl(file_url)
    } catch {
      setError({ message: "That photo didn't upload. Try again.", field_errors: { photo_url: "That photo didn't upload. Try again." } })
    } finally {
      setUploading(false)
    }
  }
  return (
    <div className={cn(CARD, 'space-y-6')}>
      <label className="flex cursor-pointer flex-col items-center gap-4 sm:flex-row">
        {photoUrl ? (
          <img src={photoUrl} alt="" className="size-32 rounded-full object-cover" />
        ) : (
          <span className="grid size-32 place-items-center rounded-full bg-neutral-100 text-neutral-500">{uploading ? <Spinner className="size-6" /> : <Camera className="size-9" aria-hidden />}</span>
        )}
        <span className="text-[19px] font-medium text-neutral-950">{photoUrl ? 'Change photo' : 'Take or pick a photo'}</span>
        <input type="file" accept="image/*" capture="user" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
      </label>
      {fieldError(error, 'photo_url') && <p className="text-[16px] text-red-600">{fieldError(error, 'photo_url')}</p>}
      <Field label="First name" error={fieldError(error, 'first_name')} required>
        {(props) => <input {...props} value={firstName} onChange={(e) => setFirstName(e.target.value)} maxLength={40} autoComplete="given-name" placeholder="Maya" className={inputClass} />}
      </Field>
    </div>
  )
}
