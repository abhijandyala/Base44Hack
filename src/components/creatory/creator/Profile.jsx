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
import { IntroRecorder } from './IntroVideo'
import { BIO_MAX, ColorPicker, ContentTypeChips, draftFromCreator, draftToPayload, MAX_NICHES, NichePicker, PlatformEditor, ProfilePreview, validateDraft } from './shared'

// Content types were added after some profiles were created, so they're optional here.
function validate(d) {
  const e = validateDraft(d)
  delete e.content_types
  return e
}

export default function Profile() {
  const { user, updateUser, refresh } = useSession()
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
          <Button variant="soft" rightIcon={ExternalLink}>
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
        <form onSubmit={onSubmit} noValidate className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="min-w-0">
            <Card className="px-5 sm:px-6">
              <div className="divide-y divide-neutral-900/5">
                <FormRow title="Basics" description="Your name, handle and where you're based.">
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
                        <textarea {...p} rows={3} value={draft.bio} onChange={(e) => patch({ bio: e.target.value })} className={cn(inputClass, 'resize-none rounded-inner pb-6')} />
                        <span className={cn('absolute bottom-2 right-3 text-[11px] tabular-nums', draft.bio.length > BIO_MAX ? 'font-semibold text-red-600' : 'text-neutral-400')}>
                          {draft.bio.length}/{BIO_MAX}
                        </span>
                      </div>
                    )}
                  </Field>
                </FormRow>

                <FormRow title="What you make" description="Brands filter by these when they look for creators." error={errors.content_types}>
                  <ContentTypeChips value={draft.content_types} onChange={(content_types) => patch({ content_types })} />
                </FormRow>

                <FormRow title="Niches" description={`Pick up to ${MAX_NICHES}. ${draft.categories.length} of ${MAX_NICHES} picked.`} error={errors.categories}>
                  <NichePicker value={draft.categories} onChange={(categories) => patch({ categories })} size="md" />
                </FormRow>

                <FormRow title="Platforms" description="Each account brands can look at, with a rough follower count." error={errors.platforms}>
                  <PlatformEditor value={draft.platforms} onChange={(platforms) => patch({ platforms })} errors={errors} compact />
                </FormRow>

                <FormRow title="Avatar color" description="Shown until you add a photo.">
                  <ColorPicker value={draft.avatar_color} onChange={(avatar_color) => patch({ avatar_color })} name={draft.name} />
                </FormRow>
              </div>

              {/* Save row: sticks to the bottom of the viewport while the form scrolls */}
              <div className="sticky bottom-0 z-10 -mx-5 flex flex-wrap items-center gap-3 rounded-b-card border-t border-neutral-900/5 bg-white/80 px-5 py-4 backdrop-blur-xl sm:-mx-6 sm:px-6">
                <Button type="submit" variant="black" size="lg" leftIcon={Save} loading={save.isPending}>
                  Save profile
                </Button>
                <AnimatePresence>
                  {dirty && !save.isPending && (
                    <motion.div initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -6 }} className="flex items-center gap-3">
                      <Button
                        variant="ghost"
                        leftIcon={RotateCcw}
                        onClick={() => {
                          setDraft(saved)
                          setShowErrors(false)
                          setServerErrors({})
                        }}
                      >
                        Discard
                      </Button>
                      <span className="flex items-center gap-2 text-sm text-neutral-500">
                        <span className="size-2 rounded-full bg-amber-500" aria-hidden /> Unsaved changes
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>
                {!dirty && !save.isPending && <span className="text-sm text-neutral-500">All changes saved</span>}
              </div>
            </Card>
          </motion.div>

          <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
            <Card className="space-y-4 p-6">
              <h2 className="text-[22px] font-medium tracking-tight text-neutral-950">Your intro video</h2>
              <IntroRecorder
                intro={user.creator_intro}
                reload={async () => (await refresh())?.creator_intro ?? null}
                onChange={() => refresh()}
              />
            </Card>
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}>
              <p className="mb-2 px-1 text-sm font-medium text-neutral-500">Live preview</p>
              <ProfilePreview draft={draft} base={creator} />
              <Link to="/creators/$creatorId" params={{ creatorId: creator_id }} target="_blank" className="mt-3 flex items-center justify-center gap-1.5 text-sm font-medium text-neutral-700 hover:text-neutral-950 hover:underline">
                View public profile <ExternalLink className="size-3.5" aria-hidden />
              </Link>
            </motion.div>
          </aside>
        </form>
      )}
    </AppPage>
  )
}

// Settings-style row: label + description on the left, controls on the right.
function FormRow({ title, description, error, children }) {
  return (
    <section className="grid gap-4 py-6 md:grid-cols-[200px_minmax(0,1fr)] md:gap-8" data-error={error ? 'true' : undefined}>
      <div>
        <h2 className="text-lg font-medium tracking-tight text-neutral-950">{title}</h2>
        {description && <p className="mt-1 text-[13px] leading-relaxed text-neutral-500">{description}</p>}
        {error && (
          <p role="alert" className="mt-2 text-xs font-medium text-red-600">
            {error}
          </p>
        )}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  )
}

function ProfileSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <Skeleton className="h-[640px] rounded-card" />
      <div className="space-y-4">
        <Skeleton className="h-80 rounded-card" />
        <Skeleton className="h-32 rounded-card" />
      </div>
    </div>
  )
}
