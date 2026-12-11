// Brand Settings: Company profile form (saveBrand), read-only Team card, and a sign-out Danger zone.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { motion } from 'framer-motion'
import { BadgeCheck, Building2, Check, LogOut, ShieldAlert, Users } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { CATEGORIES } from '@/lib/creatory/fixtures'
import { useSession } from '@/lib/creatory/session'
import { AppPage } from '@/components/creatory/shell'
import { Avatar, BrandLogo, Button, Chip, EmptyState, ErrorState, Field, inputClass, Modal, Pill, Skeleton } from '@/components/creatory/ui'

const PALETTE = ['#0A0A0A', '#3B82F6', '#6366F1', '#8B5CF6', '#EC4899', '#E58FB0', '#EF4444', '#F59E0B', '#22C55E', '#2F6B4F', '#0EA5E9', '#7C4A2D']

const SECTIONS = [
  { id: 'company', label: 'Company', icon: Building2 },
  { id: 'team', label: 'Team', icon: Users },
  { id: 'danger', label: 'Danger zone', icon: ShieldAlert },
]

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

  const jump = (id) => {
    setActive(id)
    document.getElementById(`settings-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <AppPage title="Settings" subtitle="Manage your brand profile and account">
      <div className="mx-auto grid max-w-[980px] gap-8 md:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="md:sticky md:top-0 md:self-start">
          <p className="mb-2 px-3 text-xs font-medium text-neutral-500">Workspace</p>
          <ul className="flex gap-1 overflow-x-auto md:flex-col">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => jump(s.id)} aria-current={active === s.id ? 'true' : undefined} className={cn('flex w-full items-center gap-2.5 whitespace-nowrap rounded-[10px] px-3 py-2 text-sm font-medium transition', active === s.id ? 'bg-zinc-100 text-neutral-950' : 'text-neutral-600 hover:bg-zinc-50 hover:text-neutral-900')}>
                  <s.icon className="size-4" aria-hidden />
                  {s.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 space-y-12 pb-10">
          {!brand_id ? (
            <EmptyState icon={Building2} title="No brand profile yet" description="Finish brand onboarding to set up your company profile." />
          ) : q.isLoading ? (
            <FormSkeleton />
          ) : q.isError ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          ) : (
            <CompanyForm brand={q.data.brand} />
          )}
          <TeamCard user={user} brand={q.data?.brand} />
          <DangerZone />
        </div>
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

  return (
    <motion.form id="settings-company" onSubmit={submit} noValidate initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="scroll-mt-4 space-y-8">
      <div>
        <h2 className="flex items-center gap-2 text-[22px] font-semibold tracking-tight text-neutral-950">
          Company
          {brand.is_verified && <BadgeCheck className="size-5 text-blue-500" aria-label="Verified brand" />}
        </h2>
        <p className="text-sm text-neutral-500">How {brand.name} shows up to creators.</p>
      </div>

      <section className="space-y-3">
        <h3 className="text-[15px] font-semibold text-neutral-950">Brand logo</h3>
        <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-zinc-200 bg-white p-4">
          <motion.div key={form.logo_color} initial={{ scale: 0.9 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 25 }}>
            <BrandLogo brand={{ name: form.name || brand.name, logo_color: form.logo_color }} size={64} className="rounded-2xl" />
          </motion.div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-neutral-900">Logo color</p>
            <p className="mb-2.5 text-xs text-neutral-500">Your initials on this color appear on every listing.</p>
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
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <h3 className="text-[15px] font-semibold text-neutral-950">Company details</h3>
          <p className="text-[13px] text-neutral-500">Your name, website and what you sell.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Company name" required error={errors.name}>
            {(p) => <input {...p} value={form.name} onChange={(e) => set({ name: e.target.value })} maxLength={60} className={inputClass} />}
          </Field>
          <Field label="Website" error={errors.domain}>
            {(p) => <input {...p} value={form.domain} onChange={(e) => set({ domain: e.target.value })} placeholder="yourbrand.com" inputMode="url" className={inputClass} />}
          </Field>
          <Field label="Description" hint="One or two sentences creators will read on your listings." error={errors.description} className="sm:col-span-2">
            {(p) => (
              <div>
                <textarea {...p} rows={3} value={form.description} onChange={(e) => set({ description: e.target.value })} className={cn(inputClass, 'resize-y')} />
                <p className={cn('mt-1 text-right text-xs', form.description.length > 280 ? 'text-red-600' : 'text-neutral-400')}>{form.description.length}/280</p>
              </div>
            )}
          </Field>
        </div>
        <div className="space-y-2">
          <p id="niches-label" className="text-sm font-semibold text-neutral-900">
            Niches <span className="text-red-500">*</span>
          </p>
          <div role="group" aria-labelledby="niches-label" className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <Chip key={c} selected={form.niches.includes(c)} onClick={() => set({ niches: form.niches.includes(c) ? form.niches.filter((x) => x !== c) : [...form.niches, c] })}>
                {c}
              </Chip>
            ))}
          </div>
          {errors.niches && <p className="text-xs font-medium text-red-600">{errors.niches}</p>}
        </div>
      </section>

      <div className="sticky bottom-0 -mx-1 flex items-center justify-end gap-2 bg-gradient-to-t from-white via-white to-white/0 px-1 pb-1 pt-4">
        {dirty && (
          <Button variant="ghost" onClick={() => setForm(initial)} disabled={save.isPending}>
            Discard
          </Button>
        )}
        <Button type="submit" variant="black" disabled={!dirty} loading={save.isPending}>
          Save changes
        </Button>
      </div>
    </motion.form>
  )
}

function TeamCard({ user, brand }) {
  return (
    <section id="settings-team" className="scroll-mt-4 space-y-3">
      <div>
        <h2 className="text-[22px] font-semibold tracking-tight text-neutral-950">Team</h2>
        <p className="text-sm text-neutral-500">People who can manage {brand?.name ?? 'this brand'}.</p>
      </div>
      <div className="rounded-2xl border border-zinc-200 bg-white">
        <div className="flex items-center gap-3 p-4">
          <Avatar name={user.name} color="#0A0A0A" size={40} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-neutral-950">
              {user.name} <span className="font-normal text-neutral-500">(you)</span>
            </p>
            <p className="truncate text-xs text-neutral-500">{user.email}</p>
          </div>
          <Pill tone="dark">Owner</Pill>
        </div>
        <p className="border-t border-zinc-100 px-4 py-3 text-xs text-neutral-500">Inviting teammates is coming soon.</p>
      </div>
    </section>
  )
}

function DangerZone() {
  const { signOut } = useSession()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  return (
    <section id="settings-danger" className="scroll-mt-4 space-y-3">
      <h2 className="text-[22px] font-semibold tracking-tight text-neutral-950">Danger zone</h2>
      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-red-200 bg-red-50/40 p-4">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-neutral-950">Sign out</p>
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
              variant="black"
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
    <div className="space-y-6" aria-busy="true">
      <Skeleton className="h-7 w-40 rounded-md" />
      <Skeleton className="h-24 w-full rounded-2xl" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Skeleton className="h-16 rounded-xl" />
        <Skeleton className="h-16 rounded-xl" />
        <Skeleton className="h-24 rounded-xl sm:col-span-2" />
      </div>
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-8 w-20 rounded-lg" />
        ))}
      </div>
    </div>
  )
}
