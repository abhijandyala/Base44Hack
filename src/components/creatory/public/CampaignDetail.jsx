// Campaign listing page: public at /campaigns/$campaignId, and inside the creator app at
// /creator/marketplace/$campaignId (`embedded`). The right-hand action card adapts to who is looking.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams, useRouterState } from '@tanstack/react-router'
import { motion } from 'framer-motion'
import { AlertTriangle, ArrowLeft, ArrowRight, Check, CheckCircle2, Clock, Globe, LogIn, Mail, SearchX, UserRound, XCircle } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { bonusLabel, CONTENT_TYPE_LABELS, formatCompact, formatDate, platformLabel, rateLabel } from '@/lib/creatory/format'
import { homeFor, useSession } from '@/lib/creatory/session'
import { CampaignCard } from '../cards'
import { AppPage } from '../shell'
import { BrandLogo, Button, Card, CoverImage, EmptyState, ErrorState, Field, inputClass, Modal, PageFade, Pill, PlatformIcon, Skeleton, VerifiedBadge } from '../ui'
import { flagFor, panelSections, photoPill, SectionTitle } from './parts'

export default function CampaignDetail({ embedded = false }) {
  const { campaignId } = useParams({ strict: false })
  const { user, ready } = useSession()
  const creator_id = user?.role === 'creator' ? (user.creator_id ?? undefined) : undefined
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
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <BackLink to={backTo} />
      {body}
    </div>
  )
}

function BackLink({ to }) {
  return (
    <Link to={to} className="mb-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-neutral-500 transition hover:bg-white/70 hover:text-neutral-950">
      <ArrowLeft className="size-4" aria-hidden /> Marketplace
    </Link>
  )
}

function Detail({ campaign, application, embedded }) {
  const brand = campaign.brand
  const req = campaign.requirements ?? {}
  const spotsLeft = Math.max(0, (campaign.spots ?? 0) - (campaign.creators_count ?? 0))
  const dates = campaign.ends_at ? `${formatDate(campaign.starts_at)} – ${formatDate(campaign.ends_at)}` : 'Ongoing'
  const totalPosts = campaign.deliverables.reduce((n, d) => n + d.count, 0)
  // Inside the creator app the page title (h1) is AppPage's, so the photo headline steps down.
  const Title = embedded ? 'h2' : 'h1'

  return (
    <PageFade>
      {/* Photo header */}
      <CoverImage seed={campaign.cover_seed} image={campaign.cover_url} className="h-[340px] rounded-[28px] sm:h-[420px]">
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/10" />
        <div className="absolute inset-x-5 top-5 flex items-start justify-between gap-3 sm:inset-x-7 sm:top-6">
          <span className={photoPill}>{CONTENT_TYPE_LABELS[campaign.content_type] ?? campaign.content_type}</span>
          <div className="rounded-full bg-white/90 px-4 py-2 text-right shadow-sm backdrop-blur">
            <span className="text-base font-semibold text-neutral-950">{rateLabel(campaign.rate)}</span>
            {bonusLabel(campaign.rate) && <span className="ml-1.5 text-xs font-medium text-neutral-500">{bonusLabel(campaign.rate)}</span>}
          </div>
        </div>
        <div className="absolute inset-x-5 bottom-5 sm:inset-x-7 sm:bottom-7">
          <div className="flex items-center gap-2 text-[15px] font-medium text-white">
            <BrandLogo brand={brand} size={28} className="rounded-full ring-2 ring-white/60" />
            <span className="drop-shadow">{brand?.name}</span>
            {brand?.is_verified && <VerifiedBadge size={18} label="Verified brand" />}
          </div>
          <Title className="mt-3 max-w-3xl text-balance text-[30px] font-medium leading-[1.08] tracking-tight text-white drop-shadow sm:text-[44px]">{campaign.title}</Title>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {campaign.categories.map((c) => (
                <span key={c} className={photoPill}>
                  {c}
                </span>
              ))}
              {brand && !brand.is_verified && (
                <span className={cn(photoPill, 'border-orange-200/70 text-orange-50')}>
                  <AlertTriangle className="size-3.5" aria-hidden /> Unverified brand
                </span>
              )}
            </div>
            <div className="flex -space-x-1.5">
              {campaign.platforms.map((p) => (
                <PlatformIcon key={p} platform={p} size={34} />
              ))}
            </div>
          </div>
        </div>
      </CoverImage>

      <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="min-w-0 space-y-3">
          {/* One panel: key facts, deliverables, brief, requirements */}
          <Card className="p-6">
            <div className={panelSections}>
              <dl className="grid grid-cols-2 gap-y-4 sm:grid-cols-4">
                <Fact label="Content" value={CONTENT_TYPE_LABELS[campaign.content_type] ?? campaign.content_type} />
                <Fact label="Dates" value={dates} />
                <Fact label="Spots left" value={`${spotsLeft} of ${campaign.spots}`} />
                <Fact label="Applicants" value={campaign.applicants_count ?? 0} />
              </dl>

              {brand && !brand.is_verified && (
                <p className="flex items-start gap-3 text-sm text-neutral-600">
                  <AlertTriangle className="size-6 shrink-0 text-neutral-900" strokeWidth={1.7} aria-hidden />
                  <span className="pt-0.5">This brand isn’t verified yet. Wait for them to accept you before you film or send anything.</span>
                </p>
              )}

              <section>
                <SectionTitle aside={`${totalPosts} ${totalPosts === 1 ? 'video' : 'videos'} in total`}>Deliverables</SectionTitle>
                <ul className="divide-y divide-neutral-900/5">
                  {campaign.deliverables.map((d) => (
                    <li key={d.platform} className="flex items-center gap-3 py-2.5">
                      <PlatformIcon platform={d.platform} size={32} interactive={false} />
                      <span className="flex-1 text-[15px] text-neutral-900">{platformLabel(d.platform)}</span>
                      <span className="text-sm text-neutral-500">
                        <span className="font-medium text-neutral-950">{d.count}</span> {d.count === 1 ? 'video' : 'videos'}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>

              <section>
                <SectionTitle>The brief</SectionTitle>
                <p className="whitespace-pre-line text-[15px] leading-relaxed text-neutral-700">{campaign.description}</p>
              </section>

              <section>
                <SectionTitle>Who can apply</SectionTitle>
                <dl className="divide-y divide-neutral-900/5">
                  <Row label="Min. followers" value={req.min_followers ? `${formatCompact(req.min_followers)}+` : 'Anyone'} />
                  <Row label="Location" value={req.locations?.length ? req.locations.map((l) => `${flagFor(l)} ${l}`).join(', ') : 'Anywhere'} />
                  <Row label="Min. age" value={req.age_min ? `${req.age_min}+` : 'Any age'} />
                </dl>
              </section>
            </div>
          </Card>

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

function Fact({ label, value }) {
  return (
    <div className="min-w-0 pr-3">
      <dt className="text-[13px] text-neutral-500">{label}</dt>
      <dd className="mt-1 text-lg font-medium tracking-tight text-neutral-950">{value}</dd>
    </div>
  )
}

function Row({ label, value }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="text-sm text-neutral-500">{label}</dt>
      <dd className="text-right text-[15px] font-medium text-neutral-950">{value}</dd>
    </div>
  )
}

function AboutBrand({ brand }) {
  if (!brand) return null
  return (
    <Card as="section" className="p-6">
      <div className="flex items-start gap-4">
        <BrandLogo brand={brand} size={52} className="rounded-full" />
        <div className="min-w-0 flex-1">
          <h2 className="flex flex-wrap items-center gap-1.5 text-lg font-medium tracking-tight text-neutral-950">
            About {brand.name}
            {brand.is_verified && <VerifiedBadge size={18} label="Verified business" />}
          </h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-neutral-500">
            {brand.domain && (
              <span className="inline-flex items-center gap-1">
                <Globe className="size-3.5" aria-hidden /> {brand.domain}
              </span>
            )}
            <span>{brand.is_verified ? 'Verified business' : 'Not verified yet'}</span>
          </p>
        </div>
      </div>
      {brand.description && <p className="mt-4 text-[15px] leading-relaxed text-neutral-700">{brand.description}</p>}
      {brand.niches?.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {brand.niches.map((n) => (
            <Pill key={n} className="px-3 py-1 font-medium">
              {n}
            </Pill>
          ))}
        </div>
      )}
    </Card>
  )
}

function MoreFromBrand({ brand, currentId, embedded }) {
  const q = useQuery({
    queryKey: ['campaigns', { brand_id: brand?.id }],
    queryFn: () => api.listCampaigns({ brand_id: brand.id }),
    enabled: !!brand,
  })
  const others = (q.data?.campaigns ?? []).filter((c) => c.id !== currentId).slice(0, 3)
  if (!others.length) return null
  return (
    <section aria-labelledby="more-from-brand" className="pt-5">
      <h2 id="more-from-brand" className="mb-4 text-xl font-medium tracking-tight text-neutral-950">
        More from {brand.name}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {others.map((c) => (
          <li key={c.id}>
            <CampaignCard campaign={c} to={embedded ? '/creator/marketplace/$campaignId' : '/campaigns/$campaignId'} params={{ campaignId: c.id }} className="h-full" />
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
        <p className="mt-3 text-center text-[13px] text-neutral-500">New here? A creator profile takes about a minute, then you can start earning on the side.</p>
      </>
    )
  } else if (user.role === 'brand') {
    content = (
      <StatusBlock tone="neutral" icon={UserRound} title="You’re signed in as a brand" body="Only creators can apply to campaigns.">
        <Link to={homeFor(user)} className="mt-4 block">
          <Button variant="dark" size="lg" className="w-full" rightIcon={ArrowRight}>
            Go to your dashboard
          </Button>
        </Link>
      </StatusBlock>
    )
  } else if (!user.creator_id) {
    content = (
      <StatusBlock tone="blue" icon={UserRound} title="Finish your creator profile to apply" body="Brands look at your accounts and videos before saying yes.">
        <Link to={homeFor(user)} className="mt-4 block">
          <Button variant="black" size="lg" className="w-full" rightIcon={ArrowRight}>
            Set up my profile
          </Button>
        </Link>
      </StatusBlock>
    )
  } else if (!application) {
    content = (
      <Button variant="black" size="lg" className="w-full" rightIcon={ArrowRight} onClick={() => setOpen(true)}>
        Apply to this campaign
      </Button>
    )
  } else if (application.status === 'invited') {
    content = (
      <>
        <StatusBlock tone="blue" icon={Mail} title="You’re invited" body={`${campaign.brand?.name ?? 'The brand'} invited you to this campaign. Accept to start working on it.`} />
        <Button
          variant="black"
          size="lg"
          className="mt-4 w-full"
          leftIcon={Check}
          loading={apply.isPending}
          onClick={() =>
            apply.mutate({
              campaign_id: campaign.id,
              creator_id: user.creator_id,
              pitch: '',
            })
          }
        >
          Accept invite
        </Button>
      </>
    )
  } else if (application.status === 'accepted') {
    content = (
      <>
        <StatusBlock tone="green" icon={CheckCircle2} title="Accepted" body="You’re on this campaign. Film your video and submit it for review." />
        <Link to="/creator/jobs/$campaignId" params={{ campaignId: campaign.id }} className="mt-4 block">
          <Button variant="dark" size="lg" className="w-full" rightIcon={ArrowRight}>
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
        {application.pitch && <p className="mt-3 border-l-2 border-neutral-900/10 pl-3 text-[13px] italic text-neutral-600">“{application.pitch}”</p>}
      </StatusBlock>
    )
  }

  return (
    <>
      <Card className="divide-y divide-neutral-900/5 px-6">
        <div className="py-6">
          <p className="text-[15px] font-medium text-neutral-800">Rate</p>
          <p className="mt-2 text-[40px] font-medium leading-none tracking-tight text-neutral-950">{rateLabel(campaign.rate)}</p>
          {bonusLabel(campaign.rate) && <p className="mt-2 text-sm font-medium text-green-600">{bonusLabel(campaign.rate)} bonus</p>}
          <p className="mt-3 text-xs text-neutral-400">Set by the brand and paid by them directly. Creatory never handles the money.</p>
        </div>
        <div className="py-6">{content}</div>
        <dl className="grid grid-cols-2 gap-3 py-5 text-sm">
          <div>
            <dt className="text-[13px] text-neutral-500">Applicants</dt>
            <dd className="mt-0.5 text-lg font-medium text-neutral-950">{campaign.applicants_count ?? 0}</dd>
          </div>
          <div>
            <dt className="text-[13px] text-neutral-500">Creators accepted</dt>
            <dd className="mt-0.5 text-lg font-medium text-neutral-950">{campaign.creators_count ?? 0}</dd>
          </div>
        </dl>
      </Card>

      <ApplyModal
        open={open}
        onClose={() => setOpen(false)}
        campaign={campaign}
        loading={apply.isPending}
        onSubmit={(pitch) =>
          apply.mutate({
            campaign_id: campaign.id,
            creator_id: user.creator_id,
            pitch,
          })
        }
      />
    </>
  )
}

// Flat status: a plain icon + text (no container). Tone only where the meaning matters.
const TONES = {
  green: 'text-green-600',
  amber: 'text-amber-600',
  blue: 'text-neutral-900',
  neutral: 'text-neutral-900',
}

function StatusBlock({ tone, icon: Icon, title, body, children }) {
  return (
    <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 28 }} role="status">
      <div className="flex items-start gap-3">
        <motion.span
          initial={{ scale: 0.4, rotate: -20 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{
            type: 'spring',
            stiffness: 500,
            damping: 18,
            delay: 0.05,
          }}
          className={cn('shrink-0 pt-0.5', TONES[tone])}
        >
          <Icon className="size-6" strokeWidth={1.7} aria-hidden />
        </motion.span>
        <div className="min-w-0">
          <p className="text-lg font-medium leading-snug tracking-tight text-neutral-950">{title}</p>
          <p className="mt-0.5 text-sm text-neutral-500">{body}</p>
        </div>
      </div>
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
          <Button type="submit" variant="black" form="apply-form" loading={loading} rightIcon={ArrowRight}>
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
          <Button variant="outline">Browse open campaigns</Button>
        </Link>
      }
      className="rounded-[28px] border border-white/80 bg-white/60 backdrop-blur-xl"
    />
  )
}

function DetailSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading campaign">
      <Skeleton className="h-[340px] rounded-[28px] bg-white/60 sm:h-[420px]" />
      <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Skeleton className="h-[420px] w-full rounded-[28px] bg-white/60" />
        <Skeleton className="h-80 w-full rounded-[28px] bg-white/60" />
      </div>
    </div>
  )
}
