// Creator Home: greeting, "Get started" checklist, stats, invitations, active jobs,
// recommended campaigns and recent messages. Mirrors the brand dashboard layout.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { motion } from 'framer-motion'
import { ArrowUpRight, BadgeCheck, Briefcase, Check, ChevronRight, CheckCircle2, Film, Mail, MessageSquare, Send, Sparkles, Store } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { CONTENT_TYPE_LABELS, rateLabel, timeAgo } from '@/lib/creatory/format'
import { useSession } from '@/lib/creatory/session'
import { CampaignCard } from '../cards'
import { AppPage } from '../shell'
import { BrandLogo, Button, Card, EmptyState, ErrorState, PlatformIcon, ProgressBar, Skeleton, Stat, stagger } from '../ui'
import { deliverableProgress, firstName, SubmissionPill, subsFor } from './shared'

export default function CreatorHome() {
  const { user } = useSession()
  const creator_id = user.creator_id
  const dash = useQuery({ queryKey: ['dashboard', 'creator', creator_id], queryFn: () => api.getCreatorDashboard({ creator_id }) })
  const d = dash.data

  return (
    <AppPage
      title={`Welcome back, ${firstName(user.name)}`}
      subtitle="Your invites, jobs and fresh campaigns in one place."
      actions={
        <Link to="/creator/marketplace" className="hidden sm:block">
          <Button variant="outline" leftIcon={Store}>
            Browse marketplace
          </Button>
        </Link>
      }
    >
      {dash.isError ? (
        <ErrorState error={dash.error} onRetry={() => dash.refetch()} />
      ) : (
        <div className="mx-auto max-w-[1200px] space-y-10">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 space-y-10">
              {d ? <GetStarted dash={d} /> : <ChecklistSkeleton />}
              <Invitations dash={d} creatorId={creator_id} />
              <ActiveJobs dash={d} />
            </div>
            <aside className="space-y-6">
              <Stats dash={d} />
              <NeedsAttention dash={d} />
              <MessagesWidget creatorId={creator_id} />
            </aside>
          </div>
          <Recommended dash={d} />
        </div>
      )}
    </AppPage>
  )
}

function SectionHead({ title, subtitle, action }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-[22px] font-semibold tracking-tight text-neutral-950">{title}</h2>
        {subtitle && <p className="text-[13px] text-neutral-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

function ViewAll({ to, children = 'View all' }) {
  return (
    <Link to={to}>
      <Button variant="outline" size="sm" rightIcon={ArrowUpRight}>
        {children}
      </Button>
    </Link>
  )
}

// ---------- Get started ----------
function buildChecklist(d) {
  const c = d.creator
  const firstActive = d.active_jobs[0]?.campaign_id
  const jobHref = firstActive ? { to: '/creator/jobs/$campaignId', params: { campaignId: firstActive } } : { to: '/creator/jobs' }
  return [
    { key: 'profile', title: 'Complete your profile', description: 'Niches, platforms and a short bio so brands can find you.', done: !!(c && c.bio && c.platforms?.length && c.categories?.length), link: { to: '/creator/profile' } },
    { key: 'apply', title: 'Apply to your first campaign', description: 'Pick a listing that fits and send a quick pitch.', done: d.applications.some((a) => a.status !== 'invited'), link: { to: '/creator/marketplace' } },
    { key: 'accepted', title: 'Get accepted', description: 'Brands review applicants and pick who films for them.', done: d.active_jobs.length > 0 || d.submissions.length > 0, link: { to: '/creator/jobs' } },
    { key: 'submit', title: 'Submit your first video', description: 'Upload your cut and a caption for the brand to review.', done: d.submissions.length > 0, link: jobHref },
    { key: 'approved', title: 'Get your first video approved', description: 'Approved videos build your track record on Creatory.', done: d.submissions.some((s) => s.status === 'approved'), link: { to: '/creator/jobs' } },
  ]
}

function GetStarted({ dash }) {
  const items = buildChecklist(dash)
  const doneCount = items.filter((i) => i.done).length
  const current = items.findIndex((i) => !i.done)
  if (current === -1) {
    return (
      <Card className="flex items-center gap-4 border-green-200 bg-green-50/60 p-5">
        <span className="grid size-11 place-items-center rounded-full bg-white text-green-600 shadow-sm">
          <CheckCircle2 className="size-6" aria-hidden />
        </span>
        <div>
          <p className="font-semibold text-neutral-950">You're fully set up</p>
          <p className="text-sm text-neutral-600">Profile done, jobs landed, videos approved. Keep the streak going.</p>
        </div>
      </Card>
    )
  }
  return (
    <section aria-labelledby="get-started">
      <div className="mb-3">
        <h2 id="get-started" className="text-[22px] font-semibold tracking-tight text-neutral-950">
          Get started
        </h2>
        <p className="text-[13px] text-neutral-500">
          {doneCount} of {items.length} complete
        </p>
      </div>
      <ProgressBar value={doneCount} max={items.length} className="mb-4" />
      <motion.ol variants={stagger.container} initial="hidden" animate="show" className="space-y-2.5">
        {items.map((item, i) => {
          const state = item.done ? 'done' : i === current ? 'current' : 'todo'
          return (
            <motion.li key={item.key} variants={stagger.item}>
              <div
                className={cn(
                  'flex items-center gap-4 rounded-[14px] border px-4 py-3.5 transition',
                  state === 'done' && 'border-zinc-200 bg-zinc-100/70',
                  state === 'current' && 'border-2 border-blue-500 bg-white px-[15px] py-[13px] shadow-sm',
                  state === 'todo' && 'border-zinc-200 bg-white',
                )}
              >
                <span
                  className={cn(
                    'grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold',
                    state === 'done' && 'bg-green-100 text-green-600',
                    state === 'current' && 'bg-blue-500 text-white',
                    state === 'todo' && 'bg-zinc-100 text-neutral-500',
                  )}
                >
                  {state === 'done' ? <Check className="size-4" aria-label="Done" /> : i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={cn('text-[15px] font-semibold', state === 'done' ? 'text-neutral-700' : 'text-neutral-950')}>{item.title}</p>
                  <p className="text-[13px] text-neutral-500">{item.description}</p>
                </div>
                {state === 'current' && (
                  <Link {...item.link}>
                    <Button variant="black">Continue</Button>
                  </Link>
                )}
              </div>
            </motion.li>
          )
        })}
      </motion.ol>
    </section>
  )
}

function ChecklistSkeleton() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-7 w-40" />
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-1.5 w-full rounded-full" />
      {[0, 1, 2, 3, 4].map((i) => (
        <Skeleton key={i} className="h-[68px] w-full rounded-[14px]" />
      ))}
    </div>
  )
}

// ---------- Stats ----------
function Stats({ dash }) {
  if (!dash)
    return (
      <div className="grid grid-cols-3 gap-2 lg:grid-cols-1">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-[92px] rounded-2xl" />
        ))}
      </div>
    )
  return (
    <motion.div variants={stagger.container} initial="hidden" animate="show" className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-1">
      <motion.div variants={stagger.item}>
        <Stat icon={Send} label="Applications" value={dash.totals.applied} tone="blue" />
      </motion.div>
      <motion.div variants={stagger.item}>
        <Stat icon={Briefcase} label="Active jobs" value={dash.totals.active} tone="violet" />
      </motion.div>
      <motion.div variants={stagger.item}>
        <Stat icon={CheckCircle2} label="Approved videos" value={dash.totals.approved_videos} tone="green" />
      </motion.div>
    </motion.div>
  )
}

// ---------- Invitations ----------
function Invitations({ dash, creatorId }) {
  const qc = useQueryClient()
  const accept = useMutation({
    mutationFn: (campaign_id) => api.applyToCampaign({ campaign_id, creator_id: creatorId }),
    onSuccess: ({ application }) => {
      toast.success(`You're on "${application.campaign?.title}". Check the brief and start filming.`)
      qc.invalidateQueries()
    },
    onError: (err) => toast.error(err.message),
  })
  const invites = dash?.invitations ?? []
  if (!dash) return null
  return (
    <section>
      <SectionHead title="Invitations" subtitle="Brands that want you on their campaign" />
      {invites.length === 0 && (
        <Card className="flex items-center gap-3 p-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-full border border-zinc-200 bg-white text-neutral-500 shadow-sm">
            <Mail className="size-[18px]" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-neutral-900">No invites right now</p>
            <p className="text-[13px] text-neutral-500">Brands invite creators whose profiles match. A complete profile gets more invites.</p>
          </div>
          <Link to="/creator/profile" className="hidden sm:block">
            <Button variant="outline" size="sm">
              Edit profile
            </Button>
          </Link>
        </Card>
      )}
      <motion.ul variants={stagger.container} initial="hidden" animate="show" className="space-y-2.5">
          {invites.map((inv) => {
            const c = inv.campaign
            return (
              <motion.li key={inv.id} variants={stagger.item}>
                <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <BrandLogo brand={c.brand} size={44} className="rounded-xl" />
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-violet-600">
                        <Mail className="size-3.5" aria-hidden /> {c.brand?.name} invited you
                        {c.brand?.is_verified && <BadgeCheck className="size-3.5 text-blue-500" aria-label="Verified brand" />}
                      </p>
                      <p className="truncate text-[15px] font-semibold text-neutral-950">{c.title}</p>
                      <p className="flex items-center gap-2 text-[13px] text-neutral-500">
                        <span className="font-semibold text-neutral-800">{rateLabel(c.rate)}</span>
                        <span>{CONTENT_TYPE_LABELS[c.content_type]}</span>
                        <span className="flex -space-x-1">
                          {c.platforms.map((p) => (
                            <PlatformIcon key={p} platform={p} size={16} />
                          ))}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Link to="/creator/marketplace/$campaignId" params={{ campaignId: c.id }}>
                      <Button variant="outline">View</Button>
                    </Link>
                    <Button loading={accept.isPending && accept.variables === c.id} disabled={accept.isPending} onClick={() => accept.mutate(c.id)}>
                      Accept invite
                    </Button>
                  </div>
                </Card>
              </motion.li>
            )
          })}
        </motion.ul>
    </section>
  )
}

// ---------- Active jobs ----------
function ActiveJobs({ dash }) {
  const jobs = dash?.active_jobs ?? []
  return (
    <section>
      <SectionHead title="Active jobs" subtitle="Campaigns you're filming for" action={dash && jobs.length > 0 && <ViewAll to="/creator/jobs" />} />
      {!dash ? (
        <RowSkeleton rows={2} />
      ) : jobs.length === 0 ? (
        <Card>
          <EmptyState icon={Briefcase} title="No active jobs yet" description="Once a brand accepts you, the job lands here with its brief and upload form." action={<ViewAll to="/creator/marketplace">Find a campaign</ViewAll>} className="py-10" />
        </Card>
      ) : (
        <Card as={motion.ul} variants={stagger.container} initial="hidden" animate="show" className="divide-y divide-zinc-100 overflow-hidden">
          {jobs.map((job) => {
            const c = job.campaign
            const subs = subsFor(dash.submissions, c.id)
            const latest = subs[0]
            const prog = deliverableProgress(c, subs)
            return (
              <motion.li key={job.id} variants={stagger.item}>
                <Link to="/creator/jobs/$campaignId" params={{ campaignId: c.id }} className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-zinc-50">
                  <BrandLogo brand={c.brand} size={40} className="rounded-xl" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold text-neutral-950">{c.title}</p>
                    <p className="truncate text-[13px] text-neutral-500">
                      {c.brand?.name} · {prog.approved}/{prog.total} videos approved
                    </p>
                  </div>
                  <div className="hidden text-right sm:block">{latest ? <SubmissionPill status={latest.status} /> : <span className="text-xs font-semibold text-blue-600">Ready to film</span>}</div>
                  <ChevronRight className="size-4 text-neutral-400" aria-hidden />
                </Link>
              </motion.li>
            )
          })}
        </Card>
      )}
    </section>
  )
}

// ---------- Right rail ----------
function NeedsAttention({ dash }) {
  if (!dash) return null
  const changes = dash.submissions.filter((s) => s.status === 'changes_requested')
  const items = [
    ...changes.map((s) => {
      const job = dash.applications.find((a) => a.campaign_id === s.campaign_id)
      return { id: s.id, icon: Film, title: 'Changes requested', sub: job?.campaign?.title ?? 'A brand left feedback', link: { to: '/creator/jobs/$campaignId', params: { campaignId: s.campaign_id } } }
    }),
    ...(dash.invitations.length ? [{ id: 'inv', icon: Mail, title: `${dash.invitations.length} open invite${dash.invitations.length > 1 ? 's' : ''}`, sub: 'Accept to start filming', link: { to: '/creator/jobs' } }] : []),
  ]
  if (!items.length) return null
  return (
    <Card className="p-4">
      <h3 className="mb-2 text-[15px] font-semibold">Needs attention</h3>
      <ul className="-mx-2">
        {items.map((it) => (
          <li key={it.id}>
            <Link {...it.link} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-zinc-50">
              <span className="grid size-8 place-items-center rounded-lg bg-orange-50 text-orange-500">
                <it.icon className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{it.title}</span>
                <span className="block truncate text-xs text-neutral-500">{it.sub}</span>
              </span>
              <ChevronRight className="size-4 text-neutral-400" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function MessagesWidget({ creatorId }) {
  const q = useQuery({ queryKey: ['conversations', { role: 'creator', creator_id: creatorId }], queryFn: () => api.listConversations({ role: 'creator', creator_id: creatorId }) })
  const convs = (q.data?.conversations ?? []).slice(0, 5)
  return (
    <Card className="p-4">
      <div className="mb-2 flex items-center justify-between">
        <div>
          <h3 className="text-[15px] font-semibold">Messages</h3>
          <p className="text-xs text-neutral-500">Most recent first</p>
        </div>
        <Link to="/creator/messages" className="text-xs font-semibold text-blue-600 hover:underline">
          Open inbox
        </Link>
      </div>
      {q.isPending ? (
        <div className="space-y-3 pt-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="size-8 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3 w-1/2" />
                <Skeleton className="h-3 w-4/5" />
              </div>
            </div>
          ))}
        </div>
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : convs.length === 0 ? (
        <div className="py-6 text-center">
          <MessageSquare className="mx-auto size-6 text-neutral-300" aria-hidden />
          <p className="mt-2 text-sm font-semibold">No messages yet</p>
          <p className="text-xs text-neutral-500">Brands you work with show up here.</p>
        </div>
      ) : (
        <ul className="-mx-2 divide-y divide-zinc-100">
          {convs.map((c) => (
            <li key={c.id}>
              <Link to="/creator/messages" search={{ conversation: c.id }} className="flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-zinc-50">
                <BrandLogo brand={c.brand} size={32} className="rounded-full" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-semibold">{c.brand?.name}</span>
                    <span className="text-[11px] text-neutral-400">Brand</span>
                  </span>
                  <span className={cn('block truncate text-xs', c.unread_count ? 'font-medium text-neutral-900' : 'text-neutral-500')}>
                    {c.last_message ? `${c.last_message.sender_role === 'creator' ? 'You' : c.brand?.name}: ${c.last_message.body}` : 'No messages yet'}
                  </span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <span className={cn('text-[11px]', c.unread_count ? 'font-semibold text-blue-600' : 'text-neutral-400')}>{timeAgo(c.last_message?.created_at ?? c.updated_at)}</span>
                  {c.unread_count > 0 && <span className="grid min-w-[18px] place-items-center rounded-full bg-blue-500 px-1 text-[10px] font-bold leading-[18px] text-white">{c.unread_count}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

// ---------- Recommended ----------
function Recommended({ dash }) {
  const list = dash?.recommended ?? []
  return (
    <section>
      <SectionHead
        title={
          <span className="flex items-center gap-2">
            Recommended for you <Sparkles className="size-5 text-blue-500" aria-hidden />
          </span>
        }
        subtitle="Open campaigns that match your niches"
        action={<ViewAll to="/creator/marketplace">Browse all</ViewAll>}
      />
      {!dash ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="overflow-hidden rounded-2xl border border-zinc-200">
              <Skeleton className="h-36 rounded-none" />
              <div className="space-y-2 p-4">
                <Skeleton className="h-5 w-4/5" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-5 w-1/3 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      ) : list.length === 0 ? (
        <Card>
          <EmptyState icon={Store} title="You've seen everything" description="You've applied to every open campaign. New listings show up here first." className="py-10" />
        </Card>
      ) : (
        <motion.div variants={stagger.container} initial="hidden" animate="show" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((c) => (
            <motion.div key={c.id} variants={stagger.item}>
              <CampaignCard campaign={c} to="/creator/marketplace/$campaignId" params={{ campaignId: c.id }} />
            </motion.div>
          ))}
        </motion.div>
      )}
    </section>
  )
}

function RowSkeleton({ rows = 2 }) {
  return (
    <div className="space-y-2.5">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-2xl border border-zinc-200 p-4">
          <Skeleton className="size-10 rounded-xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <Skeleton className="h-6 w-20 rounded-full" />
        </div>
      ))}
    </div>
  )
}
