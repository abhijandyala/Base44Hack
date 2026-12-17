// Brand Settings: Company (update_brand for name, logo, color, category; save_brand for the
// marketplace description and niches until MarketRecord retires), Team (invite, copy link, remove),
// Emails (the digest switch, Phase 10 card 6) and Account (sign out). Demo brands keep the old
// save_brand-only form.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { Ban, Building2, Check, Code2, Globe, ImagePlus, LogOut, Mail, ShieldAlert, Tag, Users } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { CATEGORIES } from '@/lib/creatory/fixtures'
import { useSession } from '@/lib/creatory/session'
import { AppPage } from '@/components/creatory/shell'
import { Avatar, BrandLogo, Button, Chip, EmptyState, ErrorState, Field, inputClass, Modal, Pill, Skeleton, Spinner } from '@/components/creatory/ui'
import { BRAND_CATEGORIES, InviteRow } from '@/components/creatory/join/BrandSetup'
import InstallWidget, { sampleWidget } from './InstallWidget'
import { BlockedList } from '../ReportBlock'
import { EmailPrefsCard } from '../EmailPrefs'

const PALETTE = ['#0A0A0A', '#3B82F6', '#6366F1', '#8B5CF6', '#EC4899', '#E58FB0', '#EF4444', '#F59E0B', '#22C55E', '#2F6B4F', '#0EA5E9', '#7C4A2D']

const SECTIONS = [
  { value: 'company', label: 'Company', icon: Building2 },
  { value: 'team', label: 'Team', icon: Users },
  { value: 'install', label: 'Install', icon: Code2 },
  { value: 'blocked', label: 'Blocked', icon: Ban },
  { value: 'emails', label: 'Emails', icon: Mail },
  { value: 'account', label: 'Account', icon: ShieldAlert },
]

const PANEL = 'rounded-card border border-white/80 bg-white/70 shadow-[0_10px_30px_-12px_rgba(40,30,80,0.12)] backdrop-blur-xl'

function IconTile({ icon: Icon }) {
  return (
    <Icon className="size-5 shrink-0 text-neutral-900" aria-hidden />
  )
}

const toForm = (b) => ({ name: b?.name ?? '', domain: b?.domain ?? '', description: b?.description ?? '', niches: b?.niches ?? [], logo_color: b?.logo_color ?? PALETTE[1], logo_url: b?.logo_url ?? null, category: b?.category ?? '' })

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
    <AppPage title="Settings">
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
            {active === 'team' && <TeamCard user={user} data={q.data} />}
            {active === 'install' && (q.isLoading ? <FormSkeleton /> : <InstallWidget widget={q.data?.widget ?? (user.method === 'demo' ? sampleWidget() : null)} />)}
            {active === 'blocked' &&
              (brand_id && user.method !== 'demo' ? (
                <BlockedList as="brand" brandId={brand_id} />
              ) : (
                <div className={PANEL}>
                  <EmptyState icon={Ban} title="No one is blocked" />
                </div>
              ))}
            {active === 'emails' &&
              (user.method !== 'demo' ? (
                <EmailPrefsCard side="brand" />
              ) : (
                <div className={PANEL}>
                  <EmptyState icon={Mail} title="Emails are off in the demo" />
                </div>
              ))}
            {active === 'account' && <DangerZone user={user} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </AppPage>
  )
}

function CompanyForm({ brand }) {
  const qc = useQueryClient()
  const isV1 = !!brand.brand_id
  // Demo brands (no v1 brand_id) are read-only.
  const canEdit = isV1 && ['owner', 'admin'].includes(brand.role)
  const [uploading, setUploading] = useState(false)
  const initial = useMemo(() => toForm(brand), [brand])
  const [form, setForm] = useState(initial)
  const [touched, setTouched] = useState(false)
  useEffect(() => setForm(initial), [initial])

  const errors = touched ? validate(form) : {}
  const dirty = JSON.stringify(form) !== JSON.stringify(initial)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  const save = useMutation({
    mutationFn: async ({ name, description, niches, logo_color, logo_url, category }) => {
      return api.updateBrand({ brand_id: brand.id, name, logo_url, description, niches, colors: { ...(brand.colors ?? {}), primary: logo_color.toLowerCase() }, ...(category ? { category } : {}) })
    },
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
    save.mutate({ name: form.name.trim(), domain: form.domain.trim().replace(/^https?:\/\//, '').replace(/\/$/, ''), description: form.description.trim(), niches: form.niches, logo_color: form.logo_color, logo_url: form.logo_url, category: form.category })
  }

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

  const website = form.domain.trim().replace(/^https?:\/\//, '').replace(/\/$/, '')
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <form id="settings-company" onSubmit={submit} noValidate className={cn(PANEL, 'divide-y divide-neutral-900/5 px-5 sm:px-6')}>
        <section className="flex flex-wrap items-center gap-5 py-5 sm:py-6">
          <motion.div key={form.logo_color} initial={{ scale: 0.9 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 25 }}>
            <BrandLogo brand={{ id: brand.id, name: form.name || brand.name, logo_color: form.logo_color, logo_url: form.logo_url }} size={72} className="rounded-inner" />
          </motion.div>
          <div className="min-w-0 flex-1">
            <h2 className="mb-3 text-lg font-medium tracking-tight text-neutral-950">Brand logo</h2>
            {isV1 && canEdit && (
              <label className="mb-3 inline-flex cursor-pointer">
                <span className="inline-flex h-10 items-center gap-2 rounded-full border border-neutral-900/10 bg-white px-4 text-sm font-medium text-neutral-950 hover:border-[#1269C1]">
                  {uploading ? <Spinner className="size-4" /> : <ImagePlus className="size-4" aria-hidden />}
                  {form.logo_url ? 'Change logo' : 'Upload logo'}
                </span>
                <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
              </label>
            )}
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
          <h2 className="text-lg font-medium tracking-tight text-neutral-950">Company details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Company name" required error={errors.name}>
              {(p) => <input {...p} value={form.name} onChange={(e) => set({ name: e.target.value })} maxLength={60} className={cn(inputClass, 'rounded-full')} />}
            </Field>
            <Field label="Website" error={errors.domain}>
              {(p) => <input {...p} value={form.domain} onChange={(e) => set({ domain: e.target.value })} placeholder="yourbrand.com" inputMode="url" readOnly={isV1} className={cn(inputClass, 'rounded-full', isV1 && 'bg-neutral-50 text-neutral-500')} />}
            </Field>
            {isV1 && (
              <fieldset className="sm:col-span-2">
                <legend className="mb-2 text-sm font-medium text-neutral-950">What you sell</legend>
                <div className="flex flex-wrap gap-2">
                  {BRAND_CATEGORIES.map((c) => (
                    <Chip key={c.value} selected={form.category === c.value} onClick={() => set({ category: c.value })}>
                      {c.label}
                    </Chip>
                  ))}
                </div>
              </fieldset>
            )}
            <Field label="Description" error={errors.description} className="sm:col-span-2">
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
          <h2 id="niches-label" className="text-lg font-medium tracking-tight text-neutral-950">
            Niches <span className="text-red-500">*</span>
          </h2>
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

          {dirty && (
            <Button variant="ghost" onClick={() => setForm(initial)} disabled={save.isPending}>
              Discard
            </Button>
          )}
          <Button type="submit" variant="primary" size="lg" disabled={!dirty || !canEdit || uploading} loading={save.isPending}>
            Save changes
          </Button>
        </div>
      </form>

      <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
        <section className={cn(PANEL, 'p-5 sm:p-6')}>
          <h2 className="text-lg font-medium tracking-tight text-neutral-950">Listing profile</h2>
          <dl className="mt-4 space-y-4">
            <div className="flex items-center gap-3">
              <IconTile icon={Building2} />
              <dt className="flex-1 text-sm text-neutral-500">Name</dt>
              <dd className="min-w-0 truncate text-sm font-medium text-neutral-950">{form.name || brand.name}</dd>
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
          </dl>
        </section>
      </aside>
    </div>
  )
}

function TeamCard({ user, data }) {
  const qc = useQueryClient()
  const brand = data?.brand
  const members = data?.members
  const isOwner = data?.me?.role === 'owner'
  const canInvite = ['owner', 'admin'].includes(data?.me?.role)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('member')
  const [links, setLinks] = useState({})
  const [confirm, setConfirm] = useState(null)
  const invite = useMutation({
    mutationFn: () => api.inviteBrandMember({ brand_id: brand.brand_id, email: email.trim(), role }),
    onSuccess: ({ member, invite_path }) => {
      setLinks((l) => ({ ...l, [member.id]: new URL(invite_path, window.location.origin).toString() }))
      setEmail('')
      toast.success(`Invite sent to ${member.email}`)
      qc.invalidateQueries({ queryKey: ['brand'] })
    },
    onError: (err) => toast.error(err.field_errors?.email ?? err.message),
  })
  const remove = useMutation({
    mutationFn: (m) => api.removeBrandMember({ brand_id: brand.brand_id, member_id: m.id }),
    onSuccess: () => {
      setConfirm(null)
      qc.invalidateQueries({ queryKey: ['brand'] })
    },
    onError: (err) => toast.error(err.message),
  })

  // Demo brands (and the read-only fallback) show just you.
  if (!members) {
    return (
      <section id="settings-team" className={cn(PANEL, 'p-6')}>
        <h2 className="text-lg font-medium tracking-tight text-neutral-950">Team</h2>
        <ul className="mt-4 divide-y divide-neutral-900/5">
          <li className="flex items-center gap-4 py-3">
            <Avatar name={user.name} color="#0A0A0A" size={40} />
            <p className="min-w-0 flex-1 truncate text-[15px] font-medium text-neutral-950">{user.name}</p>
            <Pill tone="dark">Owner</Pill>
          </li>
        </ul>
      </section>
    )
  }

  const active = members.filter((m) => m.status === 'active')
  const invited = members.filter((m) => m.status === 'invited')
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <section id="settings-team" className={cn(PANEL, 'p-6')}>
        <h2 className="text-lg font-medium tracking-tight text-neutral-950">Team</h2>
        <ul className="mt-4 divide-y divide-neutral-900/5">
          {active.map((m) => (
            <li key={m.id} className="flex items-center gap-4 py-3">
              <Avatar name={m.email} color="#1269C1" size={40} />
              <p className="min-w-0 flex-1 truncate text-[15px] font-medium text-neutral-950">
                {m.email}
                {m.id === data.me.member_id && <span className="font-normal text-neutral-500"> (you)</span>}
              </p>
              <Pill tone={m.role === 'owner' ? 'dark' : 'neutral'}>{m.role === 'owner' ? 'Owner' : m.role === 'admin' ? 'Admin' : 'Member'}</Pill>
              {isOwner && m.id !== data.me.member_id && (
                <Button variant="ghost" size="sm" onClick={() => setConfirm(m)}>
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
        {invited.length > 0 && (
          <div className="mt-6 space-y-4">
            <h3 className="text-[15px] font-medium text-neutral-950">Invited</h3>
            {invited.map((m) => (
              <InviteRow key={m.id} member={{ ...m, link: links[m.id] }} onRemove={isOwner ? () => remove.mutate(m) : undefined} removing={remove.isPending && remove.variables?.id === m.id} />
            ))}
          </div>
        )}
      </section>
      {canInvite && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            invite.mutate()
          }}
          noValidate
          className={cn(PANEL, 'space-y-4 self-start p-6')}
        >
          <h2 className="text-lg font-medium tracking-tight text-neutral-950">Invite someone</h2>
          <Field label="Email">
            {(p) => <input {...p} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" className={cn(inputClass, 'rounded-full')} />}
          </Field>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Role">
            {['member', 'admin'].map((r) => (
              <Chip key={r} role="radio" aria-checked={role === r} selected={role === r} onClick={() => setRole(r)}>
                {r === 'admin' ? 'Admin' : 'Member'}
              </Chip>
            ))}
          </div>
          <Button type="submit" variant="primary" className="w-full" loading={invite.isPending} disabled={!email.trim()}>
            Send invite
          </Button>
        </form>
      )}
      <Modal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={`Remove ${confirm?.email ?? ''}?`}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirm(null)}>
              Keep
            </Button>
            <Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate(confirm)}>
              Remove
            </Button>
          </>
        }
      >
        <p className="text-[15px] text-neutral-700">They lose access to {brand.name} right away.</p>
      </Modal>
    </div>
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
