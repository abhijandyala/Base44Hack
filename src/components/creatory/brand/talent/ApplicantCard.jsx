// Applicant card (brand › Applicants): creator media strip + stats, pitch, Accept / ✕ / ⋯.
import { Link } from '@tanstack/react-router'
import { BadgeCheck, CalendarDays, Check, MessageSquare, Plus, RotateCcw, Star, UserRound, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatCompact, formatDate, formatPercent, timeAgo } from '@/lib/creatory/format'
import { Avatar, Button, Pill, VideoThumb } from '@/components/creatory/ui'
import { MoreMenu, TierBadge } from './parts'

const FIT = {
  great: { label: 'Great fit', className: 'bg-green-500/90 text-white' },
  good: { label: 'Good fit', className: 'bg-blue-500/90 text-white' },
  fair: { label: 'Fair fit', className: 'bg-white/90 text-neutral-700' },
}

function joinedLabel(iso) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })
}

export function ApplicantCard({ application, onAccept, onReject, busy, menuOpen, onMenuOpenChange, onViewProfile, onMessage, className }) {
  const creator = application.creator
  if (!creator) return null
  const platforms = creator.platforms.map((p) => p.platform)
  const thumbs = creator.videos?.length ? creator.videos : [{ id: `${creator.id}_x` }]
  const isNew = creator.tier === 'new' && !creator.stats.approved
  const fit = FIT[application.fit]
  const status = application.status
  const first = creator.name.split(' ')[0]

  return (
    <article
      aria-label={`${creator.name}, ${fit?.label ?? ''}`}
      className={cn('relative flex h-full flex-col rounded-3xl border border-zinc-200 bg-white p-2 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition hover:shadow-lg hover:shadow-black/5', className)}
    >
      <div className="relative grid grid-cols-3 gap-1 overflow-hidden rounded-[18px]">
        {[0, 1, 2].map((i) =>
          thumbs[i] ? <VideoThumb key={thumbs[i].id} seed={thumbs[i].id} views={thumbs[i].views} aspect="3/4" className="rounded-none" /> : <div key={i} className="aspect-[3/4] bg-zinc-100" />,
        )}
        {fit && <span className={cn('absolute left-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-semibold shadow-sm backdrop-blur', fit.className)}>{fit.label}</span>}
      </div>

      <div className="relative -mt-8 flex items-end gap-2 px-2">
        <Avatar name={creator.name} color={creator.avatar_color} size={52} platforms={platforms} className="rounded-full ring-4 ring-white" />
        {isNew ? (
          <div className="mb-0.5 flex-1 rounded-xl bg-violet-50 px-3 py-1.5 text-violet-700 shadow-sm">
            <p className="flex items-center gap-1 text-[13px] font-semibold">
              <Plus className="size-3.5" aria-hidden /> New to Creatory
            </p>
            <p className="flex items-center gap-1 text-[11px] text-violet-600/80">
              <CalendarDays className="size-3" aria-hidden /> Joined {joinedLabel(creator.joined_at)}
            </p>
          </div>
        ) : (
          <dl className="mb-0.5 grid flex-1 grid-cols-3 rounded-xl border border-zinc-100 bg-white/95 px-2 py-1.5 text-center shadow-sm backdrop-blur">
            <div>
              <dt className="text-[10px] text-neutral-500">Views</dt>
              <dd className="text-sm font-bold">{formatCompact(creator.stats.views)}</dd>
            </div>
            <div>
              <dt className="text-[10px] text-neutral-500">Eng.</dt>
              <dd className="text-sm font-bold">{formatPercent(creator.stats.engagement_rate)}</dd>
            </div>
            <div>
              <dt className="text-[10px] text-neutral-500">Posts</dt>
              <dd className="text-sm font-bold">{formatCompact(creator.stats.posts)}</dd>
            </div>
          </dl>
        )}
      </div>

      <div className="flex flex-1 flex-col px-2 pb-1 pt-3">
        <div className="flex items-center gap-1.5">
          <Link to="/creators/$creatorId" params={{ creatorId: creator.id }} className="truncate text-[16px] font-semibold text-neutral-950 hover:underline">
            {creator.name}
          </Link>
          <TierBadge tier={creator.tier} />
          {creator.is_verified && <BadgeCheck className="size-4 shrink-0 text-green-500" aria-label="Verified" />}
          {creator.rating?.count > 0 && (
            <span className="flex shrink-0 items-center gap-0.5 text-[13px] font-semibold">
              <Star className="size-3.5 fill-amber-400 text-amber-400" aria-hidden />
              {creator.rating.score.toFixed(1)} <span className="font-normal text-neutral-400">({creator.rating.count})</span>
            </span>
          )}
          <span className="ml-auto shrink-0 text-xs text-neutral-400" title={`Applied ${formatDate(application.created_at)}`}>
            {formatDate(application.created_at)}
          </span>
        </div>
        <p className="mt-0.5 flex items-center gap-2 text-[13px] text-neutral-500">
          <span className="truncate">
            {creator.location} · {creator.age}
          </span>
          {creator.stats.approved > 0 && (
            <span className="ml-auto shrink-0 text-xs text-neutral-400">
              {creator.stats.approved} approved · {creator.stats.rejected} rejected
            </span>
          )}
        </p>
        <p className="mt-2 flex items-center gap-1.5 text-xs text-neutral-500">
          <span className="size-1.5 rounded-full bg-green-500" aria-hidden /> Active <strong className="font-semibold text-neutral-800">{timeAgo(creator.last_active_at)}</strong>
        </p>
        <p className="mt-1 truncate text-[13px] text-neutral-400">{application.campaign?.title}</p>
        {application.pitch ? (
          <blockquote className="mt-2 line-clamp-3 rounded-xl bg-zinc-50 px-3 py-2 text-[13px] leading-snug text-neutral-700">“{application.pitch}”</blockquote>
        ) : (
          status === 'invited' && <p className="mt-2 rounded-xl bg-zinc-50 px-3 py-2 text-[13px] text-neutral-500">You invited {first}. Waiting for them to accept.</p>
        )}

        <div className="mt-auto flex items-center gap-2 pt-3">
          {status === 'applied' && (
            <>
              <Button className="flex-1 bg-gradient-to-b from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700" leftIcon={Check} disabled={busy} onClick={() => onAccept(application)}>
                Accept
              </Button>
              <button
                type="button"
                aria-label={`Reject ${creator.name}`}
                title="Reject"
                disabled={busy}
                onClick={() => onReject(application)}
                className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-rose-600 text-white transition hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rose-500/30 disabled:opacity-50"
              >
                <X className="size-4" aria-hidden />
              </button>
            </>
          )}
          {status === 'accepted' && (
            <>
              <Pill tone="green" icon={Check} className="h-10 rounded-[10px] px-3">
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
              <Pill tone="purple" className="h-10 rounded-[10px] px-3">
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
