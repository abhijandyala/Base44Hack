// /brand/onboarding/launch?draft=<campaignId> — preview the draft campaign and launch it.
// Launch → (name modal if the account has no personal name) → "Launching…" → "Your campaign is live"
// → Go to dashboard (marks the user onboarded). No pricing or checkout: Creatory moves no money.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Check, Film, Pencil, Rocket, Send, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/creatory/api'
import { bonusLabel, CONTENT_TYPE_LABELS, platformLabel, rateLabel } from '@/lib/creatory/format'
import { useSession } from '@/lib/creatory/session'
import { Avatar, BrandLogo, Button, CoverImage, ErrorState, Field, inputClass, Modal, PlatformIcon } from '../ui'
import { AmbientBackground, CloseButton, Confetti, panelClass, Splash, useLeaveSetup } from './common'
import { clearProgress, firstName, loadProgress, patchProgress } from './store'

function AvatarStack({ creators, size = 30, max = 6 }) {
  return (
    <span className="flex -space-x-2">
      {creators.slice(0, max).map((c, i) => (
        <motion.span key={c.id} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + i * 0.05 }}>
          <Avatar name={c.name} color={c.avatar_color} src={c.cover_url ?? undefined} size={size} className="rounded-full ring-2 ring-white" />
        </motion.span>
      ))}
    </span>
  )
}

const outlinePill = 'inline-flex items-center gap-1.5 rounded-full border border-white/50 px-3 py-1 text-xs font-medium text-white backdrop-blur'

// Photo card with overlaid copy (reference "highlights" card). Brand-new campaigns may have no
// cover photo yet: CoverImage falls back to the gradient.
function CampaignPhotoCard({ campaign, className, top, children }) {
  return (
    <CoverImage seed={campaign.cover_seed} image={campaign.cover_url ?? undefined} className={cn('rounded-[32px] shadow-[0_24px_60px_-24px_rgba(40,30,80,0.45)]', className)}>
      <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/10 to-black/75" aria-hidden />
      <div className="relative flex h-full flex-col p-5 text-left text-white sm:p-6">
        <div className="flex items-start justify-between gap-3">{top}</div>
        <div className="mt-auto">{children}</div>
      </div>
    </CoverImage>
  )
}

function PreviewCard({ campaign, creators, onEdit }) {
  return (
    <CampaignPhotoCard
      campaign={campaign}
      className="h-[440px]"
      top={
        <>
          <span className="flex min-w-0 items-center gap-2.5">
            <BrandLogo brand={campaign.brand} size={36} className="rounded-full ring-2 ring-white/70" />
            <span className="break-words text-sm font-medium text-white/90">{campaign.brand?.name}</span>
          </span>
          <button
            type="button"
            onClick={onEdit}
            aria-label="Edit campaign details"
            className="grid size-10 shrink-0 place-items-center rounded-2xl border border-white/50 bg-white/20 text-white backdrop-blur transition hover:bg-white/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <Pencil className="size-5" strokeWidth={1.7} aria-hidden />
          </button>
        </>
      }
    >
      <h2 className="text-[28px] font-medium leading-[1.1] tracking-tight">{campaign.title}</h2>
      <p className="mt-2 line-clamp-2 text-sm text-white/80">{campaign.description}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <span className={outlinePill}>{rateLabel(campaign.rate)}</span>
        {bonusLabel(campaign.rate) && <span className={outlinePill}>{bonusLabel(campaign.rate)}</span>}
        <span className={outlinePill}>{CONTENT_TYPE_LABELS[campaign.content_type] ?? 'UGC video'}</span>
        {campaign.platforms.map((p) => (
          <span key={p} className={cn(outlinePill, 'pl-1')}>
            <PlatformIcon platform={p} size={20} interactive={false} /> {platformLabel(p)}
          </span>
        ))}
      </div>
      {creators.length > 0 && (
        <div className="mt-4 flex items-center gap-2.5">
          <AvatarStack creators={creators} size={28} max={5} />
          <span className="text-sm font-medium text-white">{creators.length} invited on launch</span>
        </div>
      )}
    </CampaignPhotoCard>
  )
}

function EditModal({ open, campaign, onClose, onSaved }) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  useEffect(() => {
    if (open && campaign) {
      setTitle(campaign.title)
      setDescription(campaign.description)
    }
  }, [open, campaign])
  const save = useMutation({
    mutationFn: () =>
      api.updateCampaign({
        campaign_id: campaign.id,
        title: title.trim(),
        description: description.trim(),
      }),
    onSuccess: () => {
      onSaved()
      onClose()
      toast.success('Campaign updated.')
    },
    onError: (e) => toast.error(e.message),
  })
  const valid = title.trim().length > 2 && description.trim().length > 5
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit campaign"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="black" disabled={!valid} loading={save.isPending} onClick={() => save.mutate()}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Campaign name" required>
          {(p) => <input {...p} value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />}
        </Field>
        <Field label="What creators will do" required>
          {(p) => <textarea {...p} rows={4} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />}
        </Field>
      </div>
    </Modal>
  )
}

function NameModal({ open, onClose, onSave, brandName }) {
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const submit = (e) => {
    e.preventDefault()
    if (name.trim().length < 2) return
    setSaving(true)
    setTimeout(() => {
      onSave(name.trim())
      setSaving(false)
    }, 450)
  }
  return (
    <Modal open={open} onClose={saving ? undefined : onClose} title="Add your name" size="sm">
      <form onSubmit={submit}>
        <p className="text-sm text-neutral-500">Invites and messages are sent from you. Creators see your name next to {brandName || 'your company'}.</p>
        <Field label="Your name" className="mt-4">
          {(p) => <input {...p} autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Your personal name" autoComplete="name" disabled={saving} className={inputClass} />}
        </Field>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="black" loading={saving} disabled={name.trim().length < 2}>
            {saving ? 'Saving…' : 'Save & continue'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function LiveScreen({ campaign, creators, onFinish }) {
  const steps = [
    {
      icon: Send,
      title: creators.length ? `${creators.length} invites are on their way` : 'Your listing is on the marketplace',
      text: creators.length ? 'Creators you picked get a note from you right now.' : 'Creators can find it and apply today.',
    },
    {
      icon: Users,
      title: 'Applicants roll in',
      text: 'Review and accept them from Applicants.',
    },
    {
      icon: Film,
      title: 'Videos come to you for review',
      text: 'Approve them or ask for changes in Submissions.',
    },
  ]
  return (
    <motion.div
      key="live"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="relative mx-auto flex max-w-[600px] flex-col items-center px-5 pb-20 pt-20 text-center sm:pt-24"
    >
      <div className="relative">
        <motion.span
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{
            type: 'spring',
            stiffness: 380,
            damping: 16,
            delay: 0.1,
          }}
          className="grid size-12 place-items-center text-neutral-900"
        >
          <Check className="size-10" strokeWidth={2} aria-hidden />
        </motion.span>
        <Confetti count={36} />
      </div>
      <h1 className="mt-4 text-[34px] font-medium tracking-tight text-neutral-950">Your campaign is live</h1>
      <p className="mt-1 text-sm text-neutral-500">New campaigns usually see their first applicants within a day.</p>

      <motion.div initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: 0.15, duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="mt-7 w-full">
        <CampaignPhotoCard
          campaign={campaign}
          className="h-[300px]"
          top={
            <>
              <span className={cn(outlinePill, 'bg-white/15')}>
                <motion.span className="size-1.5 rounded-full bg-green-400" animate={{ opacity: [1, 0.3, 1] }} transition={{ duration: 1.6, repeat: Infinity }} />
                Live
              </span>
              <span className={outlinePill}>{rateLabel(campaign.rate)}</span>
            </>
          }
        >
          <p className="text-sm text-white/80">{campaign.brand?.name}</p>
          <h2 className="mt-1 text-[26px] font-medium leading-[1.1] tracking-tight">{campaign.title}</h2>
          <div className="mt-4 flex items-center justify-between gap-3">
            {creators.length > 0 ? (
              <span className="flex items-center gap-2.5">
                <AvatarStack creators={creators} size={30} max={6} />
                <span className="text-sm font-medium">{creators.length} invited</span>
              </span>
            ) : (
              <span className={outlinePill}>On the marketplace</span>
            )}
            <button
              type="button"
              onClick={() => onFinish('/brand/campaigns')}
              aria-label="See my campaigns"
              className="grid size-10 shrink-0 place-items-center rounded-2xl border border-white/50 bg-white/20 text-white backdrop-blur transition hover:bg-white/35"
            >
              <ArrowRight className="size-5" strokeWidth={1.7} aria-hidden />
            </button>
          </div>
        </CampaignPhotoCard>
      </motion.div>

      <div className={cn(panelClass, 'mt-3 w-full p-5 text-left sm:p-6')}>
        <h2 className="text-lg font-medium tracking-tight text-neutral-950">What happens next</h2>
        <ol className="mt-2 divide-y divide-neutral-900/5">
          {steps.map((s, i) => (
            <motion.li key={s.title} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.35 + i * 0.08 }} className="flex items-center gap-3 py-3">
              <s.icon className="size-6 shrink-0 text-neutral-900" strokeWidth={1.7} aria-hidden />
              <span>
                <span className="block text-sm font-medium text-neutral-950">{s.title}</span>
                <span className="block text-[13px] text-neutral-500">{s.text}</span>
              </span>
            </motion.li>
          ))}
        </ol>
      </div>
      <Button variant="dark" size="lg" rightIcon={ArrowRight} onClick={() => onFinish('/brand')} className="mt-5 w-full">
        Go to dashboard
      </Button>
      <button type="button" onClick={() => onFinish('/brand/campaigns')} className="mt-3 text-sm font-medium text-neutral-500 hover:text-neutral-950">
        See my campaigns
      </button>
    </motion.div>
  )
}

export default function Launch() {
  const { user, updateUser } = useSession()
  const search = useSearch({ strict: false })
  const navigate = useNavigate()
  const qc = useQueryClient()
  const leave = useLeaveSetup()
  const progress = useMemo(() => loadProgress(user.id), [user.id])
  const draft = search.draft || progress.campaign_id
  const [phase, setPhase] = useState('ready') // ready | launching | live
  const [nameOpen, setNameOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)

  useEffect(() => {
    if (!draft) navigate({ to: '/brand/onboarding', replace: true })
  }, [draft, navigate])

  const campaignQ = useQuery({
    queryKey: ['campaign', draft],
    queryFn: () => api.getCampaign({ campaign_id: draft }),
    enabled: !!draft,
  })
  const appsQ = useQuery({
    queryKey: ['applications', { campaign_id: draft, status: 'invited' }],
    queryFn: () => api.listApplications({ campaign_id: draft, status: 'invited' }),
    enabled: !!draft,
  })
  const campaign = campaignQ.data?.campaign
  const creators = (appsQ.data?.applications ?? []).map((a) => a.creator).filter(Boolean)

  // Already launched (e.g. reload on the success screen).
  useEffect(() => {
    if (campaign && progress.launched && campaign.status === 'active') setPhase('live')
  }, [campaign, progress.launched])

  const launch = useMutation({
    mutationFn: async () => {
      const [r] = await Promise.all([
        api.updateCampaign({
          campaign_id: draft,
          status: 'active',
          is_on_marketplace: true,
          starts_at: new Date().toISOString(),
        }),
        new Promise((res) => setTimeout(res, 1300)),
      ])
      return r
    },
    onMutate: () => setPhase('launching'),
    onSuccess: () => {
      patchProgress(user.id, { launched: true })
      qc.invalidateQueries()
      setPhase('live')
    },
    onError: (e) => {
      setPhase('ready')
      toast.error(e?.message ?? 'Could not launch. Try again.')
    },
  })

  const needsName = !firstName(user.name)
  const start = () => (needsName ? setNameOpen(true) : launch.mutate())
  const finish = (to) => {
    updateUser({ onboarded: true })
    clearProgress()
    navigate({ to })
  }

  const loading = campaignQ.isLoading || appsQ.isLoading
  const names = creators.map((c) => firstName(c.name)).filter(Boolean)
  const micro = names.length ? `${names.slice(0, 2).join(', ')}${names.length > 2 ? ` + ${names.length - 2} more` : ''} get their invites the moment you launch.` : 'You can invite more creators any time from Discover.'

  return (
    <div className="relative min-h-screen">
      <AmbientBackground />
      <AnimatePresence>{loading && <Splash key="splash" />}</AnimatePresence>
      <div className="fixed left-3 top-3 z-20 sm:left-5 sm:top-5">
        <CloseButton onClick={phase === 'live' ? () => finish('/brand') : leave.ask} />
      </div>

      {campaignQ.error ? (
        <div className="relative mx-auto max-w-md px-5 pt-32">
          <ErrorState error={campaignQ.error} onRetry={() => campaignQ.refetch()} />
        </div>
      ) : (
        campaign && (
          <AnimatePresence mode="wait">
            {phase === 'live' ? (
              <LiveScreen key="live" campaign={campaign} creators={creators} onFinish={finish} />
            ) : (
              <motion.div
                key="launch"
                exit={{
                  opacity: 0,
                  y: -16,
                  filter: 'blur(6px)',
                  transition: { duration: 0.3 },
                }}
                className="relative mx-auto flex max-w-[500px] flex-col items-center px-5 pb-20 pt-20 sm:pt-24"
              >
                <motion.h1
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45 }}
                  className="text-center text-[34px] font-medium leading-[1.08] tracking-[-0.03em] text-neutral-950 sm:text-[44px]"
                >
                  Your next campaign
                  <br />
                  <span className="text-neutral-400">begins right here.</span>
                </motion.h1>
                <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className="mt-4 text-center text-[16px] text-neutral-500">
                  {creators.length ? `Launch it and send invites to the ${creators.length} creators you picked.` : 'Launch it and creators can start applying today.'}
                </motion.p>
                <motion.div
                  initial={{ opacity: 0, y: 24, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    delay: 0.15,
                    duration: 0.5,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="mt-8 w-full"
                >
                  <PreviewCard campaign={campaign} creators={creators} onEdit={() => setEditOpen(true)} />
                </motion.div>
                <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="mt-6 w-full">
                  <Button variant="black" size="lg" leftIcon={Rocket} loading={phase === 'launching'} onClick={start} className="h-[52px] w-full text-[16px] shadow-[0_10px_24px_-8px_rgba(0,0,0,0.45)]">
                    {phase === 'launching' ? 'Launching…' : 'Launch campaign'}
                  </Button>
                  <p className="mt-3 text-center text-[13px] text-neutral-500">{micro}</p>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        )
      )}

      <NameModal
        open={nameOpen}
        brandName={campaign?.brand?.name}
        onClose={() => setNameOpen(false)}
        onSave={(name) => {
          updateUser({ name })
          setNameOpen(false)
          launch.mutate()
        }}
      />
      <EditModal open={editOpen} campaign={campaign} onClose={() => setEditOpen(false)} onSaved={() => qc.invalidateQueries({ queryKey: ['campaign', draft] })} />
      {leave.modal}
    </div>
  )
}
