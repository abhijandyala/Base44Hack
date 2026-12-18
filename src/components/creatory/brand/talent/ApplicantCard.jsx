// Applicant card (brand › Applicants): creator media strip + stats, pitch, Accept / ✕ / ⋯.
import { Link } from '@tanstack/react-router'
import { Check, MessageSquare, RotateCcw, UserRound, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatDate, timeAgo } from '@/lib/creatory/format'
import { Avatar, Button, Pill, VideoThumb } from '@/components/creatory/ui'
import { CreatorStats, MoreMenu } from './parts'

const THUMB_VARIANTS = [undefined, 'zoom', 'mirror']

export function ApplicantCard({ application, onAccept, onReject, busy, menuOpen, onMenuOpenChange, onViewProfile, onMessage, className }) {
  const creator = application.creator
  if (!creator) return null
  const platforms = creator.platforms.map((p) => p.platform)
  const thumbs = [0, 1, 2].map((i) => creator.videos?.[i] ?? { id: `${creator.id}_x${i}` })
  const approvedCount = creator.stats?.approved ?? 0
  const rejectedCount = creator.stats?.rejected ?? 0
  const status = application.status
  const first = creator.name.split(' ')[0]

  return (
    <article
      aria-label={creator.name}
      className={cn(
        'group relative flex h-full flex-col rounded-card border border-white/80 bg-white/70 p-2 shadow-[0_10px_30px_-12px_rgba(40,30,80,0.12)] backdrop-blur-xl transition hover:bg-white hover:shadow-[0_18px_40px_-16px_rgba(40,30,80,0.22)]',
        className,
      )}
    >
      <div className="relative grid grid-cols-3 gap-1 overflow-hidden rounded-inner">
        {thumbs.map((v, i) => (
          <VideoThumb key={v.id} seed={v.id} image={v.thumbnail_url ?? creator.cover_url} variant={THUMB_VARIANTS[i]} views={v.views > 0 ? v.views : undefined} aspect="3/4" className="rounded-none" />
        ))}
      </div>

      <div className="relative -mt-8 flex items-end gap-2 px-2">
        <Avatar name={creator.name} color={creator.avatar_color} src={creator.avatar_url} size={52} platforms={platforms} className="rounded-full ring-4 ring-white" />
        <CreatorStats creator={creator} />
      </div>

      <div className="flex flex-1 flex-col px-2 pb-1 pt-3">
        <div className="flex items-center gap-1.5">
          <Link to="/creators/$creatorId" params={{ creatorId: creator.id }} className="truncate text-base font-medium text-neutral-950 hover:underline">
            {creator.name}
          </Link>
          <span className="ml-auto shrink-0 text-xs text-neutral-400" title={`Applied ${formatDate(application.created_at)}`}>
            {formatDate(application.created_at)}
          </span>
        </div>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] text-neutral-500">
          <span>
            {creator.location} · {creator.age}
          </span>
          {approvedCount > 0 && (
            <span className="ml-auto text-xs text-neutral-400">
              {approvedCount} approved{rejectedCount > 0 ? ` · ${rejectedCount} rejected` : ''}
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
