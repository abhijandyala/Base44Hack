// Creator profile editor: the onboarding fields as one form, beside a live preview card.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { ExternalLink, RotateCcw, Save } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { useSession } from '@/lib/creatory/session'
import { AppPage } from '../shell'
import { Button, Card, ErrorState, Field, inputClass, Skeleton } from '../ui'
import { BIO_MAX, ColorPicker, ContentTypeChips, draftFromCreator, draftToPayload, MAX_NICHES, NichePicker, PlatformEditor, ProfilePreview, validateDraft } from './shared'

// Content types were added after some profiles were created, so they're optional here.
function validate(d) {
  const e = validateDraft(d)
  delete e.content_types
  return e
}

export default function Profile() {
  const { user, updateUser } = useSession()
  const creator_id = user.creator_id
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['creator', creator_id], queryFn: () => api.getCreator({ creator_id }) })
  const creator = q.data?.creator

  const [draft, setDraft] = useState(null)
  const [saved, setSaved] = useState(null)
  const [showErrors, setShowErrors] = useState(false)
  const [serverErrors, setServerErrors] = useState({})

  // Initialise the form once per creator record.
  useEffect(() => {
    if (!creator) return
    const d = draftFromCreator(creator)
    setDraft((cur) => cur ?? d)
    setSaved((cur) => cur ?? d)
  }, [creator])

  const dirty = useMemo(() => draft && saved && JSON.stringify(draft) !== JSON.stringify(saved), [draft, saved])
  const errors = useMemo(() => ({ ...(showErrors && draft ? validate(draft) : {}), ...serverErrors }), [showErrors, draft, serverErrors])
  const patch = (p) => {
    setDraft((d) => ({ ...d, ...p }))
    setServerErrors({})
  }

  const save = useMutation({
    mutationFn: () => api.saveCreator({ creator_id, ...draftToPayload(draft) }),
    onSuccess: ({ creator: next }) => {
      const d = draftFromCreator(next)
      setDraft(d)
      setSaved(d)
      setShowErrors(false)
      if (next.name && next.name !== user.name) updateUser({ name: next.name })
      qc.invalidateQueries()
      toast.success('Profile saved')
    },
    onError: (err) => {
      setServerErrors(err.field_errors ?? {})
      toast.error(err.message)
    },
  })

  const onSubmit = (e) => {
    e.preventDefault()
    const errs = validate(draft)
    if (Object.keys(errs).length) {
      setShowErrors(true)
      toast.error('Check the highlighted fields.')
      requestAnimationFrame(() => document.querySelector('[aria-invalid="true"], [data-error="true"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
      return
    }
    save.mutate()
  }

  return (
    <AppPage
      title="Profile"
      subtitle="What brands see when they find you or review your application."
      actions={
        <Link to="/creators/$creatorId" params={{ creatorId: creator_id }} target="_blank" className="hidden sm:block">
          <Button variant="outline" rightIcon={ExternalLink}>
            View public profile
          </Button>
        </Link>
      }
    >
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !draft ? (
        <ProfileSkeleton />
      ) : (
        <form onSubmit={onSubmit} noValidate className="mx-auto grid max-w-[1150px] gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="min-w-0 space-y-5">
            <FormSection title="Basics" description="Your name, handle and where you're based.">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Display name" required error={errors.name}>
                  {(p) => <input {...p} value={draft.name} onChange={(e) => patch({ name: e.target.value })} autoComplete="name" className={inputClass} />}
                </Field>
                <Field label="Handle" required error={errors.handle}>
                  {(p) => (
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-neutral-400">@</span>
                      <input {...p} value={draft.handle} onChange={(e) => patch({ handle: e.target.value.replace(/^@+/, '') })} autoComplete="off" className={cn(inputClass, 'pl-8')} />
                    </div>
                  )}
                </Field>
                <Field label="Location" required error={errors.location}>
                  {(p) => <input {...p} value={draft.location} onChange={(e) => patch({ location: e.target.value })} placeholder="Austin, TX" className={inputClass} />}
                </Field>
                <Field label="Age" required error={errors.age}>
                  {(p) => <input {...p} value={draft.age} onChange={(e) => patch({ age: e.target.value.replace(/\D/g, '').slice(0, 2) })} inputMode="numeric" className={inputClass} />}
                </Field>
              </div>
              <Field label="Short bio" hint="One or two lines about what you film and who watches." error={errors.bio} className="mt-4">
                {(p) => (
                  <div className="relative">
                    <textarea {...p} rows={3} value={draft.bio} onChange={(e) => patch({ bio: e.target.value })} className={cn(inputClass, 'resize-none pb-6')} />
                    <span className={cn('absolute bottom-2 right-3 text-[11px] tabular-nums', draft.bio.length > BIO_MAX ? 'font-semibold text-red-600' : 'text-neutral-400')}>
                      {draft.bio.length}/{BIO_MAX}
                    </span>
                  </div>
                )}
              </Field>
            </FormSection>

            <FormSection title="What you make" description="Brands filter by these when they look for creators." error={errors.content_types}>
              <ContentTypeChips value={draft.content_types} onChange={(content_types) => patch({ content_types })} />
            </FormSection>

            <FormSection title="Niches" description={`Pick up to ${MAX_NICHES}. ${draft.categories.length} of ${MAX_NICHES} picked.`} error={errors.categories}>
              <NichePicker value={draft.categories} onChange={(categories) => patch({ categories })} size="md" />
            </FormSection>

            <FormSection title="Platforms" description="Each account brands can look at, with a rough follower count." error={errors.platforms}>
              <PlatformEditor value={draft.platforms} onChange={(platforms) => patch({ platforms })} errors={errors} compact />
            </FormSection>

            <FormSection title="Avatar color" description="Shown until you add a photo.">
              <ColorPicker value={draft.avatar_color} onChange={(avatar_color) => patch({ avatar_color })} name={draft.name} />
            </FormSection>

            {/* Sticky save bar */}
            <div className="sticky bottom-0 z-10 -mx-1 pb-1">
              <AnimatePresence>
                {(dirty || save.isPending) && (
                  <motion.div
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 16 }}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white/95 px-4 py-3 shadow-[0_8px_24px_rgba(0,0,0,0.08)] backdrop-blur"
                  >
                    <span className="flex items-center gap-2 text-sm font-medium text-neutral-700">
                      <span className="size-2 rounded-full bg-orange-400" aria-hidden /> Unsaved changes
                    </span>
                    <div className="flex gap-2">
                      <Button
                        variant="ghost"
                        leftIcon={RotateCcw}
                        disabled={save.isPending}
                        onClick={() => {
                          setDraft(saved)
                          setShowErrors(false)
                          setServerErrors({})
                        }}
                      >
                        Discard
                      </Button>
                      <Button type="submit" variant="black" leftIcon={Save} loading={save.isPending}>
                        Save profile
                      </Button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>

          <aside className="lg:sticky lg:top-0 lg:self-start">
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.1em] text-neutral-500">Live preview</p>
              <ProfilePreview draft={draft} base={creator} />
              <Link to="/creators/$creatorId" params={{ creatorId: creator_id }} target="_blank" className="mt-3 flex items-center justify-center gap-1.5 text-sm font-semibold text-blue-600 hover:underline">
                View public profile <ExternalLink className="size-3.5" aria-hidden />
              </Link>
            </motion.div>
          </aside>
        </form>
      )}
    </AppPage>
  )
}

function FormSection({ title, description, error, children }) {
  return (
    <Card className="p-5" data-error={error ? 'true' : undefined}>
      <h2 className="text-[17px] font-semibold text-neutral-950">{title}</h2>
      {description && <p className="mb-4 mt-0.5 text-[13px] text-neutral-500">{description}</p>}
      {error && (
        <p role="alert" className="-mt-2 mb-3 text-xs font-medium text-red-600">
          {error}
        </p>
      )}
      {children}
    </Card>
  )
}

function ProfileSkeleton() {
  return (
    <div className="mx-auto grid max-w-[1150px] gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-5">
        <Skeleton className="h-72 rounded-2xl" />
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-36 rounded-2xl" />
      </div>
      <div className="space-y-3">
        <Skeleton className="h-80 rounded-[20px]" />
        <Skeleton className="h-32 rounded-2xl" />
      </div>
    </div>
  )
}
