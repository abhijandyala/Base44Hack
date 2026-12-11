// Public creator profile (/creators/$creatorId). Modelled on the details side of the creator deck
// card: header with track record, stats strip, accounts + niches, audience bars, videos, history.
import { useQuery } from '@tanstack/react-query'
import { Link, useParams, useRouterState } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, BadgeCheck, Briefcase, CalendarDays, Crown, MapPin, MessageCircle, Pencil, Sprout, Star, TrendingUp, UserX } from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { CONTENT_TYPE_LABELS, formatCompact, formatPercent, platformLabel, timeAgo } from '@/lib/creatory/format'
import { useSession } from '@/lib/creatory/session'
import { Avatar, BrandLogo, Button, Card, EmptyState, ErrorState, PageFade, Pill, PlatformIcon, Skeleton, VideoThumb, stagger } from '../ui'
import { flagFor, SectionTitle } from './parts'

const TIERS = {
  top: { label: 'Top creator', tone: 'purple', icon: Crown },
  pro: { label: 'Pro', tone: 'blue', icon: TrendingUp },
  rising: { label: 'Rising', tone: 'green', icon: TrendingUp },
  new: { label: 'New', tone: 'new', icon: Sprout },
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
          <Link to="/">
            <Button variant="black">Back to the marketplace</Button>
          </Link>
        }
        className="rounded-2xl border border-dashed border-zinc-200 bg-white"
      />
    )
  } else if (q.isError) body = <ErrorState error={q.error} onRetry={() => q.refetch()} />
  else body = <Profile creator={q.data.creator} history={q.data.history ?? []} />

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <Link to="/" className="-ml-2 mb-4 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-neutral-500 hover:bg-zinc-100 hover:text-neutral-950">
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
    <PageFade>
      <Card className="overflow-clip rounded-[20px] shadow-[0_8px_30px_rgba(0,0,0,0.05)]">
        <div className="grid lg:grid-cols-[minmax(0,340px)_1fr]">
          <VideoPlayer creator={creator} />

          <div className="min-w-0 space-y-6 p-5 sm:p-8">
            {/* Header */}
            <header className="flex flex-wrap items-start gap-4">
              <Avatar name={creator.name} color={creator.avatar_color} size={72} platforms={platforms} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-bold tracking-tight text-neutral-950">{creator.name}</h1>
                  {creator.is_verified && <BadgeCheck className="size-5 text-green-500" aria-label="Verified creator" />}
                  {tier && (
                    <Pill tone={tier.tone} icon={tier.icon}>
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
                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-neutral-500">
                  <span className="size-1.5 rounded-full bg-green-500" aria-hidden /> Active {timeAgo(creator.last_active_at)}
                  <span aria-hidden>·</span>
                  <CalendarDays className="size-3.5" aria-hidden /> Joined {new Date(creator.joined_at).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })}
                </p>
              </div>
              <div className="text-right">
                {creator.rating?.count > 0 ? (
                  <p className="flex items-center justify-end gap-1 text-[15px] font-bold text-neutral-950">
                    <Star className="size-4 fill-amber-400 text-amber-400" aria-hidden />
                    {creator.rating.score.toFixed(1)} <span className="font-normal text-neutral-400">({creator.rating.count})</span>
                  </p>
                ) : (
                  <p className="text-sm text-neutral-400">No ratings yet</p>
                )}
                <p className="mt-0.5 text-xs text-neutral-500">
                  {creator.stats.approved} approved · {creator.stats.rejected} rejected
                </p>
              </div>
            </header>

            <ProfileActions creator={creator} />

            {/* Stats strip */}
            <dl className="grid grid-cols-3 gap-y-3 rounded-xl border border-zinc-200 px-2 py-3 text-center sm:grid-cols-5">
              {stats.map((s) => (
                <div key={s.label}>
                  <dt className="text-xs text-neutral-500">{s.label}</dt>
                  <dd className="mt-0.5 text-lg font-bold tracking-tight text-neutral-950">{s.value}</dd>
                </div>
              ))}
            </dl>

            {creator.bio && (
              <section>
                <SectionTitle>About</SectionTitle>
                <p className="text-[15px] leading-relaxed text-neutral-700">{creator.bio}</p>
              </section>
            )}

            {/* Accounts + niches */}
            <section className="grid gap-6 md:grid-cols-2">
              <div>
                <SectionTitle aside={`${creator.platforms.length} ${creator.platforms.length === 1 ? 'account' : 'accounts'}`}>Social accounts</SectionTitle>
                <ul className="divide-y divide-zinc-100 rounded-xl border border-zinc-200">
                  {creator.platforms.map((p) => (
                    <li key={p.platform} className="flex items-center gap-3 px-3.5 py-2.5">
                      <PlatformIcon platform={p.platform} size={26} className="ring-0" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-neutral-900">{p.handle}</span>
                        <span className="block text-xs text-neutral-500">{platformLabel(p.platform)}</span>
                      </span>
                      <span className="text-sm font-semibold text-neutral-950">{formatCompact(p.followers)}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <SectionTitle>Niches</SectionTitle>
                <div className="flex flex-wrap gap-1.5">
                  {creator.categories.map((c) => (
                    <Link key={c} to="/" search={{ category: c }} className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-[13px] font-medium text-neutral-800 transition hover:border-zinc-400">
                      {c}
                    </Link>
                  ))}
                </div>
              </div>
            </section>

            <Audience audience={creator.audience} source={platformLabel(creator.platforms[0]?.platform)} />
            <History history={history} />
          </div>
        </div>
      </Card>
    </PageFade>
  )
}

// Deck-style vertical player: big 9:16 tile, story progress bars, 3 thumbs to switch.
function VideoPlayer({ creator }) {
  const videos = creator.videos.length ? creator.videos : [{ id: `${creator.id}_x`, title: '', views: null }]
  const [active, setActive] = useState(0)
  const current = videos[active] ?? videos[0]
  return (
    <div className="relative bg-neutral-950 lg:min-h-full">
      <div className="relative mx-auto max-w-[340px] lg:sticky lg:top-20 lg:max-w-none">
        <AnimatePresence mode="wait">
          <motion.div key={current.id} initial={{ opacity: 0, scale: 1.02 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
            <VideoThumb seed={current.id} title={current.title} views={current.views} className="rounded-none" />
          </motion.div>
        </AnimatePresence>
        <div className="absolute inset-x-3 top-3 flex gap-1" aria-hidden>
          {videos.map((v, i) => (
            <span key={v.id} className={cn('h-0.5 flex-1 rounded-full transition-colors', i <= active ? 'bg-white' : 'bg-white/40')} />
          ))}
        </div>
        <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5" role="group" aria-label="Sample videos">
          {videos.map((v, i) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setActive(i)}
              aria-label={`Play ${v.title || `video ${i + 1}`}`}
              aria-pressed={i === active}
              className={cn('w-9 overflow-hidden rounded-md border-2 transition', i === active ? 'border-white' : 'border-transparent opacity-70 hover:opacity-100')}
            >
              <VideoThumb seed={v.id} className="rounded-none [&>span]:hidden" />
            </button>
          ))}
        </div>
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
      <Link to="/creator/profile">
        <Button variant="outline" leftIcon={Pencil}>
          Edit my profile
        </Button>
      </Link>
    )
  }
  if (user?.role === 'brand') {
    return (
      <Link to="/brand/discover" search={{ q: `@${creator.handle}` }}>
        <Button leftIcon={MessageCircle}>Invite {first} to a campaign</Button>
      </Link>
    )
  }
  if (!user) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-xl bg-zinc-50 p-3 ring-1 ring-zinc-100">
        <p className="min-w-0 flex-1 text-sm text-neutral-600">Want {first} to film for your brand?</p>
        <Link to="/sign-in" search={{ role: 'brand', redirect: pathname }}>
          <Button variant="black" size="sm" rightIcon={ArrowRight}>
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
    <section>
      <SectionTitle aside={source ? `From ${source}` : undefined}>Audience</SectionTitle>
      <div className="grid gap-6 rounded-xl border border-zinc-200 p-4 sm:grid-cols-2">
        <div>
          <p className="text-[13px] font-medium text-neutral-500">Gender</p>
          <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-zinc-100" role="img" aria-label={`Female ${female}%, male ${male}%`}>
            <motion.span className="h-full bg-blue-500" initial={{ width: 0 }} whileInView={{ width: `${female}%` }} viewport={{ once: true }} transition={{ duration: 0.6 }} />
            <motion.span className="h-full bg-green-500" initial={{ width: 0 }} whileInView={{ width: `${male}%` }} viewport={{ once: true }} transition={{ duration: 0.6, delay: 0.1 }} />
            {other > 0 && <span className="h-full bg-red-400" style={{ width: `${other}%` }} />}
          </div>
          <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-neutral-600">
            <li className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-blue-500" aria-hidden /> Female <b className="text-neutral-950">{female}%</b>
            </li>
            <li className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-green-500" aria-hidden /> Male <b className="text-neutral-950">{male}%</b>
            </li>
            {other > 0 && (
              <li className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-red-400" aria-hidden /> Other <b className="text-neutral-950">{other}%</b>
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
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-100">
                    <motion.span className="block h-full rounded-full bg-blue-500" initial={{ width: 0 }} whileInView={{ width: `${c.share}%` }} viewport={{ once: true }} transition={{ duration: 0.6, delay: i * 0.08 }} />
                  </span>
                  <span className="w-10 text-right font-semibold text-neutral-950">{c.share}%</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-neutral-400">Not enough data yet.</p>
          )}
        </div>
      </div>
    </section>
  )
}

function History({ history }) {
  return (
    <section>
      <SectionTitle aside={history.length || undefined}>Past campaigns</SectionTitle>
      {history.length ? (
        <motion.ul variants={stagger.container} initial="hidden" animate="show" className="divide-y divide-zinc-100 rounded-xl border border-zinc-200">
          {history.map((c) => (
            <motion.li key={c.id} variants={stagger.item}>
              <Link to="/campaigns/$campaignId" params={{ campaignId: c.id }} className="group flex items-center gap-3 px-3.5 py-3 transition hover:bg-zinc-50">
                <BrandLogo brand={c.brand} size={40} className="rounded-xl" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-neutral-950 group-hover:text-blue-600">{c.title}</span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-xs text-neutral-500">
                    {c.brand?.name} · {CONTENT_TYPE_LABELS[c.content_type] ?? c.content_type}
                  </span>
                </span>
                <span className="flex -space-x-1">
                  {c.platforms?.map((p) => (
                    <PlatformIcon key={p} platform={p} size={20} />
                  ))}
                </span>
              </Link>
            </motion.li>
          ))}
        </motion.ul>
      ) : (
        <div className="flex items-center gap-3 rounded-xl border border-dashed border-zinc-200 p-4 text-sm text-neutral-500">
          <span className="grid size-9 place-items-center rounded-full bg-zinc-100">
            <Briefcase className="size-4" aria-hidden />
          </span>
          No Creatory campaigns yet. Brands can be the first to work with this creator.
        </div>
      )}
    </section>
  )
}

function ProfileSkeleton() {
  return (
    <div className="grid overflow-hidden rounded-[20px] border border-zinc-200 bg-white lg:grid-cols-[340px_1fr]" aria-busy="true" aria-label="Loading profile">
      <Skeleton className="aspect-[9/16] w-full rounded-none" />
      <div className="space-y-5 p-8">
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
