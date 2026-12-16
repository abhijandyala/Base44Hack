// Job workspace: the brief on the left, the "Submit your video" card and submission history on
// the right. Applications that aren't accepted yet show their state instead of the upload form.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertCircle, ArrowLeft, Check, Clock, ExternalLink, Film, Hourglass, Mail, MessageSquare, PartyPopper, RefreshCw, Search, Trash2, UploadCloud, XCircle } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { bonusLabel, CONTENT_TYPE_LABELS, formatCompact, formatDate, platformLabel, rateLabel, timeAgo } from '@/lib/creatory/format'
import { useSession } from '@/lib/creatory/session'
import { AppPage } from '../shell'
import { BrandLogo, Button, Card, CoverImage, EmptyState, ErrorState, inputClass, PlatformIcon, ProgressBar, Skeleton, stagger, VerifiedBadge, VideoThumb } from '../ui'
import { deliverableProgress, jobStage, SubmissionPill } from './shared'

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
                <Button variant="outline">Back to my jobs</Button>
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
      title="Job workspace"
      subtitle="The brief, what to film, and where to send your video when it's ready."
      actions={
        campaign && (
          <Link to="/creator/messages" search={{ brand: campaign.brand_id }}>
            <Button variant="soft" leftIcon={MessageSquare}>
              <span className="hidden sm:inline">Message brand</span>
              <span className="sm:hidden">Message</span>
            </Button>
          </Link>
        )
      }
    >
      <div>
        <Link to="/creator/jobs" className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/80 bg-white/70 py-1.5 pl-3 pr-4 text-sm font-medium text-neutral-700 shadow-sm backdrop-blur transition hover:bg-white hover:text-neutral-950">
          <ArrowLeft className="size-5 text-neutral-900" strokeWidth={1.7} aria-hidden />
          My jobs
        </Link>

        {!campaign ? (
          <WorkspaceSkeleton />
        ) : (
          <motion.div variants={stagger.container} initial="hidden" animate="show" className="space-y-4">
            <motion.div variants={stagger.item}>
              <JobHeader campaign={campaign} stage={stage} />
            </motion.div>
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
              <div className="min-w-0 space-y-4">
                <motion.div variants={stagger.item}>
                  <Section title="Brief">
                    <p className="whitespace-pre-line text-[15px] leading-relaxed text-neutral-700">{campaign.description}</p>
                  </Section>
                </motion.div>
                <motion.div variants={stagger.item}>
                  <Deliverables campaign={campaign} subs={subs} prog={prog} />
                </motion.div>
                <motion.div variants={stagger.item}>
                  <Requirements campaign={campaign} />
                </motion.div>
              </div>
              <div className="space-y-4">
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
    <Card as="section" className={cn('p-5 sm:p-6', className)}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-lg font-medium tracking-tight text-neutral-950">{title}</h2>
        {aside}
      </div>
      {children}
    </Card>
  )
}

const photoPill = 'rounded-full border border-white/50 px-3 py-1 text-xs font-medium text-white backdrop-blur'
const STAGE_LABEL = { accepted: 'Active job', completed: 'Completed', applied: 'Applied', invited: 'Invited', rejected: 'Not selected', none: 'Not applied' }

function JobHeader({ campaign, stage }) {
  return (
    <section className="relative h-[300px] overflow-hidden rounded-card bg-neutral-900 shadow-[0_18px_40px_-18px_rgba(40,30,80,0.35)] sm:h-[340px]">
      <CoverImage seed={campaign.cover_seed} image={campaign.cover_url} className="absolute inset-0" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/25" />
      <div className="relative flex h-full flex-col justify-between p-6">
        <div className="flex items-start justify-between gap-3">
          <p className="flex items-center gap-2 text-sm font-medium text-white/90">
            <BrandLogo brand={campaign.brand} size={28} className="rounded-full ring-2 ring-white/60" />
            {campaign.brand?.name}
            {campaign.brand?.is_verified && <VerifiedBadge size={15} label="Verified brand" />}
          </p>
          {STAGE_LABEL[stage] && <span className="rounded-full border border-white/50 bg-white/25 px-4 py-1.5 text-xs font-medium text-white backdrop-blur">{STAGE_LABEL[stage]}</span>}
        </div>
        <div>
          <h2 className="max-w-2xl text-[28px] font-medium leading-[1.1] tracking-tight text-white drop-shadow-sm sm:text-[38px]">{campaign.title}</h2>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-white px-3.5 py-1.5 text-sm font-medium text-neutral-950 shadow-sm">
              {rateLabel(campaign.rate)}
              {bonusLabel(campaign.rate) && <span className="ml-1.5 text-xs text-neutral-500">{bonusLabel(campaign.rate)}</span>}
            </span>
            <span className={photoPill}>{CONTENT_TYPE_LABELS[campaign.content_type] ?? campaign.content_type}</span>
            {campaign.categories.map((c) => (
              <span key={c} className={photoPill}>
                {c}
              </span>
            ))}
            <span className="ml-1 flex -space-x-1.5">
              {campaign.platforms.map((p) => (
                <PlatformIcon key={p} platform={p} size={26} />
              ))}
            </span>
          </div>
        </div>
      </div>
    </section>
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
        <span className="text-sm font-medium text-neutral-500">
          {prog.approved}/{prog.total} approved
        </span>
      }
    >
      <ProgressBar value={prog.approved} max={prog.total || 1} className="mb-1" />
      <ul className="divide-y divide-neutral-900/5">
        {rows.map((d) => (
          <li key={d.platform} className="flex items-center gap-3 py-3">
            <PlatformIcon platform={d.platform} size={30} />
            <span className="flex-1 text-sm font-medium text-neutral-900">
              {d.count} {platformLabel(d.platform)} video{d.count > 1 ? 's' : ''}
            </span>
            <span className="flex gap-1" aria-label={`${d.done} of ${d.count} approved`}>
              {Array.from({ length: d.count }, (_, i) => (
                <span key={i} className={cn('grid size-7 place-items-center rounded-thumb border', i < d.done ? 'border-neutral-950 bg-neutral-950 text-white' : 'border-neutral-300/80 bg-white/60')}>
                  {i < d.done && <Check className="size-3.5" aria-hidden />}
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
      {inReview > 0 && (
        <p className="mt-3 flex items-center gap-1.5 text-[13px] text-neutral-600">
          <Clock className="size-4" aria-hidden /> {inReview} video{inReview > 1 ? 's' : ''} waiting for the brand's review
        </p>
      )}
    </Section>
  )
}

function Requirements({ campaign }) {
  const r = campaign.requirements ?? {}
  const rows = [
    { label: 'Minimum followers', value: r.min_followers ? formatCompact(r.min_followers) : 'Any' },
    { label: 'Creator location', value: r.locations?.length ? r.locations.join(', ') : 'Anywhere' },
    { label: 'Age', value: r.age_min ? `${r.age_min}+` : 'Any' },
    { label: 'Starts', value: formatDate(campaign.starts_at) },
    { label: 'Ends', value: formatDate(campaign.ends_at) },
    { label: 'Creator spots', value: `${campaign.creators_count ?? 0} of ${campaign.spots} filled` },
  ]
  return (
    <Section title="Requirements & dates">
      <dl className="grid gap-x-8 sm:grid-cols-2">
        {rows.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-4 border-b border-neutral-900/5 py-3">
            <dt className="text-sm text-neutral-500">{row.label}</dt>
            <dd className="text-right text-sm font-medium text-neutral-950">{row.value}</dd>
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
    <Card as="section" className="p-5 sm:p-6">
      <h2 className="text-lg font-medium tracking-tight text-neutral-950">{title}</h2>
      <p className="mt-0.5 text-[13px] text-neutral-500">MP4 or MOV, up to 200 MB. Vertical 9:16 works best.</p>

      {prog.done && (
        <Notice icon={PartyPopper} tone="text-green-600">
          Every deliverable is approved. Nice work.
        </Notice>
      )}
      {changes && (
        <Notice icon={AlertCircle} tone="text-amber-600">
          <span className="font-medium text-neutral-950">{campaign.brand?.name} asked for changes</span>
          {latest.feedback && <blockquote className="mt-1.5 border-l-2 border-amber-300 pl-3 italic text-neutral-700">“{latest.feedback}”</blockquote>}
        </Notice>
      )}
      {latest?.status === 'in_review' && !prog.done && (
        <Notice icon={Clock} tone="text-neutral-900">
          Your latest video is in review. You can send the next deliverable now.
        </Notice>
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
            <motion.div key="file" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
              <div className="flex gap-3">
                {previewUrl && <video src={previewUrl} controls playsInline muted className="aspect-[9/16] w-28 shrink-0 rounded-inner bg-black object-cover" />}
                <div className="flex min-w-0 flex-1 flex-col">
                  <p className="truncate text-sm font-medium text-neutral-950" title={file.name}>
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
                'group flex w-full flex-col items-center justify-center rounded-inner border-2 border-dashed px-4 py-10 text-center transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/20',
                dragging ? 'border-neutral-950 bg-white/80' : fileError ? 'border-red-300 bg-red-50/40' : 'border-neutral-300/80 bg-white/30 hover:border-neutral-400 hover:bg-white/60',
              )}
            >
              <motion.span animate={dragging ? { y: -4, scale: 1.08 } : { y: 0, scale: 1 }} className="grid place-items-center text-neutral-900">
                <UploadCloud className="size-7" strokeWidth={1.7} aria-hidden />
              </motion.span>
              <span className="mt-3 text-sm font-medium text-neutral-950">{dragging ? 'Drop to add your video' : 'Drag your video here'}</span>
              <span className="mt-0.5 text-[13px] text-neutral-500">
                or <span className="font-medium text-neutral-950 underline underline-offset-2">choose a file</span>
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
          <label htmlFor={`${inputId}-caption`} className="block text-sm font-medium text-neutral-900">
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
              className={cn(inputClass, 'resize-none rounded-inner pb-6')}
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

        {error && !error.field_errors?.file && (
          <p role="alert" className="flex items-start gap-2 text-sm text-red-600">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden /> {error.message ?? 'Something went wrong.'} Your file and caption are kept, so you can try again.
          </p>
        )}

        <Button type="submit" variant="black" size="lg" className="w-full" loading={busy} disabled={!file || caption.length > CAPTION_MAX}>
          {busy ? (phase === 'uploading' ? 'Uploading…' : 'Submitting…') : error ? 'Try again' : 'Submit for review'}
        </Button>
      </form>
    </Card>
  )
}

function Notice({ icon: Icon, tone, children }) {
  return (
    <div className="mt-4 flex items-start gap-3 text-sm text-neutral-700">
      <Icon className={cn('size-5 shrink-0', tone)} strokeWidth={1.7} aria-hidden />
      <div className="min-w-0 flex-1 pt-px">{children}</div>
    </div>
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
      <Button variant="soft" rightIcon={ExternalLink}>
        View listing
      </Button>
    </Link>
  )
  const config = {
    applied: {
      icon: Hourglass,
      title: 'Applied — waiting for the brand',
      body: `${campaign.brand?.name} is reviewing applicants. You'll be able to upload here as soon as they accept you.`,
      actions: listing,
    },
    invited: {
      icon: Mail,
      title: `${campaign.brand?.name} invited you`,
      body: 'Accept the invite to unlock the upload form and start filming.',
      actions: (
        <>
          {listing}
          <Button variant="black" loading={accept.isPending} onClick={() => accept.mutate()}>
            Accept invite
          </Button>
        </>
      ),
    },
    rejected: {
      icon: XCircle,
      title: 'Not selected this time',
      body: 'The brand went with other creators for this one. Similar campaigns open every week.',
      actions: (
        <Link to="/creator/marketplace" search={{ category: campaign.categories[0] }}>
          <Button variant="dark">Find similar campaigns</Button>
        </Link>
      ),
    },
    none: {
      icon: Search,
      title: "You haven't applied yet",
      body: 'Apply from the listing. Once the brand accepts you, this becomes your workspace.',
      actions: (
        <Link to="/creator/marketplace/$campaignId" params={{ campaignId: campaign.id }}>
          <Button variant="black">View listing and apply</Button>
        </Link>
      ),
    },
  }[stage] ?? {}
  const Icon = config.icon ?? Hourglass
  return (
    <Card as="section" className="p-5 sm:p-6">
      <Icon className="size-6 text-neutral-900" strokeWidth={1.7} aria-hidden />
      <h2 className="mt-4 text-lg font-medium tracking-tight text-neutral-950">{config.title}</h2>
      <p className="mt-1 text-sm text-neutral-500">{config.body}</p>
      {stage === 'applied' && application?.pitch && (
        <blockquote className="mt-4 border-l-2 border-neutral-300 pl-3">
          <p className="text-xs font-medium text-neutral-500">Your pitch · {timeAgo(application.created_at)}</p>
          <p className="mt-1 text-sm text-neutral-800">“{application.pitch}”</p>
        </blockquote>
      )}
      <div className="mt-5 flex flex-wrap gap-2">{config.actions}</div>
    </Card>
  )
}

// ---------- Submission history ----------
function History({ subsQ, subs, brandName }) {
  return (
    <Card as="section" className="px-5 pb-2 pt-5 sm:px-6 sm:pt-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-medium tracking-tight text-neutral-950">Your submissions</h2>
        <span className="grid min-w-7 place-items-center rounded-full bg-neutral-950 px-2 text-xs font-medium leading-7 text-white">{subs.length}</span>
      </div>
      {subsQ.isError ? (
        <div className="py-4">
          <ErrorState error={subsQ.error} onRetry={() => subsQ.refetch()} />
        </div>
      ) : subsQ.isPending ? (
        <div className="space-y-4 py-4">
          {[0, 1].map((i) => (
            <div key={i} className="flex gap-3">
              <Skeleton className="h-[85px] w-12 rounded-thumb" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-3 w-4/5" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <ul className="divide-y divide-neutral-900/5">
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
  const quoteTone = s.status === 'approved' ? 'border-green-300 text-green-900' : 'border-amber-300 text-amber-900'
  return (
    <div className="py-4">
      <div className="flex gap-3">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={open ? `Hide version ${s.revision}` : `Play version ${s.revision}`} className="w-12 shrink-0 rounded-thumb focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/30">
          <VideoThumb seed={s.id} src={s.video_url || undefined} className="pointer-events-none rounded-thumb" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-neutral-950">Version {s.revision}</p>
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
                <video src={s.video_url} controls autoPlay playsInline className="mx-auto aspect-[9/16] max-h-[480px] rounded-inner bg-black" />
              ) : (
                <div className="flex items-center gap-2 text-[13px] text-neutral-500">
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
    <div className="space-y-4">
      <Skeleton className="h-[300px] rounded-card sm:h-[340px]" />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <Skeleton className="h-40 rounded-card" />
          <Skeleton className="h-48 rounded-card" />
        </div>
        <Skeleton className="h-[420px] rounded-card" />
      </div>
    </div>
  )
}
