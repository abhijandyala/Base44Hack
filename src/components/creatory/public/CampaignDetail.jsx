// Campaign listing page: public at /campaigns/$campaignId, and inside the creator app at
// /creator/marketplace/$campaignId (`embedded`). The right-hand action card adapts to who is looking.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams, useRouterState } from '@tanstack/react-router'
import { motion } from 'framer-motion'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Film,
  Globe,
  LogIn,
  Mail,
  SearchX,
  ShieldCheck,
  Sparkles,
  UserRound,
  Users,
  XCircle,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { bonusLabel, CONTENT_TYPE_LABELS, formatCompact, formatDate, platformLabel, rateLabel } from '@/lib/creatory/format'
import { homeFor, useSession } from '@/lib/creatory/session'
import { AppPage } from '../shell'
import { BrandLogo, Button, Card, CoverImage, EmptyState, ErrorState, Field, inputClass, Modal, PageFade, Pill, PlatformIcon, Skeleton } from '../ui'
import { flagFor, SectionTitle } from './parts'

export default function CampaignDetail({ embedded = false }) {
  const { campaignId } = useParams({ strict: false })
  const { user, ready } = useSession()
  const creator_id = user?.role === 'creator' ? user.creator_id ?? undefined : undefined
  const q = useQuery({
    queryKey: ['campaign', { campaign_id: campaignId, creator_id }],
    queryFn: () => api.getCampaign({ campaign_id: campaignId, creator_id }),
    enabled: ready && !!campaignId,
  })
  const campaign = q.data?.campaign
  const backTo = embedded ? '/creator/marketplace' : '/'

  let body
  if (!ready || q.isPending) body = <DetailSkeleton />
  else if (q.isError && q.error?.code === 'not_found') body = <NotFound backTo={backTo} />
  else if (q.isError) body = <ErrorState error={q.error} onRetry={() => q.refetch()} />
  else body = <Detail campaign={campaign} application={q.data.my_application} embedded={embedded} />

  if (embedded) {
    return (
      <AppPage title={campaign?.title ?? 'Campaign'} subtitle={campaign?.brand?.name ?? 'Marketplace'} searchPlaceholder="Search campaigns">
        <BackLink to={backTo} />
        {body}
      </AppPage>
    )
  }
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <BackLink to={backTo} />
      {body}
    </div>
  )
}

function BackLink({ to }) {
  return (
    <Link to={to} className="mb-4 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 -ml-2 text-sm font-medium text-neutral-500 hover:bg-zinc-100 hover:text-neutral-950">
      <ArrowLeft className="size-4" aria-hidden /> Marketplace
    </Link>
  )
}

function Detail({ campaign, application, embedded }) {
  const brand = campaign.brand
  const req = campaign.requirements ?? {}
  const spotsLeft = Math.max(0, (campaign.spots ?? 0) - (campaign.creators_count ?? 0))
  const dates = campaign.ends_at ? `${formatDate(campaign.starts_at)} – ${formatDate(campaign.ends_at)}` : 'Ongoing'

  return (
    <PageFade>
      {/* Cover band */}
      <CoverImage seed={campaign.cover_seed} className="h-40 rounded-[20px] sm:h-52">
        <div className="absolute right-4 top-4 rounded-2xl bg-white px-4 py-2 text-right shadow-md">
          <div className="text-lg font-bold leading-tight text-neutral-950">{rateLabel(campaign.rate)}</div>
          {bonusLabel(campaign.rate) && <div className="text-xs font-semibold text-neutral-500">{bonusLabel(campaign.rate)}</div>}
        </div>
        <div className="absolute bottom-4 left-4 flex items-center gap-2">
          <div className="flex -space-x-1">
            {campaign.platforms.map((p) => (
              <PlatformIcon key={p} platform={p} size={28} />
            ))}
          </div>
          <span className="rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-neutral-800 backdrop-blur">{CONTENT_TYPE_LABELS[campaign.content_type] ?? campaign.content_type}</span>
        </div>
      </CoverImage>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="min-w-0 space-y-6">
          {/* Title + brand */}
          <header>
            <h1 className="text-[28px] font-bold leading-tight tracking-tight text-neutral-950 sm:text-[32px]">{campaign.title}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="flex items-center gap-2 text-[15px] font-medium text-neutral-800">
                <BrandLogo brand={brand} size={26} className="rounded-md" />
                {brand?.name}
                {brand?.is_verified && <BadgeCheck className="size-[18px] text-blue-500" aria-label="Verified brand" />}
              </span>
              {brand && !brand.is_verified && (
                <Pill tone="orange" icon={AlertTriangle}>
                  Unverified brand · wait for their review before sending content
                </Pill>
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {campaign.categories.map((c) => (
                <Pill key={c}>{c}</Pill>
              ))}
            </div>
          </header>

          {/* Key facts */}
          <dl className="grid grid-cols-2 divide-zinc-100 rounded-2xl border border-zinc-200 bg-white sm:grid-cols-4 sm:divide-x">
            <Fact icon={Film} label="Content" value={CONTENT_TYPE_LABELS[campaign.content_type] ?? campaign.content_type} />
            <Fact icon={CalendarDays} label="Dates" value={dates} />
            <Fact icon={UserRound} label="Spots left" value={`${spotsLeft} of ${campaign.spots}`} />
            <Fact icon={Users} label="Applicants" value={campaign.applicants_count ?? 0} />
          </dl>

          {/* Deliverables */}
          <section>
            <SectionTitle aside={`${campaign.deliverables.reduce((n, d) => n + d.count, 0)} posts in total`}>Deliverables</SectionTitle>
            <ul className="divide-y divide-zinc-100 rounded-2xl border border-zinc-200 bg-white">
              {campaign.deliverables.map((d) => (
                <li key={d.platform} className="flex items-center gap-3 px-4 py-3">
                  <PlatformIcon platform={d.platform} size={28} className="ring-0" />
                  <span className="flex-1 text-sm font-medium text-neutral-900">{platformLabel(d.platform)}</span>
                  <span className="text-sm text-neutral-500">
                    <span className="font-semibold text-neutral-950">{d.count}</span> {d.count === 1 ? 'video' : 'videos'}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {/* Brief */}
          <section>
            <SectionTitle>The brief</SectionTitle>
            <Card className="p-5">
              <p className="whitespace-pre-line text-[15px] leading-relaxed text-neutral-700">{campaign.description}</p>
            </Card>
          </section>

          {/* Requirements */}
          <section>
            <SectionTitle>Who can apply</SectionTitle>
            <div className="grid gap-3 sm:grid-cols-3">
              <Requirement label="Min. followers" value={req.min_followers ? `${formatCompact(req.min_followers)}+` : 'Anyone'} />
              <Requirement
                label="Location"
                value={req.locations?.length ? req.locations.map((l) => `${flagFor(l)} ${l}`).join(', ') : 'Anywhere'}
              />
              <Requirement label="Min. age" value={req.age_min ? `${req.age_min}+` : 'Any age'} />
            </div>
          </section>

          <AboutBrand brand={brand} />
          <MoreFromBrand brand={brand} currentId={campaign.id} embedded={embedded} />
        </div>

        <aside className="lg:sticky lg:top-24">
          <ActionCard campaign={campaign} application={application} />
        </aside>
      </div>
    </PageFade>
  )
}

function Fact({ icon: Icon, label, value }) {
  return (
    <div className="p-4">
      <dt className="flex items-center gap-1.5 text-xs font-medium text-neutral-500">
        <Icon className="size-3.5" aria-hidden /> {label}
      </dt>
      <dd className="mt-1 text-[15px] font-semibold text-neutral-950">{value}</dd>
    </div>
  )
}

function Requirement({ label, value }) {
  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-4">
      <p className="text-xs font-medium text-neutral-500">{label}</p>
      <p className="mt-1 text-[15px] font-semibold text-neutral-950">{value}</p>
    </div>
  )
}

function AboutBrand({ brand }) {
  if (!brand) return null
  return (
    <section>
      <SectionTitle>About the brand</SectionTitle>
      <Card className="p-5">
        <div className="flex items-start gap-4">
          <BrandLogo brand={brand} size={48} className="rounded-xl" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-neutral-950">{brand.name}</h3>
              {brand.is_verified ? (
                <Pill tone="blue" icon={ShieldCheck}>
                  Verified business
                </Pill>
              ) : (
                <Pill tone="orange" icon={AlertTriangle}>
                  Not verified yet
                </Pill>
              )}
            </div>
            {brand.domain && (
              <p className="mt-0.5 flex items-center gap-1 text-sm text-neutral-500">
                <Globe className="size-3.5" aria-hidden /> {brand.domain}
              </p>
            )}
            {brand.description && <p className="mt-3 text-sm leading-relaxed text-neutral-700">{brand.description}</p>}
            {brand.niches?.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {brand.niches.map((n) => (
                  <Pill key={n}>{n}</Pill>
                ))}
              </div>
            )}
          </div>
        </div>
      </Card>
    </section>
  )
}

function MoreFromBrand({ brand, currentId, embedded }) {
  const q = useQuery({ queryKey: ['campaigns', { brand_id: brand?.id }], queryFn: () => api.listCampaigns({ brand_id: brand.id }), enabled: !!brand })
  const others = (q.data?.campaigns ?? []).filter((c) => c.id !== currentId).slice(0, 3)
  if (!others.length) return null
  return (
    <section>
      <SectionTitle>More from {brand.name}</SectionTitle>
      <ul className="divide-y divide-zinc-100 rounded-2xl border border-zinc-200 bg-white">
        {others.map((c) => (
          <li key={c.id}>
            <Link
              to={embedded ? '/creator/marketplace/$campaignId' : '/campaigns/$campaignId'}
              params={{ campaignId: c.id }}
              className="group flex items-center gap-3 px-4 py-3 transition hover:bg-zinc-50"
            >
              <CoverImage seed={c.cover_seed} className="size-11 shrink-0 rounded-xl" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-neutral-950 group-hover:text-blue-600">{c.title}</span>
                <span className="block text-xs text-neutral-500">{CONTENT_TYPE_LABELS[c.content_type]}</span>
              </span>
              <span className="text-sm font-semibold text-neutral-950">{rateLabel(c.rate)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

// ---------- Action card ----------
function ActionCard({ campaign, application }) {
  const { user } = useSession()
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const [open, setOpen] = useState(false)
  const qc = useQueryClient()
  const apply = useMutation({
    mutationFn: api.applyToCampaign,
    onSuccess: ({ application: a }) => {
      setOpen(false)
      toast.success(a.status === 'accepted' ? 'Invite accepted. You’re on the campaign!' : 'Application sent. The brand will review it soon.')
      qc.invalidateQueries()
    },
    onError: (err) => toast.error(err.message),
  })

  let content
  if (!user) {
    content = (
      <>
        <Link to="/sign-in" search={{ role: 'creator', redirect: pathname }} className="block">
          <Button variant="black" size="lg" className="w-full" leftIcon={LogIn}>
            Sign in to apply
          </Button>
        </Link>
        <p className="mt-3 text-center text-[13px] text-neutral-500">New here? Setting up a creator profile takes about a minute.</p>
      </>
    )
  } else if (user.role === 'brand') {
    content = (
      <div className="rounded-xl bg-zinc-50 p-4 text-sm text-neutral-600 ring-1 ring-zinc-100">
        <p className="font-semibold text-neutral-900">You’re signed in as a brand</p>
        <p className="mt-1">Only creators can apply to campaigns.</p>
        <Link to={homeFor(user)} className="mt-3 inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline">
          Go to your dashboard <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    )
  } else if (!user.creator_id) {
    content = (
      <div className="rounded-xl bg-blue-50 p-4 text-sm text-blue-900 ring-1 ring-blue-100">
        <p className="font-semibold">Finish your creator profile to apply</p>
        <p className="mt-1 text-blue-800/80">Brands look at your accounts and videos before saying yes.</p>
        <Link to={homeFor(user)} className="mt-3 inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline">
          Set up my profile <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    )
  } else if (!application) {
    content = (
      <Button size="lg" className="w-full" leftIcon={Sparkles} onClick={() => setOpen(true)}>
        Apply to this campaign
      </Button>
    )
  } else if (application.status === 'invited') {
    content = (
      <>
        <StatusBlock tone="blue" icon={Mail} title="You’re invited" body={`${campaign.brand?.name ?? 'The brand'} invited you to this campaign. Accept to start working on it.`} />
        <Button
          size="lg"
          className="mt-3 w-full"
          leftIcon={Check}
          loading={apply.isPending}
          onClick={() => apply.mutate({ campaign_id: campaign.id, creator_id: user.creator_id, pitch: '' })}
        >
          Accept invite
        </Button>
      </>
    )
  } else if (application.status === 'accepted') {
    content = (
      <>
        <StatusBlock tone="green" icon={CheckCircle2} title="Accepted" body="You’re on this campaign. Film your video and submit it for review." />
        <Link to="/creator/jobs/$campaignId" params={{ campaignId: campaign.id }} className="mt-3 block">
          <Button variant="black" size="lg" className="w-full" rightIcon={ArrowRight}>
            Open job
          </Button>
        </Link>
      </>
    )
  } else if (application.status === 'rejected') {
    content = <StatusBlock tone="neutral" icon={XCircle} title="Not selected this time" body="The brand went with other creators. Plenty more campaigns are open." />
  } else {
    content = (
      <StatusBlock tone="amber" icon={Clock} title="Applied — waiting for the brand" body="The brand will look at your pitch and profile. You’ll get a message when they decide.">
        {application.pitch && <p className="mt-3 rounded-lg bg-white/70 p-3 text-[13px] italic text-neutral-600">“{application.pitch}”</p>}
      </StatusBlock>
    )
  }

  return (
    <Card className="overflow-hidden">
      <div className="border-b border-zinc-100 p-5">
        <p className="text-xs font-medium text-neutral-500">Rate</p>
        <p className="mt-0.5 text-[28px] font-bold leading-none tracking-tight text-neutral-950">{rateLabel(campaign.rate)}</p>
        {bonusLabel(campaign.rate) && <p className="mt-1 text-sm font-medium text-green-600">{bonusLabel(campaign.rate)} bonus</p>}
        <p className="mt-2 text-xs text-neutral-400">Listed by the brand. Paid directly by them.</p>
      </div>
      <div className="p-5">{content}</div>
      <dl className="grid grid-cols-2 gap-3 border-t border-zinc-100 bg-zinc-50/60 px-5 py-4 text-sm">
        <div>
          <dt className="text-xs text-neutral-500">Applicants</dt>
          <dd className="font-semibold text-neutral-950">{campaign.applicants_count ?? 0}</dd>
        </div>
        <div>
          <dt className="text-xs text-neutral-500">Creators accepted</dt>
          <dd className="font-semibold text-neutral-950">{campaign.creators_count ?? 0}</dd>
        </div>
      </dl>

      <ApplyModal
        open={open}
        onClose={() => setOpen(false)}
        campaign={campaign}
        loading={apply.isPending}
        onSubmit={(pitch) => apply.mutate({ campaign_id: campaign.id, creator_id: user.creator_id, pitch })}
      />
    </Card>
  )
}

const TONES = {
  green: 'bg-green-50 text-green-900 ring-green-100 [&_svg]:text-green-600',
  amber: 'bg-amber-50 text-amber-900 ring-amber-100 [&_svg]:text-amber-600',
  blue: 'bg-blue-50 text-blue-900 ring-blue-100 [&_svg]:text-blue-600',
  neutral: 'bg-zinc-50 text-neutral-800 ring-zinc-100 [&_svg]:text-neutral-500',
}

function StatusBlock({ tone, icon: Icon, title, body, children }) {
  return (
    <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 28 }} className={cn('rounded-xl p-4 ring-1', TONES[tone])} role="status">
      <p className="flex items-center gap-2 text-[15px] font-semibold">
        <motion.span initial={{ scale: 0.4, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 18, delay: 0.05 }}>
          <Icon className="size-5" aria-hidden />
        </motion.span>
        {title}
      </p>
      <p className="mt-1 text-sm opacity-80">{body}</p>
      {children}
    </motion.div>
  )
}

const PITCH_MIN = 20
const PITCH_MAX = 600

function ApplyModal({ open, onClose, campaign, loading, onSubmit }) {
  const [pitch, setPitch] = useState('')
  const [touched, setTouched] = useState(false)
  const trimmed = pitch.trim()
  const error = touched && trimmed.length < PITCH_MIN ? `Write at least ${PITCH_MIN} characters so the brand knows why you fit.` : null
  const submit = (e) => {
    e.preventDefault()
    setTouched(true)
    if (trimmed.length < PITCH_MIN) return
    onSubmit(trimmed)
  }
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Apply to this campaign"
      description={`${campaign.title} · ${campaign.brand?.name ?? ''}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="apply-form" loading={loading} rightIcon={ArrowRight}>
            Send application
          </Button>
        </>
      }
    >
      <form id="apply-form" onSubmit={submit} noValidate className="space-y-4">
        <Field label="Your pitch" hint="A few lines on why you’re a great fit. The brand sees it next to your profile and videos." error={error} required>
          {(props) => (
            <textarea
              {...props}
              rows={5}
              maxLength={PITCH_MAX}
              value={pitch}
              onChange={(e) => setPitch(e.target.value)}
              onBlur={() => setTouched(true)}
              placeholder="e.g. I film morning routines every week and my audience loves honest product demos…"
              className={cn(inputClass, 'resize-none')}
              autoFocus
            />
          )}
        </Field>
        <p className="text-right text-xs text-neutral-400">
          {pitch.length}/{PITCH_MAX}
        </p>
      </form>
    </Modal>
  )
}

// ---------- States ----------
function NotFound({ backTo }) {
  return (
    <EmptyState
      icon={SearchX}
      title="Campaign not found"
      description="It may have ended or been taken off the marketplace."
      action={
        <Link to={backTo}>
          <Button variant="black">Browse open campaigns</Button>
        </Link>
      }
      className="rounded-2xl border border-dashed border-zinc-200 bg-white"
    />
  )
}

function DetailSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading campaign">
      <Skeleton className="h-40 rounded-[20px] sm:h-52" />
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <Skeleton className="h-9 w-3/4" />
          <Skeleton className="h-5 w-1/3" />
          <Skeleton className="h-20 w-full rounded-2xl" />
          <Skeleton className="h-32 w-full rounded-2xl" />
          <Skeleton className="h-28 w-full rounded-2xl" />
        </div>
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    </div>
  )
}
