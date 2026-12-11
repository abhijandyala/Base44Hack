// Brand › Applicants: review creators who applied, by campaign, fit and status.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { Compass, Inbox, Megaphone, MailPlus, SearchX, UserCheck, UserX } from 'lucide-react'
import { useCallback, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/creatory/api'
import { useSession } from '@/lib/creatory/session'
import { AppPage } from '@/components/creatory/shell'
import { Button, Chip, EmptyState, ErrorState, SegmentedControl } from '@/components/creatory/ui'
import { ApplicantCard } from './talent/ApplicantCard'
import { GRID, SearchField, SelectPill, TalentCardSkeleton } from './talent/parts'

const STATUS_TABS = [
  { value: 'applied', label: 'New' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'invited', label: 'Invited' },
]
const FITS = [
  { value: 'all', label: 'All' },
  { value: 'great', label: 'Great fit' },
  { value: 'good', label: 'Good fit' },
  { value: 'fair', label: 'Fair' },
]

const EMPTY = {
  applied: { icon: Inbox, title: 'No new applicants', description: 'When creators apply to your campaigns, they show up here for you to review.' },
  accepted: { icon: UserCheck, title: 'No one accepted yet', description: 'Accept an applicant to start working with them. They’ll be listed here.' },
  rejected: { icon: UserX, title: 'No rejected applicants', description: 'Creators you pass on are kept here, in case you change your mind.' },
  invited: { icon: MailPlus, title: 'No pending invites', description: 'Invite creators from Discover and track who still has to respond.' },
}

function matchesText(a, text) {
  if (!text) return true
  const t = text.toLowerCase()
  const c = a.creator
  return [c?.name, c?.handle, c?.location, a.campaign?.title, a.pitch, ...(c?.categories ?? [])].some((v) =>
    String(v ?? '')
      .toLowerCase()
      .includes(t),
  )
}

const cardVariants = {
  hidden: { opacity: 0, y: 10 },
  show: (i) => ({ opacity: 1, y: 0, transition: { duration: 0.25, delay: Math.min(i, 12) * 0.05 } }),
  // `custom` for exiting cards comes from AnimatePresence: the action that removed them.
  exit: (action) => ({ opacity: 0, scale: 0.92, x: action === 'reject' ? -24 : 24, transition: { duration: 0.22 } }),
}

export default function Applicants() {
  const { user } = useSession()
  const brandId = user?.brand_id
  const navigate = useNavigate()
  const qc = useQueryClient()
  const search = useSearch({ strict: false })
  const campaignId = search.campaign

  const [status, setStatus] = useState('applied')
  const [fit, setFit] = useState('all')
  const [text, setText] = useState('')
  const [menuFor, setMenuFor] = useState(null)
  const lastAction = useRef('accept')

  const campaignsQ = useQuery({
    queryKey: ['campaigns', { brand_id: brandId, only_marketplace: false }],
    queryFn: () => api.listCampaigns({ brand_id: brandId, only_marketplace: false }),
    enabled: !!brandId,
  })
  const key = ['applications', { brand_id: brandId, campaign_id: campaignId }]
  const appsQ = useQuery({ queryKey: key, queryFn: () => api.listApplications({ brand_id: brandId, campaign_id: campaignId }), enabled: !!brandId })

  const review = useMutation({
    mutationFn: ({ application, action }) => api.reviewApplication({ application_id: application.id, action }),
    onMutate: async ({ application, action }) => {
      lastAction.current = action
      await qc.cancelQueries({ queryKey: key })
      const prev = qc.getQueryData(key)
      qc.setQueryData(key, (d) => d && { ...d, applications: d.applications.map((a) => (a.id === application.id ? { ...a, status: action === 'accept' ? 'accepted' : 'rejected' } : a)) })
      return { prev }
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev)
      toast.error(err.message)
    },
    onSuccess: (_res, { application, action }) => {
      const name = application.creator?.name ?? 'Creator'
      if (action === 'accept') {
        toast.success(`${name} accepted`, {
          description: `They can start filming for “${application.campaign?.title}”.`,
          action: { label: 'Message', onClick: () => navigate({ to: '/brand/messages', search: { creator: application.creator_id } }) },
        })
      } else {
        toast(`${name} rejected`, { description: 'Moved to Rejected. You can still accept them from there.' })
      }
    },
    onSettled: () => qc.invalidateQueries(),
  })

  const campaigns = campaignsQ.data?.campaigns ?? []
  const current = campaigns.find((c) => c.id === campaignId)
  const all = appsQ.data?.applications
  const base = useMemo(() => (all ?? []).filter((a) => matchesText(a, text.trim())), [all, text])
  const statusCounts = useMemo(() => Object.fromEntries(STATUS_TABS.map((t) => [t.value, base.filter((a) => a.status === t.value && (fit === 'all' || a.fit === fit)).length])), [base, fit])
  const fitCounts = useMemo(() => Object.fromEntries(FITS.map((f) => [f.value, base.filter((a) => a.status === status && (f.value === 'all' || a.fit === f.value)).length])), [base, status])
  const shown = useMemo(() => base.filter((a) => a.status === status && (fit === 'all' || a.fit === fit)), [base, status, fit])
  const filtered = fit !== 'all' || !!text.trim()

  const accept = useCallback((application) => review.mutate({ application, action: 'accept' }), [review])
  const reject = useCallback((application) => review.mutate({ application, action: 'reject' }), [review])
  const message = useCallback((a) => navigate({ to: '/brand/messages', search: { creator: a.creator_id } }), [navigate])
  const viewProfile = useCallback((a) => navigate({ to: '/creators/$creatorId', params: { creatorId: a.creator_id } }), [navigate])

  const empty = EMPTY[status]

  return (
    <AppPage title="Applicants" subtitle={current ? current.title : 'All campaigns'}>
      {/* Status + search */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="max-w-full overflow-x-auto">
          <SegmentedControl options={STATUS_TABS.map((t) => ({ ...t, count: all ? statusCounts[t.value] : undefined }))} value={status} onChange={setStatus} />
        </div>
        <SearchField className="min-w-[200px] flex-1 sm:max-w-sm sm:ml-auto" value={text} onChange={setText} placeholder="Search applicants" />
      </div>

      {/* Campaign + fit filters */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <SelectPill
          label="Campaign"
          icon={Megaphone}
          className="w-full sm:w-60"
          value={campaignId ?? ''}
          onChange={(v) => navigate({ to: '/brand/applicants', search: { campaign: v || undefined } })}
          options={[{ value: '', label: 'All campaigns' }, ...campaigns.map((c) => ({ value: c.id, label: c.title }))]}
        />
        {FITS.map((f) => (
          <Chip key={f.value} selected={fit === f.value} onClick={() => setFit(f.value)} className="h-10">
            {f.label}
            {all && <span className={fit === f.value ? 'text-white/60' : 'text-neutral-400'}>{fitCounts[f.value]}</span>}
          </Chip>
        ))}
      </div>

      <div className="mt-5">
        {appsQ.isPending ? (
          <div className={GRID}>
            {Array.from({ length: 8 }, (_, i) => (
              <TalentCardSkeleton key={i} applicant />
            ))}
          </div>
        ) : appsQ.isError ? (
          <ErrorState error={appsQ.error} onRetry={appsQ.refetch} />
        ) : shown.length === 0 ? (
          filtered ? (
            <EmptyState
              icon={SearchX}
              title="No applicants match"
              description="Try another fit level or clear your search."
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    setFit('all')
                    setText('')
                  }}
                >
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={empty.icon}
              title={empty.title}
              description={empty.description}
              action={
                status === 'applied' || status === 'invited' ? (
                  <Button variant="dark" leftIcon={Compass} onClick={() => navigate({ to: '/brand/discover' })}>
                    Find creators
                  </Button>
                ) : null
              }
            />
          )
        ) : (
          <>
            <motion.div layout className={`relative ${GRID}`}>
              <AnimatePresence mode="popLayout" custom={lastAction.current}>
                {shown.map((a, i) => (
                  <motion.div key={a.id} layout custom={i} variants={cardVariants} initial="hidden" animate="show" exit="exit" className={menuFor === a.id ? 'relative z-20' : 'relative'}>
                    <ApplicantCard
                      application={a}
                      onAccept={accept}
                      onReject={reject}
                      menuOpen={menuFor === a.id}
                      onMenuOpenChange={(open) => setMenuFor(open ? a.id : null)}
                      onMessage={message}
                      onViewProfile={viewProfile}
                    />
                  </motion.div>
                ))}
              </AnimatePresence>
            </motion.div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-400">
              <span>
                Showing all {shown.length} matching {shown.length === 1 ? 'applicant' : 'applicants'}
              </span>
              <span>All matching applicants loaded</span>
            </div>
          </>
        )}
      </div>
    </AppPage>
  )
}
