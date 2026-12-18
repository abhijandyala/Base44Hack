// The creator's own profile (Phase 4 card 5): the same page brands and the public
// see, plus "See it as" (You / Brands I apply to / Public), Edit details, the intro
// recorder and a share link. Data: get_creator_profile (viewer "self").
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Link2, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/creatory/api'
import { cmToFtIn, defaultVisibility, ftInToCm } from '@/lib/creatory/attributes'
import { useSession } from '@/lib/creatory/session'
import { cn } from '@/lib/utils'
import { DetailsStep, PhotoStep } from '../join/CreatorSetup'
import { AppPage } from '../shell'
import { Button, ErrorState, Modal, Skeleton } from '../ui'
import CreatorProfileView, { viewAs } from './CreatorProfileView'
import { IntroRecorder } from './IntroVideo'
import { BlockedList } from '../ReportBlock'
import { EmailPrefsCard } from '../EmailPrefs'

const VIEWS = [
  { value: 'self', label: 'You' },
  { value: 'brand', label: 'Brands I apply to' },
  { value: 'public', label: 'Public' },
]

export default function Profile() {
  const { user, refresh } = useSession()
  const creator_id = user.creator_id
  const qc = useQueryClient()
  const key = ['creator-profile', creator_id, null]
  const q = useQuery({ queryKey: key, queryFn: () => api.getCreatorProfile({ creator_id }), enabled: !!creator_id })
  const [as, setAs] = useState('self')
  const [editing, setEditing] = useState(false)
  const reload = async () => {
    await Promise.all([qc.invalidateQueries({ queryKey: ['creator-profile', creator_id] }), refresh()])
  }

  const share = async () => {
    const url = `${window.location.origin}/creators/${creator_id}`
    try {
      await navigator.clipboard.writeText(url)
      toast.success('Profile link copied')
    } catch {
      toast(url)
    }
  }

  return (
    <AppPage title="Your profile">
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data ? (
        <div className="space-y-4">
          <Skeleton className="h-[380px] rounded-card" />
          <Skeleton className="h-[520px] rounded-card" />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[17px] font-medium text-neutral-900">See it as</span>
            <div role="radiogroup" aria-label="See your profile as" className="inline-flex flex-wrap gap-1 rounded-full bg-white/80 p-1 shadow-sm ring-1 ring-neutral-200/70">
              {VIEWS.map((v) => (
                <button
                  key={v.value}
                  type="button"
                  role="radio"
                  aria-checked={as === v.value}
                  onClick={() => setAs(v.value)}
                  className={cn('rounded-full px-4 py-2 text-[16px] font-medium transition', as === v.value ? 'bg-[#1269C1] text-white' : 'text-neutral-800 hover:bg-neutral-100')}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>
          <CreatorProfileView
            data={viewAs(q.data, as)}
            self={as === 'self'}
            heroActions={
              as === 'self' && (
                <div className="flex flex-wrap gap-3">
                  <Button variant="outline" leftIcon={Link2} onClick={share}>
                    Share
                  </Button>
                  <Button leftIcon={Pencil} onClick={() => setEditing(true)}>
                    Edit details
                  </Button>
                </div>
              )
            }
            introSlot={as === 'self' ? <IntroRecorder intro={user.creator_intro ?? q.data.profile.intro} reload={async () => (await refresh())?.creator_intro ?? null} onChange={reload} /> : undefined}
            ownedAction={
              as === 'self' && (
                <Link to="/creator/stuff" className="inline-flex h-10 items-center gap-2 rounded-full border border-neutral-300 bg-white px-4 text-[16px] font-medium text-neutral-900 hover:border-[#1269C1]/50">
                  <Plus className="size-4" aria-hidden /> Add or verify
                </Link>
              )
            }
          />
          {as === 'self' && user.method !== 'demo' && <BlockedList as="creator" />}
          {as === 'self' && <EmailPrefsCard side="creator" />}
          {editing && <EditDetails open onClose={() => setEditing(false)} profile={q.data.profile} onSaved={reload} />}
        </div>
      )}
    </AppPage>
  )
}

// Edit name, photo, area, age and the fit details (with who sees each). Details the
// form doesn't cover (like "how you use things") are kept as they are.
const FORM_KEYS = new Set(['height_cm', 'top_size', 'shoe_size_us'])
function EditDetails({ open, onClose, profile, onSaved }) {
  const attr = (k) => profile.attributes.find((a) => a.key === k)
  const height = attr('height_cm') ? cmToFtIn(attr('height_cm').value) : null
  const initial = () => ({
    details: { region: profile.region ?? '', age_range: profile.age_range ?? '', ft: height ? String(height.ft) : '', inch: height ? String(height.inch) : '', top_size: attr('top_size')?.value ?? '', shoe_size_us: attr('shoe_size_us')?.value ?? '' },
    vis: Object.fromEntries([...FORM_KEYS].map((k) => [k, attr(k)?.visibility ?? defaultVisibility(k)])),
  })
  const [details, setDetails] = useState(() => initial().details)
  const [vis, setVis] = useState(() => initial().vis)
  const [firstName, setFirstName] = useState(profile.first_name ?? '')
  const [photoUrl, setPhotoUrl] = useState(profile.photo_url ?? '')
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)

  const save = async () => {
    setSaving(true)
    setError(null)
    const list = []
    if (details.ft !== '') list.push({ key: 'height_cm', value: String(ftInToCm(details.ft, details.inch || 0)), visibility: vis.height_cm })
    if (details.top_size) list.push({ key: 'top_size', value: details.top_size, visibility: vis.top_size })
    if (details.shoe_size_us) list.push({ key: 'shoe_size_us', value: details.shoe_size_us, visibility: vis.shoe_size_us })
    for (const a of profile.attributes) if (!FORM_KEYS.has(a.key)) list.push(a)
    try {
      await api.saveCreatorProfile({ first_name: firstName.trim(), photo_url: photoUrl, region: details.region.trim(), age_range: details.age_range || null, attributes: list })
      await onSaved()
      toast.success('Profile saved')
      onClose()
    } catch (err) {
      setError(err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit details"
      size="lg"
      footer={
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} loading={saving} disabled={!firstName.trim() || !photoUrl}>
            Save
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <PhotoStep firstName={firstName} setFirstName={setFirstName} photoUrl={photoUrl} setPhotoUrl={setPhotoUrl} error={error} setError={setError} />
        <DetailsStep details={details} setDetails={setDetails} vis={vis} setVis={setVis} error={error} />
        {error && !error.field_errors?.first_name && !error.field_errors?.region && <p className="text-[16px] text-red-600">{error.message}</p>}
      </div>
    </Modal>
  )
}
