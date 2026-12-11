// Job workspace: the brief on the left, the "Submit your video" card and submission history on
// the right. Applications that aren't accepted yet show their state instead of the upload form.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  CalendarDays,
  Check,
  Clock,
  ExternalLink,
  Film,
  Hourglass,
  Mail,
  MapPin,
  MessageSquare,
  PartyPopper,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
  Users,
  XCircle,
} from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { bonusLabel, CONTENT_TYPE_LABELS, formatCompact, formatDate, platformLabel, rateLabel, timeAgo } from '@/lib/creatory/format'
import { useSession } from '@/lib/creatory/session'
import { AppPage } from '../shell'
import { BrandLogo, Button, Card, CoverImage, EmptyState, ErrorState, inputClass, Pill, PlatformIcon, ProgressBar, Skeleton, stagger, VideoThumb } from '../ui'
import { deliverableProgress, jobStage, StagePill, SubmissionPill } from './shared'

const MAX_BYTES = 200 * 1024 * 1024
const CAPTION_MAX = 2200
const ACCEPTED_TYPES = ['video/mp4', 'video/quicktime']

const formatSize = (b) => (b >= 1024 * 1024 ? `${(b / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)

export default function JobWorkspace() {
  const { campaignId } = useParams({ strict: false })
  const { user } = useSession()
  const creator_id = user.creator_id

  const camp = useQuery({ queryKey: ['campaign', campaignId, { creator_id }], queryFn: () => api.getCampaign({ campaign_id: campaignId, creator_id }) })
  const subsQ = useQuery({ queryKey: ['submissions', { creator_id, campaign_id: campaignId }], queryFn: () => api.listSubmissions({ creator_id, campaign_id: campaignId }) })

  const campaign = camp.data?.campaign
  const application = camp.data?.my_application
  const subs = subsQ.data?.submissions ?? []
  const stage = application ? jobStage({ ...application, campaign }, subs) : 'none'
  const prog = deliverableProgress(campaign, subs)

  if (camp.isError) {
    return (
      <AppPage title="Job" subtitle="My jobs">
        {camp.error?.code === 'not_found' ? (
          <EmptyState
            icon={Search}
            title="This campaign isn't available"
            description={camp.error.message}
            action={
              <Link to="/creator/jobs">
                <Button variant="black">Back to my jobs</Button>
              </Link>
            }
          />
        ) : (
          <ErrorState error={camp.error} onRetry={() => camp.refetch()} />
        )}
      </AppPage>
    )
  }

  return (
    <AppPage
      title={campaign?.title ?? 'Loading job…'}
      subtitle={campaign ? `${campaign.brand?.name} · ${CONTENT_TYPE_LABELS[campaign.content_type] ?? campaign.content_type}` : ' '}
      actions={
        campaign && (
          <Link to="/creator/messages" search={{ brand: campaign.brand_id }}>
            <Button variant="outline" leftIcon={MessageSquare}>
              <span className="hidden sm:inline">Message brand</span>
              <span className="sm:hidden">Message</span>
            </Button>
          </Link>
        )
      }
    >
      <div className="mx-auto max-w-[1200px]">
        <Link to="/creator/jobs" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-neutral-500 hover:text-neutral-900">
          <ArrowLeft className="size-4" aria-hidden /> My jobs
        </Link>

        {!campaign ? (
          <WorkspaceSkeleton />
        ) : (
          <motion.div variants={stagger.container} initial="hidden" animate="show" className="space-y-6">
            <motion.div variants={stagger.item}>
              <JobHeader campaign={campaign} stage={stage} />
            </motion.div>
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
              <div className="min-w-0 space-y-6">
                <motion.div variants={stagger.item}>
                  <Section title="Brief">
                    <p className="whitespace-pre-line text-[15px] leading-relaxed text-neutral-700">{campaign.description}</p>
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {campaign.categories.map((c) => (
                        <Pill key={c}>{c}</Pill>
                      ))}
                    </div>
                  </Section>
                </motion.div>
                <motion.div variants={stagger.item}>
                  <Deliverables campaign={campaign} subs={subs} prog={prog} />
                </motion.div>
                <motion.div variants={stagger.item}>
                  <Requirements campaign={campaign} />
                </motion.div>
              </div>
              <div className="space-y-6">
                <motion.div variants={stagger.item}>
                  {stage === 'accepted' || stage === 'completed' ? (
                    <SubmitCard key={campaign.id} campaign={campaign} creatorId={creator_id} latest={subs[0]} prog={prog} />
                  ) : (
                    <StateCard stage={stage} campaign={campaign} application={application} creatorId={creator_id} />
                  )}
                </motion.div>
                {(subs.length > 0 || subsQ.isPending) && (
                  <motion.div variants={stagger.item}>
                    <History subsQ={subsQ} subs={subs} brandName={campaign.brand?.name} />
                  </motion.div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </div>
    </AppPage>
  )
}

function Section({ title, aside, children, className }) {
  return (
    <Card className={cn('p-5', className)}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-[17px] font-semibold text-neutral-950">{title}</h2>
        {aside}
      </div>
      {children}
    </Card>
  )
}

function JobHeader({ campaign, stage }) {
  return (
    <Card className="overflow-hidden">
      <CoverImage seed={campaign.cover_seed} className="h-24 sm:h-28" />
      <div className="flex flex-col gap-4 px-5 pb-5 sm:flex-row sm:items-end">
        <BrandLogo brand={campaign.brand} size={64} className="-mt-8 rounded-2xl ring-4 ring-white" />
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-semibold tracking-tight text-neutral-950">{campaign.title}</h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-neutral-500">
            <span className="flex items-center gap-1 font-medium text-neutral-800">
              {campaign.brand?.name}
              {campaign.brand?.is_verified && <BadgeCheck className="size-4 text-blue-500" aria-label="Verified brand" />}
            </span>
            <span>·</span>
            <span>{CONTENT_TYPE_LABELS[campaign.content_type]}</span>
            <span className="flex -space-x-1">
              {campaign.platforms.map((p) => (
                <PlatformIcon key={p} platform={p} size={18} />
              ))}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          {stage !== 'none' && <StagePill stage={stage} />}
          <div className="rounded-xl border border-zinc-200 px-3 py-1.5 text-right">
            <p className="text-sm font-bold leading-tight">{rateLabel(campaign.rate)}</p>
            {bonusLabel(campaign.rate) && <p className="text-[11px] font-semibold text-neutral-500">{bonusLabel(campaign.rate)}</p>}
          </div>
        </div>
      </div>
    </Card>
  )
}

function Deliverables({ campaign, subs, prog }) {
  let remaining = prog.approved
  const rows = campaign.deliverables.map((d) => {
    const done = Math.min(d.count, remaining)
    remaining -= done
    return { ...d, done }
  })
  const inReview = subs.filter((s) => s.status === 'in_review').length
  return (
    <Section
      title="Deliverables"
      aside={
        <span className="text-sm font-semibold text-neutral-500">
          {prog.approved}/{prog.total} approved
        </span>
      }
    >
      <ProgressBar value={prog.approved} max={prog.total || 1} className="mb-4" />
      <ul className="space-y-2.5">
        {rows.map((d) => (
          <li key={d.platform} className="flex items-center gap-3 rounded-xl border border-zinc-100 bg-zinc-50/60 px-3 py-2.5">
            <PlatformIcon platform={d.platform} size={24} />
            <span className="flex-1 text-sm font-medium text-neutral-900">
              {d.count} {platformLabel(d.platform)} video{d.count > 1 ? 's' : ''}
            </span>
            <span className="flex gap-1" aria-label={`${d.done} of ${d.count} approved`}>
              {Array.from({ length: d.count }, (_, i) => (
                <span key={i} className={cn('grid size-6 place-items-center rounded-full border', i < d.done ? 'border-green-500 bg-green-500 text-white' : 'border-zinc-300 bg-white')}>
                  {i < d.done && <Check className="size-3.5" aria-hidden />}
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
      {inReview > 0 && (
        <p className="mt-3 flex items-center gap-1.5 text-[13px] text-orange-700">
          <Clock className="size-4" aria-hidden /> {inReview} video{inReview > 1 ? 's' : ''} waiting for the brand's review
        </p>
      )}
    </Section>
  )
}

function Requirements({ campaign }) {
  const r = campaign.requirements ?? {}
  const rows = [
    { icon: Users, label: 'Minimum followers', value: r.min_followers ? formatCompact(r.min_followers) : 'Any' },
    { icon: MapPin, label: 'Creator location', value: r.locations?.length ? r.locations.join(', ') : 'Anywhere' },
    { icon: BadgeCheck, label: 'Age', value: r.age_min ? `${r.age_min}+` : 'Any' },
    { icon: CalendarDays, label: 'Starts', value: formatDate(campaign.starts_at) },
    { icon: Hourglass, label: 'Ends', value: formatDate(campaign.ends_at) },
    { icon: Film, label: 'Creator spots', value: `${campaign.creators_count ?? 0} of ${campaign.spots} filled` },
  ]
  return (
    <Section title="Requirements & dates">
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center gap-3">
            <span className="grid size-8 place-items-center rounded-lg bg-zinc-100 text-neutral-600">
              <row.icon className="size-4" aria-hidden />
            </span>
            <div>
              <dt className="text-xs text-neutral-500">{row.label}</dt>
              <dd className="text-sm font-semibold text-neutral-900">{row.value}</dd>
            </div>
          </div>
        ))}
      </dl>
    </Section>
  )
}

// ---------- Upload + submit ----------
function SubmitCard({ campaign, creatorId, latest, prog }) {
  const qc = useQueryClient()
  const inputId = useId()
  const inputRef = useRef(null)
  const [file, setFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState(null)
  const [caption, setCaption] = useState('')
  const [fileError, setFileError] = useState('')
  const [phase, setPhase] = useState('idle') // idle | uploading | submitting
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState(null)
  const [uploaded, setUploaded] = useState(null) // { file, video_ref } so a retry skips the re-upload
  const [dragging, setDragging] = useState(false)
  const busy = phase !== 'idle'

  useEffect(() => () => previewUrl && URL.revokeObjectURL(previewUrl), [previewUrl])

  const pick = (f) => {
    if (!f) return
    const okType = ACCEPTED_TYPES.includes(f.type) || /\.(mp4|mov)$/i.test(f.name)
    if (!okType) return setFileError('Use an MP4 or MOV video.')
    if (f.size > MAX_BYTES) return setFileError(`That file is ${formatSize(f.size)}. The limit is 200 MB.`)
    setFileError('')
    setError(null)
    setFile(f)
    setPreviewUrl(URL.createObjectURL(f))
  }
  const clearFile = () => {
    setFile(null)
    setPreviewUrl(null)
    if (inputRef.current) inputRef.current.value = ''
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!file) return setFileError('Add your video first.')
    if (caption.length > CAPTION_MAX) return
    setError(null)
    try {
      let video_ref = uploaded?.file === file ? uploaded.video_ref : null
      if (!video_ref) {
        setPhase('uploading')
        setProgress(0)
        ;({ video_ref } = await api.uploadVideo({ file, onProgress: setProgress }))
        setUploaded({ file, video_ref })
      }
      setPhase('submitting')
      await api.submitContent({ campaign_id: campaign.id, creator_id: creatorId, video_ref, caption: caption.trim() })
      toast.success('Video sent. The brand will review it soon.')
      clearFile()
      setCaption('')
      setUploaded(null)
      qc.invalidateQueries()
    } catch (err) {
      // Keep the file and caption so the creator can retry.
      setError(err)
      if (err.field_errors?.file) setFileError(err.field_errors.file)
    } finally {
      setPhase('idle')
    }
  }

  const changes = latest?.status === 'changes_requested'
  const title = prog.done ? 'Submit an extra video' : changes ? 'Upload a new version' : 'Submit your video'

  return (
    <Card className="p-5">
      <h2 className="text-[17px] font-semibold text-neutral-950">{title}</h2>
      <p className="mt-0.5 text-[13px] text-neutral-500">MP4 or MOV, up to 200 MB. Vertical 9:16 works best.</p>

      {prog.done && (
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800">
          <PartyPopper className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>Every deliverable is approved. Nice work.</span>
        </div>
      )}
      {changes && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-red-800">
            <AlertCircle className="size-4" aria-hidden /> {campaign.brand?.name} asked for changes
          </p>
          {latest.feedback && <blockquote className="mt-1.5 border-l-2 border-red-300 pl-3 text-sm italic text-red-900">“{latest.feedback}”</blockquote>}
        </div>
      )}
      {latest?.status === 'in_review' && !prog.done && (
        <p className="mt-4 flex items-start gap-2 rounded-xl bg-orange-50 p-3 text-[13px] text-orange-800">
          <Clock className="mt-0.5 size-4 shrink-0" aria-hidden /> Your latest video is in review. You can send the next deliverable now.
        </p>
      )}

      <form onSubmit={submit} className="mt-4 space-y-4" noValidate>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept="video/mp4,video/quicktime,.mp4,.mov"
          className="sr-only"
          onChange={(e) => pick(e.target.files?.[0])}
          disabled={busy}
          aria-describedby={fileError ? `${inputId}-err` : undefined}
        />
        <AnimatePresence mode="wait" initial={false}>
          {file ? (
            <motion.div key="file" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="rounded-2xl border border-zinc-200 p-3">
              <div className="flex gap-3">
                {previewUrl && <video src={previewUrl} controls playsInline muted className="aspect-[9/16] w-28 shrink-0 rounded-xl bg-black object-cover" />}
                <div className="flex min-w-0 flex-1 flex-col">
                  <p className="truncate text-sm font-semibold text-neutral-900" title={file.name}>
                    {file.name}
                  </p>
                  <p className="text-xs text-neutral-500">{formatSize(file.size)}</p>
                  {uploaded?.file === file && (
                    <p className="mt-1 flex items-center gap-1 text-xs font-medium text-green-700">
                      <Check className="size-3.5" aria-hidden /> Uploaded
                    </p>
                  )}
                  <div className="mt-auto flex flex-wrap gap-2 pt-3">
                    <Button variant="outline" size="sm" leftIcon={RefreshCw} disabled={busy} onClick={() => inputRef.current?.click()}>
                      Replace
                    </Button>
                    <Button variant="ghost" size="sm" leftIcon={Trash2} disabled={busy} onClick={clearFile} aria-label="Remove video">
                      Remove
                    </Button>
                  </div>
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.button
              key="drop"
              type="button"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragging(false)
                pick(e.dataTransfer.files?.[0])
              }}
              className={cn(
                'group flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-9 text-center transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/20',
                dragging ? 'border-blue-500 bg-blue-50' : fileError ? 'border-red-300 bg-red-50/50' : 'border-zinc-300 bg-zinc-50 hover:border-zinc-400 hover:bg-zinc-100/60',
              )}
            >
              <motion.span animate={dragging ? { y: -4, scale: 1.08 } : { y: 0, scale: 1 }} className={cn('grid size-12 place-items-center rounded-full bg-white shadow-sm', dragging ? 'text-blue-500' : 'text-neutral-500')}>
                <UploadCloud className="size-6" aria-hidden />
              </motion.span>
              <span className="mt-3 text-sm font-semibold text-neutral-900">{dragging ? 'Drop to add your video' : 'Drag your video here'}</span>
              <span className="mt-0.5 text-[13px] text-neutral-500">
                or <span className="font-semibold text-blue-600 underline-offset-2 group-hover:underline">choose a file</span>
              </span>
            </motion.button>
          )}
        </AnimatePresence>
        {fileError && (
          <p id={`${inputId}-err`} role="alert" className="text-xs font-medium text-red-600">
            {fileError}
          </p>
        )}

        <div className="space-y-1.5">
          <label htmlFor={`${inputId}-caption`} className="block text-sm font-semibold text-neutral-900">
            Caption
          </label>
          <div className="relative">
            <textarea
              id={`${inputId}-caption`}
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="What's in the video, and anything the brand should know."
              disabled={busy}
              aria-invalid={caption.length > CAPTION_MAX || undefined}
              className={cn(inputClass, 'resize-none pb-6')}
            />
            <span className={cn('absolute bottom-2 right-3 text-[11px] tabular-nums', caption.length > CAPTION_MAX ? 'font-semibold text-red-600' : 'text-neutral-400')}>
              {caption.length}/{CAPTION_MAX}
            </span>
          </div>
        </div>

        <AnimatePresence>
          {busy && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
              <div className="flex items-center justify-between pb-1.5 text-xs font-medium text-neutral-600">
                <span>{phase === 'uploading' ? 'Uploading video…' : 'Sending to the brand…'}</span>
                <span className="tabular-nums">{phase === 'uploading' ? `${progress}%` : ''}</span>
              </div>
              <ProgressBar value={phase === 'uploading' ? progress : 100} />
            </motion.div>
          )}
        </AnimatePresence>

        {error && !error.field_errors?.file && <ErrorState error={error} />}

        <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!file || caption.length > CAPTION_MAX}>
          {busy ? (phase === 'uploading' ? 'Uploading…' : 'Submitting…') : error ? 'Try again' : 'Submit for review'}
        </Button>
      </form>
    </Card>
  )
}

// ---------- States before acceptance ----------
function StateCard({ stage, campaign, application, creatorId }) {
  const qc = useQueryClient()
  const accept = useMutation({
    mutationFn: () => api.applyToCampaign({ campaign_id: campaign.id, creator_id: creatorId }),
    onSuccess: () => {
      toast.success("Invite accepted. You're on the job.")
      qc.invalidateQueries()
    },
    onError: (err) => toast.error(err.message),
  })
  const listing = (
    <Link to="/creator/marketplace/$campaignId" params={{ campaignId: campaign.id }}>
      <Button variant="outline" rightIcon={ExternalLink}>
        View listing
      </Button>
    </Link>
  )
  const config = {
    applied: {
      icon: Hourglass,
      tone: 'bg-blue-50 text-blue-600',
      title: 'Applied — waiting for the brand',
      body: `${campaign.brand?.name} is reviewing applicants. You'll be able to upload here as soon as they accept you.`,
      actions: listing,
    },
    invited: {
      icon: Mail,
      tone: 'bg-violet-50 text-violet-600',
      title: `${campaign.brand?.name} invited you`,
      body: 'Accept the invite to unlock the upload form and start filming.',
      actions: (
        <>
          {listing}
          <Button loading={accept.isPending} onClick={() => accept.mutate()}>
            Accept invite
          </Button>
        </>
      ),
    },
    rejected: {
      icon: XCircle,
      tone: 'bg-zinc-100 text-neutral-500',
      title: 'Not selected this time',
      body: 'The brand went with other creators for this one. Similar campaigns open every week.',
      actions: (
        <Link to="/creator/marketplace" search={{ category: campaign.categories[0] }}>
          <Button variant="black">Find similar campaigns</Button>
        </Link>
      ),
    },
    none: {
      icon: Search,
      tone: 'bg-zinc-100 text-neutral-500',
      title: "You haven't applied yet",
      body: 'Apply from the listing. Once the brand accepts you, this becomes your workspace.',
      actions: (
        <Link to="/creator/marketplace/$campaignId" params={{ campaignId: campaign.id }}>
          <Button>View listing and apply</Button>
        </Link>
      ),
    },
  }[stage] ?? {}
  const Icon = config.icon ?? Hourglass
  return (
    <Card className="p-5">
      <span className={cn('grid size-11 place-items-center rounded-full', config.tone)}>
        <Icon className="size-5" aria-hidden />
      </span>
      <h2 className="mt-3 text-[17px] font-semibold text-neutral-950">{config.title}</h2>
      <p className="mt-1 text-sm text-neutral-500">{config.body}</p>
      {stage === 'applied' && application?.pitch && (
        <div className="mt-4 rounded-xl bg-zinc-50 p-3">
          <p className="text-xs font-semibold text-neutral-500">Your pitch · {timeAgo(application.created_at)}</p>
          <p className="mt-1 text-sm text-neutral-800">“{application.pitch}”</p>
        </div>
      )}
      <div className="mt-5 flex flex-wrap gap-2">{config.actions}</div>
    </Card>
  )
}

// ---------- Submission history ----------
function History({ subsQ, subs, brandName }) {
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-4">
        <h2 className="text-[17px] font-semibold text-neutral-950">Your submissions</h2>
        <span className="text-sm text-neutral-500">{subs.length}</span>
      </div>
      {subsQ.isError ? (
        <div className="p-4">
          <ErrorState error={subsQ.error} onRetry={() => subsQ.refetch()} />
        </div>
      ) : subsQ.isPending ? (
        <div className="space-y-4 p-4">
          {[0, 1].map((i) => (
            <div key={i} className="flex gap-3">
              <Skeleton className="h-[85px] w-12" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-3 w-4/5" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <ul className="divide-y divide-zinc-100">
          <AnimatePresence initial={false}>
            {subs.map((s) => (
              <motion.li key={s.id} layout initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
                <SubmissionItem s={s} brandName={brandName} />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </Card>
  )
}

function SubmissionItem({ s, brandName }) {
  const [open, setOpen] = useState(false)
  const quoteTone = s.status === 'approved' ? 'border-green-300 text-green-900' : 'border-red-300 text-red-900'
  return (
    <div className="p-4">
      <div className="flex gap-3">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={open ? `Hide version ${s.revision}` : `Play version ${s.revision}`} className="w-12 shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/30">
          <VideoThumb seed={s.id} src={s.video_url || undefined} className="pointer-events-none" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-neutral-950">Version {s.revision}</p>
            <SubmissionPill status={s.status} />
          </div>
          <p className="text-xs text-neutral-500">Sent {timeAgo(s.created_at)}</p>
          {s.caption && <p className="mt-1 line-clamp-2 text-sm text-neutral-700">{s.caption}</p>}
          {s.feedback && (
            <blockquote className={cn('mt-2 border-l-2 pl-3 text-[13px]', quoteTone)}>
              <span className="italic">“{s.feedback}”</span>
              <span className="mt-0.5 block text-[11px] not-italic text-neutral-500">— {brandName}</span>
            </blockquote>
          )}
        </div>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="pt-3">
              {s.video_url ? (
                <video src={s.video_url} controls autoPlay playsInline className="mx-auto aspect-[9/16] max-h-[480px] rounded-xl bg-black" />
              ) : (
                <div className="flex items-center gap-2 rounded-xl bg-zinc-50 p-3 text-[13px] text-neutral-500">
                  <Film className="size-4" aria-hidden /> No playable file is stored for this version on this device.
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function WorkspaceSkeleton() {
  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-2xl border border-zinc-200">
        <Skeleton className="h-28 rounded-none" />
        <div className="flex items-end gap-4 px-5 pb-5">
          <Skeleton className="-mt-8 size-16 rounded-2xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-4 w-1/4" />
          </div>
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-6">
          <Skeleton className="h-40 rounded-2xl" />
          <Skeleton className="h-48 rounded-2xl" />
        </div>
        <Skeleton className="h-[420px] rounded-2xl" />
      </div>
    </div>
  )
}
