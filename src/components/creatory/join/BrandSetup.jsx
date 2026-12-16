// Brand onboarding (Phase 3 card 1): website → confirm name, logo, colors, category → invite team (skippable).
// Used by /join?side=brand and /brand/onboarding. A brand still "onboarding" resumes at the confirm step.
// UI rules: full width, only main text and visuals, cards 12px / inner 8px, 16px gaps, 24px padding.
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Check, Copy, ImagePlus, Link2, X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/creatory/api'
import { cn } from '@/lib/utils'
import { BrandLogo, Button, Chip, Field, inputClass, Spinner } from '../ui'

export const BRAND_CATEGORIES = [
  { value: 'apparel', label: 'Apparel' },
  { value: 'bags_travel', label: 'Bags & travel' },
  { value: 'footwear', label: 'Footwear' },
  { value: 'home_decor', label: 'Home decor' },
  { value: 'beauty', label: 'Beauty' },
  { value: 'other', label: 'Something else' },
]
const SWATCHES = ['#1269c1', '#0a0a0a', '#2f5d50', '#7c4a2d', '#e58fb0', '#ef4444', '#f59e0b', '#22c55e', '#8b5cf6', '#0ea5e9']
const CARD = 'rounded-card border border-white/80 bg-white/90 p-6 shadow-sm'
const STEPS = ['website', 'confirm', 'team']

const fieldError = (error, field) => error?.field_errors?.[field] ?? null
const generalError = (error) => (error && !Object.keys(error.field_errors ?? {}).length ? error.message : null)

export default function BrandSetup({ existing, onDone }) {
  const [step, setStep] = useState(existing ? 'confirm' : 'website')
  const [brandId, setBrandId] = useState(existing?.brand_id ?? null)
  const [draft, setDraft] = useState(null)

  return (
    <div className="w-full space-y-8">
      <ol className="grid grid-cols-3 gap-4" aria-label="Setup steps">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={s === step ? 'step' : undefined} className={cn('h-1.5 rounded-full transition-colors', STEPS.indexOf(step) >= i ? 'bg-[#1269C1]' : 'bg-neutral-900/10')} />
        ))}
      </ol>
      {step === 'website' && (
        <WebsiteStep
          onCreated={({ brand, suggested }) => {
            setBrandId(brand.brand_id)
            setDraft({ ...brand, ...suggested, colors: suggested.colors ?? brand.colors ?? {} })
            setStep('confirm')
          }}
        />
      )}
      {step === 'confirm' && <ConfirmStep brandId={brandId} draft={draft} onConfirmed={() => setStep('team')} />}
      {step === 'team' && <TeamStep brandId={brandId} onDone={onDone} />}
    </div>
  )
}

function WebsiteStep({ onCreated }) {
  const [website, setWebsite] = useState('')
  const [name, setName] = useState('')
  const [needsName, setNeedsName] = useState(false)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const out = await api.createBrand({ website_url: website.trim(), ...(needsName ? { name: name.trim() } : {}) })
      onCreated(out)
    } catch (err) {
      if (err.reason === 'site_unreachable' && !needsName) setNeedsName(true)
      setError(err)
      setSaving(false)
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <form onSubmit={submit} noValidate className="space-y-6">
        <h1 className="text-[40px] font-medium leading-[1.08] tracking-tight text-neutral-950 sm:text-[56px]">
          {needsName ? "We couldn't open your site. What's your brand called?" : "What's your website?"}
        </h1>
        <div className={cn(CARD, 'space-y-4')}>
          <Field label="Website" error={needsName ? null : fieldError(error, 'website_url')} required>
            {(props) => <input {...props} value={website} onChange={(e) => setWebsite(e.target.value)} inputMode="url" autoComplete="url" autoFocus placeholder="trailheadgear.com" className={inputClass} />}
          </Field>
          {needsName && (
            <Field label="Brand name" error={fieldError(error, 'name')} required>
              {(props) => <input {...props} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="organization" autoFocus placeholder="Trailhead Gear" className={inputClass} />}
            </Field>
          )}
          {generalError(error) && <p className="text-[15px] text-red-600">{generalError(error)}</p>}
          <Button type="submit" variant="black" size="lg" className="w-full" loading={saving} rightIcon={ArrowRight} disabled={!website.trim() || (needsName && name.trim().length < 2)}>
            {saving && !needsName ? 'Reading your website' : 'Continue'}
          </Button>
        </div>
      </form>
      <div className={cn(CARD, 'hidden place-items-center lg:grid')} aria-hidden>
        {saving ? <Spinner className="size-8 text-[#1269C1]" /> : <Link2 className="size-16 text-[#1269C1]/30" />}
      </div>
    </div>
  )
}

function ConfirmStep({ brandId, draft, onConfirmed }) {
  const q = useQuery({ queryKey: ['brand', { brand_id: brandId }], queryFn: () => api.getBrand({ brand_id: brandId }), enabled: !draft && !!brandId })
  const start = draft ?? q.data?.brand
  if (!start) {
    return (
      <div className="grid min-h-[40vh] place-items-center">
        {q.isError ? <p className="text-[17px] text-red-600">{q.error.message}</p> : <Spinner className="size-6" />}
      </div>
    )
  }
  return <ConfirmForm key={brandId} brandId={brandId} start={start} onConfirmed={onConfirmed} />
}

function ConfirmForm({ brandId, start, onConfirmed }) {
  const qc = useQueryClient()
  const [form, setForm] = useState({
    name: start.name ?? '',
    logo_url: start.logo_url ?? null,
    primary: start.colors?.primary ?? '#1269c1',
    accent: start.colors?.accent ?? '',
    category: start.category && start.category !== 'other' ? start.category : start.category ?? '',
  })
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  const upload = async (file) => {
    if (!file) return
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml' || file.size > 2_000_000) {
      toast.error('Use a PNG, JPG or WebP under 2 MB.')
      return
    }
    setUploading(true)
    try {
      const { base44 } = await import('@/api/base44Client')
      const { file_url } = await base44.integrations.Core.UploadFile({ file })
      set({ logo_url: file_url })
    } catch {
      toast.error("That logo didn't upload. Try again.")
    } finally {
      setUploading(false)
    }
  }

  const submit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await api.updateBrand({
        brand_id: brandId,
        name: form.name.trim(),
        logo_url: form.logo_url,
        colors: { primary: form.primary, ...(form.accent ? { accent: form.accent } : {}) },
        category: form.category || 'other',
      })
      qc.invalidateQueries({ queryKey: ['brand'] })
      onConfirmed()
    } catch (err) {
      setError(err)
      setSaving(false)
    }
  }

  const preview = { name: form.name || 'Your brand', logo_url: form.logo_url, logo_color: form.primary }
  return (
    <form onSubmit={submit} noValidate className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-6">
        <h1 className="text-[40px] font-medium leading-[1.08] tracking-tight text-neutral-950 sm:text-[56px]">Is this you?</h1>
        <div className={cn(CARD, 'space-y-6')}>
          <Field label="Brand name" error={fieldError(error, 'name')} required>
            {(props) => <input {...props} value={form.name} onChange={(e) => set({ name: e.target.value })} maxLength={80} className={inputClass} />}
          </Field>

          <div className="flex flex-wrap items-center gap-4">
            <BrandLogo brand={preview} size={64} />
            <label className="cursor-pointer">
              <span className="inline-flex h-11 items-center gap-2 rounded-full border border-neutral-900/10 bg-white px-5 text-[15px] font-medium text-neutral-950 hover:border-[#1269C1]">
                {uploading ? <Spinner className="size-4" /> : <ImagePlus className="size-4" aria-hidden />}
                {form.logo_url ? 'Change logo' : 'Upload logo'}
              </span>
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
            </label>
            {form.logo_url && (
              <Button variant="ghost" leftIcon={X} onClick={() => set({ logo_url: null })}>
                Remove
              </Button>
            )}
          </div>

          <ColorRow label="Main color" value={form.primary} onChange={(primary) => set({ primary })} />
          <ColorRow label="Second color" value={form.accent} onChange={(accent) => set({ accent })} optional />

          <fieldset>
            <legend className="mb-3 text-[15px] font-medium text-neutral-950">What do you sell?</legend>
            <div className="flex flex-wrap gap-2">
              {BRAND_CATEGORIES.map((c) => (
                <Chip key={c.value} selected={form.category === c.value} onClick={() => set({ category: c.value })}>
                  {c.label}
                </Chip>
              ))}
            </div>
          </fieldset>

          {generalError(error) && <p className="text-[15px] text-red-600">{generalError(error)}</p>}
          <Button type="submit" variant="black" size="lg" className="w-full" loading={saving} rightIcon={ArrowRight} disabled={form.name.trim().length < 2 || uploading}>
            Looks right
          </Button>
        </div>
      </div>
      <BrandPreview brand={preview} accent={form.accent} />
    </form>
  )
}

function ColorRow({ label, value, onChange, optional }) {
  return (
    <fieldset>
      <legend className="mb-3 text-[15px] font-medium text-neutral-950">{label}</legend>
      <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label={label}>
        {optional && (
          <button type="button" role="radio" aria-checked={!value} aria-label="None" onClick={() => onChange('')} className={cn('grid size-9 place-items-center rounded-full border border-dashed border-neutral-300 ring-offset-2', !value && 'ring-2 ring-neutral-950')}>
            <X className="size-4 text-neutral-400" aria-hidden />
          </button>
        )}
        {SWATCHES.map((c) => {
          const on = value?.toLowerCase() === c
          return (
            <button key={c} type="button" role="radio" aria-checked={on} aria-label={c} onClick={() => onChange(c)} className={cn('grid size-9 place-items-center rounded-full ring-offset-2 transition hover:scale-110', on && 'ring-2 ring-neutral-950')} style={{ background: c }}>
              {on && <Check className="size-4 text-white" strokeWidth={3} aria-hidden />}
            </button>
          )
        })}
        {value && !SWATCHES.includes(value.toLowerCase()) && (
          <span role="radio" aria-checked aria-label={value} className="grid size-9 place-items-center rounded-full ring-2 ring-neutral-950 ring-offset-2" style={{ background: value }}>
            <Check className="size-4 text-white" strokeWidth={3} aria-hidden />
          </span>
        )}
        <label className="relative grid size-9 cursor-pointer place-items-center overflow-hidden rounded-full border border-neutral-900/10 bg-[conic-gradient(red,yellow,lime,aqua,blue,magenta,red)]" aria-label={`Pick any ${label.toLowerCase()}`}>
          <input type="color" value={value || '#1269c1'} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
        </label>
      </div>
    </fieldset>
  )
}

function BrandPreview({ brand, accent }) {
  return (
    <aside className="lg:sticky lg:top-6 lg:self-start" aria-label="Preview">
      <div className="overflow-hidden rounded-card border border-white/80 bg-white shadow-sm">
        <div className="h-24" style={{ background: accent ? `linear-gradient(120deg, ${brand.logo_color}, ${accent})` : brand.logo_color }} />
        <div className="space-y-4 p-6">
          <div className="-mt-14 inline-block rounded-[28%] bg-white p-1 shadow-sm">
            <BrandLogo brand={brand} size={64} />
          </div>
          <p className="text-[22px] font-medium tracking-tight text-neutral-950">{brand.name}</p>
          <div className="space-y-2" aria-hidden>
            <div className="h-3 w-3/4 rounded-full bg-neutral-900/5" />
            <div className="h-3 w-1/2 rounded-full bg-neutral-900/5" />
          </div>
          <span className="inline-flex h-10 items-center rounded-full px-5 text-[15px] font-medium text-white" style={{ background: brand.logo_color }}>
            Film an answer
          </span>
        </div>
      </div>
    </aside>
  )
}

function TeamStep({ brandId, onDone }) {
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('member')
  const [sent, setSent] = useState([])
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [finishing, setFinishing] = useState(false)

  const invite = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const { member, invite_path } = await api.inviteBrandMember({ brand_id: brandId, email: email.trim(), role })
      setSent((list) => [{ ...member, link: new URL(invite_path, window.location.origin).toString() }, ...list.filter((m) => m.id !== member.id)])
      setEmail('')
    } catch (err) {
      setError(err)
    } finally {
      setSaving(false)
    }
  }
  const finish = async () => {
    setFinishing(true)
    await onDone()
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-6">
        <h1 className="text-[40px] font-medium leading-[1.08] tracking-tight text-neutral-950 sm:text-[56px]">Invite your team</h1>
        <form onSubmit={invite} noValidate className={cn(CARD, 'space-y-4')}>
          <Field label="Email" error={fieldError(error, 'email')}>
            {(props) => <input {...props} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" placeholder="sam@trailheadgear.com" className={inputClass} />}
          </Field>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Role">
            {[
              { value: 'member', label: 'Member' },
              { value: 'admin', label: 'Admin' },
            ].map((r) => (
              <Chip key={r.value} role="radio" aria-checked={role === r.value} selected={role === r.value} onClick={() => setRole(r.value)}>
                {r.label}
              </Chip>
            ))}
          </div>
          {generalError(error) && <p className="text-[15px] text-red-600">{generalError(error)}</p>}
          <Button type="submit" variant="outline" size="lg" className="w-full" loading={saving} disabled={!email.trim()}>
            Send invite
          </Button>
        </form>
        <div className="flex flex-wrap gap-4">
          <Button variant="black" size="lg" rightIcon={ArrowRight} loading={finishing} onClick={finish}>
            {sent.length ? 'Go to your dashboard' : 'Skip for now'}
          </Button>
        </div>
      </div>
      <aside className="space-y-4" aria-label="Invites sent">
        {sent.map((m) => (
          <InviteRow key={m.id} member={m} />
        ))}
      </aside>
    </div>
  )
}

export function InviteRow({ member, onRemove, removing }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(member.link)
      toast.success('Invite link copied')
    } catch {
      toast.error("Couldn't copy. Select the link and copy it.")
    }
  }
  return (
    <div className="flex items-center gap-4 rounded-card border border-white/80 bg-white/90 p-6 shadow-sm">
      <div className="min-w-0 flex-1">
        <p className="truncate text-[17px] font-medium text-neutral-950">{member.email}</p>
      </div>
      {member.link && (
        <Button variant="outline" size="sm" leftIcon={Copy} onClick={copy}>
          Copy link
        </Button>
      )}
      {onRemove && (
        <Button variant="ghost" size="sm" loading={removing} onClick={onRemove}>
          Cancel
        </Button>
      )}
    </div>
  )
}
