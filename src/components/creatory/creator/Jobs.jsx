// My jobs: every application grouped into Active / Applied / Invited / Completed / Declined.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Briefcase, CheckCircle2, Hourglass, Mail, Store, XCircle } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/creatory/api'
import { bonusLabel, formatDate, rateLabel, timeAgo } from '@/lib/creatory/format'
import { useSession } from '@/lib/creatory/session'
import { AppPage } from '../shell'
import { BrandLogo, Button, Card, CoverImage, EmptyState, ErrorState, PlatformIcon, SegmentedControl, Skeleton, stagger } from '../ui'
import { deliverableProgress, jobStage, StagePill, SubmissionPill, subsFor } from './shared'

const TABS = [
  { value: 'accepted', label: 'Active', icon: Briefcase },
  { value: 'applied', label: 'Applied', icon: Hourglass },
  { value: 'invited', label: 'Invited', icon: Mail },
  { value: 'completed', label: 'Completed', icon: CheckCircle2 },
  { value: 'rejected', label: 'Declined', icon: XCircle },
]

const EMPTY = {
  accepted: { title: 'No active jobs', description: 'When a brand accepts you, the job shows up here with its brief and upload form.' },
  applied: { title: 'No pending applications', description: 'Apply to campaigns that fit your niche. Brands usually reply within a few days.' },
  invited: { title: 'No invites right now', description: 'Brands invite creators whose profiles match. A complete profile gets more invites.' },
  completed: { title: 'Nothing completed yet', description: 'Jobs move here once every deliverable is approved.' },
  rejected: { title: 'Nothing declined', description: 'Campaigns that went with other creators show here.' },
}

export default function Jobs() {
  const { user } = useSession()
  const creator_id = user.creator_id
  const apps = useQuery({ queryKey: ['applications', { creator_id }], queryFn: () => api.listApplications({ creator_id }) })
  const subs = useQuery({ queryKey: ['submissions', { creator_id }], queryFn: () => api.listSubmissions({ creator_id }) })
  const [tab, setTab] = useState('accepted')

  const groups = useMemo(() => {
    const g = { accepted: [], applied: [], invited: [], completed: [], rejected: [] }
    for (const a of apps.data?.applications ?? []) {
      const s = subsFor(subs.data?.submissions, a.campaign_id)
      const stage = jobStage(a, s)
      g[stage]?.push({ app: a, subs: s, stage })
    }
    return g
  }, [apps.data, subs.data])

  const loading = apps.isPending || subs.isPending
  const error = apps.error || subs.error
  const rows = groups[tab]

  return (
    <AppPage
      title="My jobs"
      subtitle="Track every campaign from invite to approved video."
      actions={
        <Link to="/creator/marketplace" className="hidden sm:block">
          <Button variant="dark" leftIcon={Store}>
            Find campaigns
          </Button>
        </Link>
      }
    >
      <div className="mx-auto max-w-[1240px]">
        <div className="-mx-1 mb-5 overflow-x-auto px-1 pb-1">
          <SegmentedControl options={TABS.map(({ value, label }) => ({ value, label, count: loading ? undefined : groups[value].length }))} value={tab} onChange={setTab} />
        </div>
        {error ? (
          <ErrorState
            error={error}
            onRetry={() => {
              apps.refetch()
              subs.refetch()
            }}
          />
        ) : loading ? (
          <JobsSkeleton />
        ) : (
          <AnimatePresence mode="wait">
            <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
              {rows.length === 0 ? (
                <Card>
                  <EmptyState
                    icon={TABS.find((t) => t.value === tab).icon}
                    title={EMPTY[tab].title}
                    description={EMPTY[tab].description}
                    action={
                      <Link to="/creator/marketplace">
                        <Button variant="outline" rightIcon={ArrowRight}>
                          Browse the marketplace
                        </Button>
                      </Link>
                    }
                  />
                </Card>
              ) : (
                <Card className="px-3 py-2 sm:px-4">
                  <motion.ul variants={stagger.container} initial="hidden" animate="show" className="divide-y divide-neutral-900/5">
                    {rows.map((r) => (
                      <motion.li key={r.app.id} variants={stagger.item}>
                        <JobRow row={r} creatorId={creator_id} />
                      </motion.li>
                    ))}
                  </motion.ul>
                </Card>
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </div>
    </AppPage>
  )
}

function JobRow({ row, creatorId }) {
  const { app, subs, stage } = row
  const c = app.campaign
  const latest = subs[0]
  const prog = deliverableProgress(c, subs)
  const workspace = { to: '/creator/jobs/$campaignId', params: { campaignId: c.id } }

  return (
    <div className="group flex flex-col gap-4 px-1 py-4 md:flex-row md:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <Link {...workspace} className="relative shrink-0" tabIndex={-1} aria-hidden>
          <CoverImage seed={c.cover_seed} image={c.cover_url} className="h-[72px] w-[88px] rounded-2xl" />
          <BrandLogo brand={c.brand} size={26} className="absolute -bottom-1.5 -right-1.5 rounded-full ring-2 ring-white" />
        </Link>
        <div className="min-w-0">
          <Link {...workspace} className="block text-[15px] font-medium leading-snug text-neutral-950 hover:underline">
            {c.title}
          </Link>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-neutral-500">
            <span>{c.brand?.name}</span>
            <span className="flex -space-x-1">
              {c.platforms.map((p) => (
                <PlatformIcon key={p} platform={p} size={18} />
              ))}
            </span>
            <span>{stage === 'invited' ? `Invited ${timeAgo(app.created_at)}` : stage === 'applied' ? `Applied ${timeAgo(app.created_at)}` : `Ends ${formatDate(c.ends_at)}`}</span>
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 md:justify-end">
        <div className="min-w-[96px]">
          <p className="text-[15px] font-medium text-neutral-950">{rateLabel(c.rate)}</p>
          {bonusLabel(c.rate) && <p className="text-[11px] text-neutral-500">{bonusLabel(c.rate)}</p>}
        </div>
        <div className="flex min-w-[150px] flex-col items-start gap-1">
          <StagePill stage={stage} />
          {(stage === 'accepted' || stage === 'completed') && (
            <span className="text-[11px] text-neutral-500">
              {prog.approved}/{prog.total} videos approved
            </span>
          )}
          {latest && stage === 'accepted' && <SubmissionPill status={latest.status} />}
        </div>
        <NextAction stage={stage} latest={latest} campaign={c} creatorId={creatorId} workspace={workspace} />
      </div>
    </div>
  )
}

function NextAction({ stage, latest, campaign, creatorId, workspace }) {
  const qc = useQueryClient()
  const accept = useMutation({
    mutationFn: () => api.applyToCampaign({ campaign_id: campaign.id, creator_id: creatorId }),
    onSuccess: () => {
      toast.success(`Invite accepted. "${campaign.title}" is now an active job.`)
      qc.invalidateQueries()
    },
    onError: (err) => toast.error(err.message),
  })

  if (stage === 'invited') {
    return (
      <div className="flex gap-2">
        <Link to="/creator/marketplace/$campaignId" params={{ campaignId: campaign.id }}>
          <Button variant="outline" size="sm">
            View
          </Button>
        </Link>
        <Button variant="black" size="sm" loading={accept.isPending} onClick={() => accept.mutate()}>
          Accept invite
        </Button>
      </div>
    )
  }
  if (stage === 'rejected') {
    return (
      <Link to="/creator/marketplace" search={{ category: campaign.categories[0] }}>
        <Button variant="outline" size="sm">
          Find similar
        </Button>
      </Link>
    )
  }
  if (stage === 'applied') {
    return (
      <Link {...workspace}>
        <Button variant="outline" size="sm">
          View status
        </Button>
      </Link>
    )
  }
  const label = stage === 'completed' ? 'View job' : !latest ? 'Submit video' : latest.status === 'changes_requested' ? 'Fix & resubmit' : latest.status === 'approved' ? 'Submit next video' : 'View submission'
  const variant = stage === 'completed' || latest?.status === 'in_review' ? 'outline' : 'black'
  return (
    <Link {...workspace}>
      <Button variant={variant} size="sm" rightIcon={ArrowRight}>
        {label}
      </Button>
    </Link>
  )
}

function JobsSkeleton() {
  return (
    <Card className="divide-y divide-neutral-900/5 px-4 py-2">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-center gap-4 py-4">
          <Skeleton className="h-[72px] w-[88px] rounded-2xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
          <Skeleton className="hidden h-8 w-20 md:block" />
          <Skeleton className="hidden h-6 w-24 rounded-full md:block" />
          <Skeleton className="h-8 w-28 rounded-full" />
        </div>
      ))}
    </Card>
  )
}
