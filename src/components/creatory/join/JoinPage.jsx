// /join?side=brand|creator — setup for a real account.
// Brand (Phase 3): BrandSetup — website → confirm the basics → invite the team.
// Creator (Phase 2): first name + photo → save_creator_profile; Phase 4 replaces it.
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ArrowRight, Camera } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '@/lib/creatory/api'
import { homeFor, useSession } from '@/lib/creatory/session'
import { Logo, SideSwitcher } from '../shell'
import { Button, Field, inputClass, Spinner } from '../ui'
import BrandSetup from './BrandSetup'

export default function JoinPage() {
  const search = useSearch({ strict: false })
  const side = search.side === 'brand' ? 'brand' : 'creator'
  const { user, ready, refresh, signInWithBase44 } = useSession()
  const navigate = useNavigate()

  useEffect(() => {
    if (!ready) return
    if (!user) signInWithBase44(side)
    else if (user.method === 'demo') navigate({ to: homeFor(user), replace: true })
    else if (user.role === side && user.onboarded) navigate({ to: homeFor(user), replace: true })
  }, [ready, user, side, navigate, signInWithBase44])

  const done = async () => {
    const next = await refresh(side)
    navigate({ to: homeFor(next ?? user) })
  }

  if (!ready || !user || user.method === 'demo') {
    return (
      <div className="creatory-bg grid min-h-screen place-items-center">
        <Spinner className="size-6" />
      </div>
    )
  }

  return (
    <div className="creatory-bg flex min-h-screen flex-col text-neutral-900">
      <header className="flex h-[72px] items-center justify-between px-5 sm:px-8 lg:px-12">
        <Logo />
        <SideSwitcher />
      </header>
      <main id="main" className="flex flex-1 flex-col px-5 pb-16 pt-6 sm:px-8 lg:px-12">
        {side === 'brand' ? (
          <BrandSetup existing={user.brands?.find((b) => b.status === 'onboarding') ?? null} onDone={done} />
        ) : (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="space-y-6">
              <h1 className="text-[40px] font-medium leading-[1.08] tracking-tight text-neutral-950 sm:text-[56px]">Set up your creator profile</h1>
              <div className="rounded-card border border-white/80 bg-white/90 p-6 shadow-sm">
                <CreatorForm user={user} onDone={done} />
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}

const fieldError = (error, field) => error?.field_errors?.[field] ?? null

function CreatorForm({ user, onDone }) {
  const [firstName, setFirstName] = useState(user.has_creator ? user.name : (user.name || '').split(/[\s@]/)[0])
  const [photoUrl, setPhotoUrl] = useState(user.photo_url ?? '')
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)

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

  const submit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await api.saveCreatorProfile({ first_name: firstName.trim(), photo_url: photoUrl })
      await onDone()
    } catch (err) {
      setError(err)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <label className="flex cursor-pointer items-center gap-4">
        {photoUrl ? (
          <img src={photoUrl} alt="" className="size-20 rounded-full object-cover" />
        ) : (
          <span className="grid size-20 place-items-center rounded-full bg-neutral-100 text-neutral-500">
            {uploading ? <Spinner className="size-5" /> : <Camera className="size-6" aria-hidden />}
          </span>
        )}
        <span className="text-[17px] font-medium text-neutral-950">{photoUrl ? 'Change photo' : 'Add a photo of you'}</span>
        <input type="file" accept="image/*" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
      </label>
      {fieldError(error, 'photo_url') && <p className="text-[15px] text-red-600">{fieldError(error, 'photo_url')}</p>}
      <Field label="First name" error={fieldError(error, 'first_name')} required>
        {(props) => <input {...props} value={firstName} onChange={(e) => setFirstName(e.target.value)} maxLength={40} autoComplete="given-name" placeholder="Maya" className={inputClass} />}
      </Field>
      {error && !error.field_errors?.first_name && !error.field_errors?.photo_url && <p className="text-[15px] text-red-600">{error.message}</p>}
      <Button type="submit" variant="black" size="lg" className="w-full" loading={saving} rightIcon={ArrowRight} disabled={!firstName.trim() || !photoUrl || uploading}>
        Start earning
      </Button>
    </form>
  )
}
