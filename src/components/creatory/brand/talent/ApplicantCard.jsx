// Applicant card (brand › Applicants): creator media strip + stats, pitch, Accept / ✕ / ⋯.
import { Link } from '@tanstack/react-router'
import { CalendarDays, Check, MessageSquare, Plus, RotateCcw, Star, UserRound, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatCompact, formatDate, formatPercent, timeAgo } from '@/lib/creatory/format'
import { Avatar, Button, Pill, VerifiedBadge, VideoThumb } from '@/components/creatory/ui'
import { MoreMenu, TierBadge } from './parts'

const FIT = {
  great: { label: 'Great fit', dot: 'bg-green-400' },
  good: { label: 'Good fit', dot: 'bg-sky-300' },
  fair: { label: 'Fair fit', dot: 'bg-white/70' },
}
const THUMB_VARIANTS = [undefined, 'zoom', 'mirror']

function joinedLabel(iso) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })
}

export function ApplicantCard({ application, onAccept, onReject, busy, menuOpen, onMenuOpenChange, onViewProfile, onMessage, className }) {
  const creator = application.creator
  if (!creator) return null
  const platforms = creator.platforms.map((p) => p.platform)
  const thumbs = [0, 1, 2].map((i) => creator.videos?.[i] ?? { id: `${creator.id}_x${i}` })
  const isNew = creator.tier === 'new' && !creator.stats.approved
  const fit = FIT[application.fit]
  const status = application.status
  const first = creator.name.split(' ')[0]

  return (
    <article
      aria-label={`${creator.name}, ${fit?.label ?? ''}`}
      className={cn(
        'group relative flex h-full flex-col rounded-card border border-white/80 bg-white/70 p-2 shadow-[0_10px_30px_-12px_rgba(40,30,80,0.12)] backdrop-blur-xl transition hover:bg-white hover:shadow-[0_18px_40px_-16px_rgba(40,30,80,0.22)]',
        className,
      )}
    >
      <div className="relative grid grid-cols-3 gap-1 overflow-hidden rounded-inner">
        {thumbs.map((v, i) => (
          <VideoThumb key={v.id} seed={v.id} image={v.thumbnail_url ?? creator.cover_url} variant={THUMB_VARIANTS[i]} views={v.views} aspect="3/4" className="rounded-none" />
        ))}
        {fit && (
          <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-white/50 bg-black/20 px-3 py-1 text-xs font-medium text-white backdrop-blur">
            <span className={cn('size-1.5 rounded-full', fit.dot)} aria-hidden />
            {fit.label}
          </span>
        )}
      </div>

      <div className="relative -mt-8 flex items-end gap-2 px-2">
        <Avatar name={creator.name} color={creator.avatar_color} src={creator.avatar_url} size={52} platforms={platforms} className="rounded-full ring-4 ring-white" />
        {isNew ? (
          <div className="mb-0.5 flex-1 rounded-inner border border-white/80 bg-white/90 px-3 py-1.5 shadow-sm backdrop-blur">
            <p className="flex items-center gap-1.5 text-[13px] font-medium text-neutral-950">
              <Plus className="size-4 shrink-0 text-neutral-900" strokeWidth={1.9} aria-hidden />
              New to Creatory
            </p>
            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-neutral-500">
              <CalendarDays className="size-3" aria-hidden /> Joined {joinedLabel(creator.joined_at)}
            </p>
          </div>
        ) : (
          <dl className="mb-0.5 grid flex-1 grid-cols-3 rounded-inner border border-white/80 bg-white/90 px-2 py-1.5 text-center shadow-sm backdrop-blur">
            <div>
              <dt className="text-[10px] text-neutral-500">Views</dt>
              <dd className="text-sm font-semibold">{formatCompact(creator.stats.views)}</dd>
            </div>
            <div>
              <dt className="text-[10px] text-neutral-500">Eng.</dt>
              <dd className="text-sm font-semibold">{formatPercent(creator.stats.engagement_rate)}</dd>
            </div>
            <div>
              <dt className="text-[10px] text-neutral-500">Posts</dt>
              <dd className="text-sm font-semibold">{formatCompact(creator.stats.posts)}</dd>
            </div>
          </dl>
        )}
      </div>

      <div className="flex flex-1 flex-col px-2 pb-1 pt-3">
        <div className="flex items-center gap-1.5">
          <Link to="/creators/$creatorId" params={{ creatorId: creator.id }} className="truncate text-base font-medium text-neutral-950 hover:underline">
            {creator.name}
          </Link>
          {creator.is_verified && <VerifiedBadge size={15} />}
          <TierBadge tier={creator.tier} />
          {creator.rating?.count > 0 && (
            <span className="flex shrink-0 items-center gap-0.5 text-[13px] font-medium">
              <Star className="size-3.5 fill-amber-400 text-amber-400" aria-hidden />
              {creator.rating.score.toFixed(1)} <span className="font-normal text-neutral-400">({creator.rating.count})</span>
            </span>
          )}
          <span className="ml-auto shrink-0 text-xs text-neutral-400" title={`Applied ${formatDate(application.created_at)}`}>
            {formatDate(application.created_at)}
          </span>
        </div>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] text-neutral-500">
          <span>
            {creator.location} · {creator.age}
          </span>
          {creator.stats.approved > 0 && (
            <span className="ml-auto text-xs text-neutral-400">
              {creator.stats.approved} approved · {creator.stats.rejected} rejected
            </span>
          )}
        </p>
        <p className="mt-2 flex items-center gap-1.5 text-xs text-neutral-500">
          <span className="size-1.5 rounded-full bg-green-500" aria-hidden /> Active <span className="font-medium text-neutral-800">{timeAgo(creator.last_active_at)}</span>
        </p>
        {application.campaign?.title && (
          <p className="mt-2.5">
            <span className="inline-flex max-w-full rounded-full border border-neutral-300/70 bg-white/60 px-3 py-1 text-xs font-medium text-neutral-700">
              <span className="truncate">{application.campaign.title}</span>
            </span>
          </p>
        )}
        {application.pitch ? (
          <blockquote className="mt-2.5 line-clamp-3 border-l-2 border-neutral-950/10 pl-3 text-[13px] leading-snug text-neutral-700">“{application.pitch}”</blockquote>
        ) : (
          status === 'invited' && <p className="mt-2.5 border-l-2 border-neutral-950/10 pl-3 text-[13px] text-neutral-500">You invited {first}. Waiting for them to accept.</p>
        )}

        <div className="mt-auto flex items-center gap-2 pt-4">
          {status === 'applied' && (
            <>
              <Button variant="black" className="flex-1" leftIcon={Check} disabled={busy} onClick={() => onAccept(application)}>
                Accept
              </Button>
              <button
                type="button"
                aria-label={`Reject ${creator.name}`}
                title="Reject"
                disabled={busy}
                onClick={() => onReject(application)}
                className="grid size-10 shrink-0 place-items-center rounded-full border border-neutral-300/70 bg-white/70 text-neutral-700 backdrop-blur transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-500/20 disabled:opacity-50"
              >
                <X className="size-5" strokeWidth={1.7} aria-hidden />
              </button>
            </>
          )}
          {status === 'accepted' && (
            <>
              <Pill tone="green" icon={Check} className="h-10 px-4">
                Accepted
              </Pill>
              <Button variant="outline" className="flex-1" leftIcon={MessageSquare} onClick={() => onMessage(application)}>
                Message
              </Button>
            </>
          )}
          {status === 'rejected' && (
            <Button variant="outline" className="flex-1" leftIcon={RotateCcw} disabled={busy} onClick={() => onAccept(application)}>
              Accept instead
            </Button>
          )}
          {status === 'invited' && (
            <>
              <Pill tone="purple" className="h-10 px-4">
                Invite sent
              </Pill>
              <Button variant="outline" className="flex-1" leftIcon={MessageSquare} onClick={() => onMessage(application)}>
                Message
              </Button>
            </>
          )}
          <MoreMenu
            label={`More actions for ${creator.name}`}
            open={menuOpen}
            onOpenChange={onMenuOpenChange}
            items={[
              { label: 'View profile', icon: UserRound, onClick: () => onViewProfile(application) },
              { label: 'Message', icon: MessageSquare, onClick: () => onMessage(application) },
            ]}
          />
        </div>
      </div>
    </article>
  )
}
