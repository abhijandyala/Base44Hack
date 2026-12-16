// Public creator profile (/creators/$creatorId). Modelled on the details side of the creator deck
// card: header with track record, stats strip, accounts + niches, audience bars, videos, history.
import { useQuery } from '@tanstack/react-query'
import { Link, useParams, useRouterState } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Briefcase, Crown, MapPin, MessageCircle, Pencil, Sprout, Star, TrendingUp, UserX } from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { CONTENT_TYPE_LABELS, formatCompact, formatPercent, platformLabel, timeAgo } from '@/lib/creatory/format'
import { useSession } from '@/lib/creatory/session'
import { Avatar, BrandLogo, Button, Card, CoverImage, EmptyState, ErrorState, PageFade, Pill, PlatformIcon, Skeleton, VerifiedBadge, VideoThumb, stagger } from '../ui'
import { flagFor, panelSections, photoPill, SectionTitle } from './parts'

const TIERS = {
  top: { label: 'Top creator', tone: 'dark', icon: Crown },
  pro: { label: 'Pro', tone: 'neutral', icon: TrendingUp },
  rising: { label: 'Rising', tone: 'neutral', icon: TrendingUp },
  new: { label: 'New', tone: 'neutral', icon: Sprout },
}

export default function CreatorProfile() {
  const { creatorId } = useParams({ strict: false })
  const q = useQuery({ queryKey: ['creator', creatorId], queryFn: () => api.getCreator({ creator_id: creatorId }), enabled: !!creatorId })

  let body
  if (q.isPending) body = <ProfileSkeleton />
  else if (q.isError && q.error?.code === 'not_found') {
    body = (
      <EmptyState
        icon={UserX}
        title="Creator not found"
        description="This profile isn’t available. It may have been removed or the link is wrong."
        action={
          <Link to="/marketplace">
            <Button variant="outline">Back to the marketplace</Button>
          </Link>
        }
        className="rounded-[28px] border border-white/80 bg-white/60 backdrop-blur-xl"
      />
    )
  } else if (q.isError) body = <ErrorState error={q.error} onRetry={() => q.refetch()} />
  else body = <Profile creator={q.data.creator} history={q.data.history ?? []} />

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <Link to="/marketplace" className="mb-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-neutral-500 transition hover:bg-white/70 hover:text-neutral-950">
        <ArrowLeft className="size-4" aria-hidden /> Marketplace
      </Link>
      {body}
    </div>
  )
}

function Profile({ creator, history }) {
  const platforms = creator.platforms.map((p) => p.platform)
  const followers = creator.platforms.reduce((n, p) => n + (p.followers ?? 0), 0)
  const tier = TIERS[creator.tier]
  const stats = [
    { label: 'Views', value: formatCompact(creator.stats.views) },
    { label: 'Posts', value: formatCompact(creator.stats.posts) },
    { label: 'Eng.', value: formatPercent(creator.stats.engagement_rate) },
    { label: 'Followers', value: formatCompact(followers) },
    { label: 'Approved', value: creator.stats.approved },
  ]

  return (
    <PageFade className="grid gap-3 lg:grid-cols-[minmax(0,360px)_1fr] lg:items-start">
      <VideoPlayer creator={creator} />

      <div className="min-w-0 space-y-3">
        {/* Header panel */}
        <Card className="p-6">
          <header className="flex flex-wrap items-start gap-4">
            <Avatar name={creator.name} color={creator.avatar_color} src={creator.avatar_url} size={72} platforms={platforms} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-[28px] font-medium leading-tight tracking-tight text-neutral-950">{creator.name}</h1>
                {creator.is_verified && <VerifiedBadge size={20} label="Verified creator" />}
                {tier && (
                  <Pill tone={tier.tone} icon={tier.icon} className="font-medium">
                    {tier.label}
                  </Pill>
                )}
              </div>
              <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-sm text-neutral-500">
                <span>@{creator.handle}</span>
                <span aria-hidden>·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5" aria-hidden />
                  {creator.location}
                </span>
                <span aria-hidden>·</span>
                <span>{creator.age}</span>
              </p>
              <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-neutral-500">
                <span className="size-1.5 rounded-full bg-green-500" aria-hidden /> Active {timeAgo(creator.last_active_at)}
                <span aria-hidden>·</span>
                Joined {new Date(creator.joined_at).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })}
              </p>
            </div>
            <div className="text-right">
              {creator.rating?.count > 0 ? (
                <p className="flex items-center justify-end gap-1 text-lg font-medium text-neutral-950">
                  <Star className="size-4 fill-amber-400 text-amber-400" aria-hidden />
                  {creator.rating.score.toFixed(1)} <span className="text-sm font-normal text-neutral-400">({creator.rating.count})</span>
                </p>
              ) : (
                <p className="text-sm text-neutral-400">No ratings yet</p>
              )}
              <p className="mt-0.5 text-xs text-neutral-500">
                {creator.stats.approved} approved · {creator.stats.rejected} rejected
              </p>
            </div>
          </header>

          <dl className="mt-6 grid grid-cols-3 gap-y-4 border-t border-neutral-900/5 pt-5 sm:grid-cols-5">
            {stats.map((s) => (
              <div key={s.label}>
                <dt className="text-[13px] text-neutral-500">{s.label}</dt>
                <dd className="mt-1 text-[26px] font-medium leading-none tracking-tight text-neutral-950">{s.value}</dd>
              </div>
            ))}
          </dl>

          <ProfileActions creator={creator} />
        </Card>

        {/* About, accounts, niches */}
        <Card className="p-6">
          <div className={panelSections}>
            {creator.bio && (
              <section>
                <SectionTitle>About</SectionTitle>
                <p className="text-[15px] leading-relaxed text-neutral-700">{creator.bio}</p>
              </section>
            )}
            <section className="grid gap-6 md:grid-cols-2">
              <div>
                <SectionTitle aside={`${creator.platforms.length} ${creator.platforms.length === 1 ? 'account' : 'accounts'}`}>Social accounts</SectionTitle>
                <ul className="divide-y divide-neutral-900/5">
                  {creator.platforms.map((p) => (
                    <li key={p.platform} className="flex items-center gap-3 py-2.5">
                      <PlatformIcon platform={p.platform} size={32} interactive={false} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-neutral-900">{p.handle}</span>
                        <span className="block text-xs text-neutral-500">{platformLabel(p.platform)}</span>
                      </span>
                      <span className="text-[15px] font-medium text-neutral-950">{formatCompact(p.followers)}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <SectionTitle>Niches</SectionTitle>
                <div className="flex flex-wrap gap-2">
                  {creator.categories.map((c) => (
                    <Link
                      key={c}
                      to="/marketplace"
                      search={{ category: c }}
                      className="rounded-full border border-neutral-300/70 px-3.5 py-1.5 text-[13px] font-medium text-neutral-800 transition hover:border-neutral-950 hover:bg-neutral-950 hover:text-white"
                    >
                      {c}
                    </Link>
                  ))}
                </div>
              </div>
            </section>
          </div>
        </Card>

        <Audience audience={creator.audience} source={platformLabel(creator.platforms[0]?.platform)} />
        <History history={history} />
      </div>
    </PageFade>
  )
}

const THUMB_VARIANTS = [undefined, 'zoom', 'mirror']

// Deck-style vertical player: big 9:16 photo tile, story progress bars, thumbs to switch.
function VideoPlayer({ creator }) {
  const videos = creator.videos.length ? creator.videos : [{ id: `${creator.id}_x`, title: '', views: null }]
  const [active, setActive] = useState(0)
  const current = videos[active] ?? videos[0]
  const imageFor = (v) => v.thumbnail_url ?? creator.cover_url
  return (
    <div className="relative mx-auto w-full max-w-[360px] overflow-hidden rounded-[28px] bg-neutral-950 shadow-[0_18px_40px_-18px_rgba(40,30,80,0.35)] lg:sticky lg:top-24 lg:max-w-none">
      <AnimatePresence mode="wait">
        <motion.div key={current.id} initial={{ opacity: 0, scale: 1.02 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
          <VideoThumb seed={current.id} image={imageFor(current)} variant={THUMB_VARIANTS[active % 3]} className="rounded-none" />
        </motion.div>
      </AnimatePresence>
      <div aria-live="polite" className="absolute inset-x-4 top-7 flex items-start justify-between gap-3 text-white">
        {current.title && <p className="line-clamp-2 text-[15px] font-medium leading-snug drop-shadow">{current.title}</p>}
        {current.views != null && <span className={cn(photoPill, 'shrink-0 bg-black/15')}>{formatCompact(current.views)} views</span>}
      </div>
      <div className="absolute inset-x-4 top-3.5 flex gap-1" aria-hidden>
        {videos.map((v, i) => (
          <span key={v.id} className={cn('h-0.5 flex-1 rounded-full transition-colors', i <= active ? 'bg-white' : 'bg-white/40')} />
        ))}
      </div>
      <div className="absolute inset-x-0 bottom-4 flex justify-center gap-2" role="group" aria-label="Sample videos">
        {videos.map((v, i) => (
          <button
            key={v.id}
            type="button"
            onClick={() => setActive(i)}
            aria-label={`Play ${v.title || `video ${i + 1}`}`}
            aria-pressed={i === active}
            className={cn('w-11 overflow-hidden rounded-xl border-2 transition', i === active ? 'border-white' : 'border-transparent opacity-70 hover:opacity-100')}
          >
            <VideoThumb seed={v.id} image={imageFor(v)} variant={THUMB_VARIANTS[i % 3]} className="rounded-none [&>span]:hidden" />
          </button>
        ))}
      </div>
    </div>
  )
}

function ProfileActions({ creator }) {
  const { user } = useSession()
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const first = creator.name.split(' ')[0]
  if (user?.role === 'creator' && user.creator_id === creator.id) {
    return (
      <Link to="/creator/profile" className="mt-5 inline-block">
        <Button variant="outline" leftIcon={Pencil}>
          Edit my profile
        </Button>
      </Link>
    )
  }
  if (user?.role === 'brand') {
    return (
      <Link to="/brand/discover" search={{ q: `@${creator.handle}` }} className="mt-5 inline-block">
        <Button leftIcon={MessageCircle}>Invite {first} to a campaign</Button>
      </Link>
    )
  }
  if (!user) {
    return (
      <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-neutral-900/5 pt-5">
        <p className="min-w-0 flex-1 text-[15px] text-neutral-600">Want {first} to film a short video for your brand? Most creators here charge $10–$25 a clip.</p>
        <Link to="/sign-in" search={{ role: 'brand', redirect: pathname }}>
          <Button variant="black" rightIcon={ArrowRight}>
            Hire creators like {first}
          </Button>
        </Link>
      </div>
    )
  }
  return null
}

function Audience({ audience, source }) {
  if (!audience) return null
  const female = audience.female ?? 0
  const male = audience.male ?? 0
  const other = Math.max(0, 100 - female - male)
  return (
    <Card as="section" className="p-6">
      <SectionTitle aside={source ? `From ${source}` : undefined}>Audience</SectionTitle>
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <p className="text-[13px] font-medium text-neutral-500">Gender</p>
          <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-neutral-900/5" role="img" aria-label={`Female ${female}%, male ${male}%`}>
            <motion.span className="h-full bg-blue-600" initial={{ width: 0 }} whileInView={{ width: `${female}%` }} viewport={{ once: true }} transition={{ duration: 0.6 }} />
            <motion.span className="h-full bg-neutral-900" initial={{ width: 0 }} whileInView={{ width: `${male}%` }} viewport={{ once: true }} transition={{ duration: 0.6, delay: 0.1 }} />
            {other > 0 && <span className="h-full bg-neutral-300" style={{ width: `${other}%` }} />}
          </div>
          <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-neutral-600">
            <li className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-blue-600" aria-hidden /> Female <b className="text-neutral-950">{female}%</b>
            </li>
            <li className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-neutral-900" aria-hidden /> Male <b className="text-neutral-950">{male}%</b>
            </li>
            {other > 0 && (
              <li className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-neutral-300" aria-hidden /> Other <b className="text-neutral-950">{other}%</b>
              </li>
            )}
          </ul>
        </div>
        <div>
          <p className="text-[13px] font-medium text-neutral-500">Top countries</p>
          {audience.countries?.length ? (
            <ul className="mt-2 space-y-2">
              {audience.countries.map((c, i) => (
                <li key={c.code} className="flex items-center gap-2.5 text-sm">
                  <span className="w-12 shrink-0 font-medium text-neutral-800">
                    <span aria-hidden>{flagFor(c.code)}</span> {c.code}
                  </span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-900/5">
                    <motion.span className="block h-full rounded-full bg-blue-600" initial={{ width: 0 }} whileInView={{ width: `${c.share}%` }} viewport={{ once: true }} transition={{ duration: 0.6, delay: i * 0.08 }} />
                  </span>
                  <span className="w-10 text-right font-medium text-neutral-950">{c.share}%</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-neutral-400">Not enough data yet.</p>
          )}
        </div>
      </div>
    </Card>
  )
}

function History({ history }) {
  return (
    <Card as="section" className="p-6">
      <SectionTitle aside={history.length || undefined}>Past campaigns</SectionTitle>
      {history.length ? (
        <motion.ul variants={stagger.container} initial="hidden" animate="show" className="-mx-2 divide-y divide-neutral-900/5">
          {history.map((c) => (
            <motion.li key={c.id} variants={stagger.item}>
              <Link to="/campaigns/$campaignId" params={{ campaignId: c.id }} className="group flex items-center gap-3 rounded-2xl px-2 py-3 transition hover:bg-white/70">
                <CoverImage seed={c.cover_seed} image={c.cover_url} className="size-12 shrink-0 rounded-2xl" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium text-neutral-950">{c.title}</span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-xs text-neutral-500">
                    <BrandLogo brand={c.brand} size={16} />
                    {c.brand?.name} · {CONTENT_TYPE_LABELS[c.content_type] ?? c.content_type}
                  </span>
                </span>
                <span className="flex -space-x-1">
                  {c.platforms?.map((p) => (
                    <PlatformIcon key={p} platform={p} size={26} />
                  ))}
                </span>
              </Link>
            </motion.li>
          ))}
        </motion.ul>
      ) : (
        <div className="flex items-center gap-3 text-sm text-neutral-500">
          <Briefcase className="size-6 shrink-0 text-neutral-900" strokeWidth={1.7} aria-hidden />
          No Creatory campaigns yet. Brands can be the first to work with this creator.
        </div>
      )}
    </Card>
  )
}

function ProfileSkeleton() {
  return (
    <div className="grid gap-3 lg:grid-cols-[360px_1fr]" aria-busy="true" aria-label="Loading profile">
      <Skeleton className="aspect-[9/16] w-full rounded-[28px] bg-white/60" />
      <div className="space-y-5 rounded-[28px] border border-white/80 bg-white/60 p-6">
        <div className="flex items-center gap-4">
          <Skeleton className="size-[72px] rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-6 w-1/2" />
            <Skeleton className="h-4 w-1/3" />
          </div>
        </div>
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-4 w-full" />
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <Skeleton className="h-24 w-full" />
      </div>
    </div>
  )
}
