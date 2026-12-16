// Brand Settings: pill tabs for Company profile form (saveBrand), read-only Team, and Account (sign out).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { BadgeCheck, Building2, Check, Globe, LogOut, ShieldAlert, Tag, Users } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { CATEGORIES } from '@/lib/creatory/fixtures'
import { useSession } from '@/lib/creatory/session'
import { AppPage } from '@/components/creatory/shell'
import { Avatar, BrandLogo, Button, Chip, EmptyState, ErrorState, Field, inputClass, Modal, Pill, Skeleton, VerifiedBadge } from '@/components/creatory/ui'

const PALETTE = ['#0A0A0A', '#3B82F6', '#6366F1', '#8B5CF6', '#EC4899', '#E58FB0', '#EF4444', '#F59E0B', '#22C55E', '#2F6B4F', '#0EA5E9', '#7C4A2D']

const SECTIONS = [
  { value: 'company', label: 'Company', icon: Building2 },
  { value: 'team', label: 'Team', icon: Users },
  { value: 'account', label: 'Account', icon: ShieldAlert },
]

const PANEL = 'rounded-card border border-white/80 bg-white/70 shadow-[0_10px_30px_-12px_rgba(40,30,80,0.12)] backdrop-blur-xl'

function IconTile({ icon: Icon }) {
  return (
    <Icon className="size-5 shrink-0 text-neutral-900" aria-hidden />
  )
}

const toForm = (b) => ({ name: b?.name ?? '', domain: b?.domain ?? '', description: b?.description ?? '', niches: b?.niches ?? [], logo_color: b?.logo_color ?? PALETTE[1] })

function validate(f) {
  const e = {}
  if (!f.name.trim()) e.name = 'Enter your company name.'
  const d = f.domain.trim().replace(/^https?:\/\//, '').replace(/\/$/, '')
  if (d && !/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*)?$/i.test(d)) e.domain = 'Enter a website like yourbrand.com.'
  if (f.description.length > 280) e.description = 'Keep it under 280 characters.'
  if (!f.niches.length) e.niches = 'Pick at least one niche.'
  return e
}

export default function BrandSettings() {
  const { user } = useSession()
  const brand_id = user.brand_id
  const [active, setActive] = useState('company')
  const q = useQuery({ queryKey: ['brand', { brand_id }], queryFn: () => api.getBrand({ brand_id }), enabled: !!brand_id })

  return (
    <AppPage title="Settings" subtitle="Your brand profile, team and account.">
      <div className="space-y-5 pb-10">
        <div role="tablist" aria-label="Settings sections" className="flex gap-2 overflow-x-auto pb-1">
          {SECTIONS.map((t) => (
            <Chip key={t.value} role="tab" aria-selected={active === t.value} selected={active === t.value} onClick={() => setActive(t.value)} className="h-10 px-5 text-sm shadow-sm">
              {t.label}
            </Chip>
          ))}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={active} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
            {active === 'company' &&
              (!brand_id ? (
                <div className={PANEL}>
                  <EmptyState icon={Building2} title="No brand profile yet" description="Finish brand onboarding to set up your company profile." />
                </div>
              ) : q.isLoading ? (
                <FormSkeleton />
              ) : q.isError ? (
                <ErrorState error={q.error} onRetry={() => q.refetch()} />
              ) : (
                <CompanyForm brand={q.data.brand} />
              ))}
            {active === 'team' && <TeamCard user={user} brand={q.data?.brand} />}
            {active === 'account' && <DangerZone user={user} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </AppPage>
  )
}

function CompanyForm({ brand }) {
  const qc = useQueryClient()
  const initial = useMemo(() => toForm(brand), [brand])
  const [form, setForm] = useState(initial)
  const [touched, setTouched] = useState(false)
  useEffect(() => setForm(initial), [initial])

  const errors = touched ? validate(form) : {}
  const dirty = JSON.stringify(form) !== JSON.stringify(initial)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  const save = useMutation({
    mutationFn: (fields) => api.saveBrand({ brand_id: brand.id, ...fields }),
    onSuccess: () => {
      toast.success('Company profile saved')
      setTouched(false)
      qc.invalidateQueries()
    },
    onError: (err) => toast.error(err.message),
  })

  const submit = (e) => {
    e.preventDefault()
    setTouched(true)
    const errs = validate(form)
    if (Object.keys(errs).length) {
      document.querySelector('[aria-invalid="true"]')?.focus()
      return
    }
    save.mutate({ name: form.name.trim(), domain: form.domain.trim().replace(/^https?:\/\//, '').replace(/\/$/, ''), description: form.description.trim(), niches: form.niches, logo_color: form.logo_color })
  }

  const website = form.domain.trim().replace(/^https?:\/\//, '').replace(/\/$/, '')
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <form id="settings-company" onSubmit={submit} noValidate className={cn(PANEL, 'divide-y divide-neutral-900/5 px-5 sm:px-6')}>
        <section className="flex flex-wrap items-center gap-5 py-5 sm:py-6">
          <motion.div key={form.logo_color} initial={{ scale: 0.9 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 25 }}>
            <BrandLogo brand={{ name: form.name || brand.name, logo_color: form.logo_color }} size={72} className="rounded-inner" />
          </motion.div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-medium tracking-tight text-neutral-950">Brand logo</h2>
            <p className="mb-3 text-[13px] text-neutral-500">Your mark on this color appears on every listing.</p>
            <div role="radiogroup" aria-label="Logo color" className="flex flex-wrap gap-2">
              {PALETTE.map((c) => {
                const on = form.logo_color.toLowerCase() === c.toLowerCase()
                return (
                  <button key={c} type="button" role="radio" aria-checked={on} aria-label={`Color ${c}`} onClick={() => set({ logo_color: c })} className={cn('grid size-7 place-items-center rounded-full ring-offset-2 transition hover:scale-110', on && 'ring-2 ring-neutral-950')} style={{ background: c }}>
                    {on && <Check className="size-3.5 text-white" strokeWidth={3} aria-hidden />}
                  </button>
                )
              })}
            </div>
          </div>
        </section>

        <section className="space-y-4 py-5 sm:py-6">
          <div>
            <h2 className="text-lg font-medium tracking-tight text-neutral-950">Company details</h2>
            <p className="text-[13px] text-neutral-500">Your name, website and what you sell.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Company name" required error={errors.name}>
              {(p) => <input {...p} value={form.name} onChange={(e) => set({ name: e.target.value })} maxLength={60} className={cn(inputClass, 'rounded-full')} />}
            </Field>
            <Field label="Website" error={errors.domain}>
              {(p) => <input {...p} value={form.domain} onChange={(e) => set({ domain: e.target.value })} placeholder="yourbrand.com" inputMode="url" className={cn(inputClass, 'rounded-full')} />}
            </Field>
            <Field label="Description" hint="One or two sentences creators will read on your listings." error={errors.description} className="sm:col-span-2">
              {(p) => (
                <div>
                  <textarea {...p} rows={3} value={form.description} onChange={(e) => set({ description: e.target.value })} className={cn(inputClass, 'resize-y rounded-inner')} />
                  <p className={cn('mt-1 text-right text-xs', form.description.length > 280 ? 'text-red-600' : 'text-neutral-400')}>{form.description.length}/280</p>
                </div>
              )}
            </Field>
          </div>
        </section>

        <section className="space-y-3 py-5 sm:py-6">
          <div>
            <h2 id="niches-label" className="text-lg font-medium tracking-tight text-neutral-950">
              Niches <span className="text-red-500">*</span>
            </h2>
            <p className="text-[13px] text-neutral-500">Creators in these niches see your campaigns first.</p>
          </div>
          <div role="group" aria-labelledby="niches-label" className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <Chip key={c} selected={form.niches.includes(c)} onClick={() => set({ niches: form.niches.includes(c) ? form.niches.filter((x) => x !== c) : [...form.niches, c] })}>
                {c}
              </Chip>
            ))}
          </div>
          {errors.niches && <p className="text-xs font-medium text-red-600">{errors.niches}</p>}
        </section>

        <div className="flex flex-wrap items-center justify-end gap-2 py-5">
          {dirty && <p className="mr-auto text-[13px] text-neutral-500">You have unsaved changes</p>}
          {dirty && (
            <Button variant="ghost" onClick={() => setForm(initial)} disabled={save.isPending}>
              Discard
            </Button>
          )}
          <Button type="submit" variant="primary" size="lg" disabled={!dirty} loading={save.isPending}>
            Save changes
          </Button>
        </div>
      </form>

      <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
        <section className={cn(PANEL, 'p-5 sm:p-6')}>
          <h2 className="text-lg font-medium tracking-tight text-neutral-950">Listing profile</h2>
          <p className="text-[13px] text-neutral-500">What creators see next to your campaigns.</p>
          <dl className="mt-4 space-y-4">
            <div className="flex items-center gap-3">
              <IconTile icon={Building2} />
              <dt className="flex-1 text-sm text-neutral-500">Name</dt>
              <dd className="flex min-w-0 items-center gap-1.5 truncate text-sm font-medium text-neutral-950">
                {form.name || brand.name}
                {brand.is_verified && <VerifiedBadge size={16} label="Verified brand" />}
              </dd>
            </div>
            <div className="flex items-center gap-3">
              <IconTile icon={Globe} />
              <dt className="flex-1 text-sm text-neutral-500">Website</dt>
              <dd className="min-w-0 truncate text-sm font-medium text-blue-600">{website || '—'}</dd>
            </div>
            <div className="flex items-center gap-3">
              <IconTile icon={Tag} />
              <dt className="flex-1 text-sm text-neutral-500">Niches</dt>
              <dd className="min-w-0 truncate text-right text-sm font-medium text-neutral-950">{form.niches.length ? form.niches.join(', ') : '—'}</dd>
            </div>
            <div className="flex items-center gap-3">
              <IconTile icon={BadgeCheck} />
              <dt className="flex-1 text-sm text-neutral-500">Status</dt>
              <dd className="text-sm font-medium text-neutral-950">{brand.is_verified ? 'Verified' : 'Not verified yet'}</dd>
            </div>
          </dl>
        </section>
      </aside>
    </div>
  )
}

function TeamCard({ user, brand }) {
  return (
    <section id="settings-team" className={cn(PANEL, 'max-w-3xl p-5 sm:p-6')}>
      <h2 className="text-lg font-medium tracking-tight text-neutral-950">Team</h2>
      <p className="text-[13px] text-neutral-500">People who can manage {brand?.name ?? 'this brand'}.</p>
      <ul className="mt-4 divide-y divide-neutral-900/5">
        <li className="flex items-center gap-3 py-3">
          <Avatar name={user.name} color="#0A0A0A" size={40} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-neutral-950">
              {user.name} <span className="font-normal text-neutral-500">(you)</span>
            </p>
            <p className="truncate text-xs text-neutral-500">{user.email}</p>
          </div>
          <Pill tone="dark">Owner</Pill>
        </li>
      </ul>
      <p className="mt-2 text-xs text-neutral-500">Inviting teammates is coming soon.</p>
    </section>
  )
}

function DangerZone({ user }) {
  const { signOut } = useSession()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  return (
    <section id="settings-account" className={cn(PANEL, 'max-w-3xl p-5 sm:p-6')}>
      <h2 className="text-lg font-medium tracking-tight text-neutral-950">Account</h2>
      <p className="text-[13px] text-neutral-500">Signed in as {user.email}.</p>
      <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-neutral-900/5 pt-4">
        <IconTile icon={LogOut} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-neutral-950">Sign out</p>
          <p className="text-xs text-neutral-500">End your session on this device. Your campaigns stay live.</p>
        </div>
        <Button variant="danger" leftIcon={LogOut} onClick={() => setOpen(true)}>
          Sign out
        </Button>
      </div>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Sign out of Creatory?"
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              leftIcon={LogOut}
              onClick={() => {
                signOut()
                navigate({ to: '/' })
              }}
            >
              Sign out
            </Button>
          </>
        }
      >
        <p className="text-sm text-neutral-600">You can sign back in any time.</p>
      </Modal>
    </section>
  )
}

function FormSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]" aria-busy="true">
      <div className={cn(PANEL, 'space-y-6 p-5 sm:p-6')}>
        <Skeleton className="h-16 w-1/2 rounded-inner bg-white/80" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-16 rounded-inner bg-white/80" />
          <Skeleton className="h-16 rounded-inner bg-white/80" />
          <Skeleton className="h-24 rounded-inner bg-white/80 sm:col-span-2" />
        </div>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-9 w-20 rounded-full bg-white/80" />
          ))}
        </div>
      </div>
      <Skeleton className="h-64 rounded-card bg-white/70" />
    </div>
  )
}
