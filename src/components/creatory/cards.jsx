// Shared cards used across marketplace, brand and creator screens.
import { Link } from '@tanstack/react-router'
import { MessageCircle, MoreHorizontal, Star, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import { bonusLabel, CONTENT_TYPE_LABELS, formatCompact, formatPercent, hashSeed, rateLabel, timeAgo } from '@/lib/creatory/format'
import { Avatar, BrandLogo, Button, CoverImage, PlatformIcon, Pill, VerifiedBadge, VideoThumb } from './ui'

// Marketplace listing card. Three looks from the reference dashboard, picked per campaign
// (stable, pseudo-random by id) so a grid reads like the reference bento:
//  - 'overlay': full-bleed product photo, big white headline, outline pill tags (basketball card)
//  - 'stacked': label + View pill, rate chip and title on top, rounded photo below (Moments card)
//  - 'classic': photo on top, details below
const CARD_LOOKS = ['overlay', 'stacked', 'classic']
const GLASS = 'rounded-[28px] border border-white/80 bg-white/70 shadow-[0_10px_30px_-12px_rgba(40,30,80,0.12)] backdrop-blur-xl'
const OUTLINE_PILL = 'rounded-full border border-white/60 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm'

function lookFor(campaign) {
  return CARD_LOOKS[hashSeed(campaign.id) % CARD_LOOKS.length]
}

function Platforms({ campaign, size = 28 }) {
  return (
    <span className="flex items-center -space-x-1.5">
      {campaign.platforms.map((p) => (
        <PlatformIcon key={p} platform={p} size={size} />
      ))}
    </span>
  )
}

function BrandLine({ campaign, light = false }) {
  const unverified = campaign.brand && !campaign.brand.is_verified
  return (
    <div className={cn('flex min-w-0 items-center gap-1.5 text-sm', light ? 'text-white/90' : 'text-neutral-500')}>
      <BrandLogo brand={campaign.brand} size={20} />
      <span className="truncate">{campaign.brand?.name}</span>
      {campaign.brand?.is_verified && <VerifiedBadge size={15} label="Verified brand" />}
      {unverified && <span className={cn('ml-1 shrink-0 text-[11px] font-medium', light ? 'text-amber-200' : 'text-amber-600')}>Unverified</span>}
    </div>
  )
}

function Applicants({ campaign, light = false }) {
  return (
    <span
      className={cn('inline-flex items-center gap-1.5 text-sm font-medium', light ? cn(OUTLINE_PILL, 'py-1.5 text-sm') : 'text-neutral-800')}
      title={`${campaign.applicants_count ?? 0} creators applied`}
    >
      {campaign.applicants_count ?? 0}
      <Users className={cn(light ? 'size-4' : 'size-5', 'shrink-0')} strokeWidth={1.8} aria-hidden />
    </span>
  )
}

export function CampaignCard({ campaign, to, params, className, look }) {
  const variant = look ?? lookFor(campaign)
  const type = CONTENT_TYPE_LABELS[campaign.content_type] ?? campaign.content_type
  const rate = (
    <>
      {rateLabel(campaign.rate)}
      {bonusLabel(campaign.rate) && <span className="ml-1.5 text-[11px] font-medium opacity-70">{bonusLabel(campaign.rate)}</span>}
    </>
  )

  if (variant === 'overlay') {
    return (
      <Link to={to} params={params} className={cn('group relative block overflow-hidden rounded-[28px] shadow-[0_14px_34px_-14px_rgba(40,30,80,0.35)] transition hover:-translate-y-0.5', className)}>
        <CoverImage seed={campaign.cover_seed} image={campaign.cover_url} className="aspect-[4/5]">
          <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/10 to-black/65" />
          <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-5">
            <span className="text-[15px] font-medium text-white/90">{type}</span>
            <span className="rounded-full bg-white/85 px-3 py-1.5 text-sm font-semibold text-neutral-950 backdrop-blur">{rate}</span>
          </div>
          <div className="absolute inset-x-0 top-14 px-5">
            <h2 className="line-clamp-3 text-[26px] font-medium leading-[1.1] tracking-tight text-white drop-shadow-sm">{campaign.title}</h2>
            <div className="mt-2.5">
              <BrandLine campaign={campaign} light />
            </div>
          </div>
          <div className="absolute inset-x-0 bottom-0 space-y-3 p-5">
            <Applicants campaign={campaign} light />
            <div className="flex items-end justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {campaign.categories.slice(0, 2).map((c) => (
                  <span key={c} className={OUTLINE_PILL}>
                    {c}
                  </span>
                ))}
              </div>
              <Platforms campaign={campaign} />
            </div>
          </div>
        </CoverImage>
      </Link>
    )
  }

  if (variant === 'stacked') {
    return (
      <Link to={to} params={params} className={cn('group block p-2.5 transition hover:-translate-y-0.5 hover:bg-white', GLASS, className)}>
        <div className="flex items-start justify-between gap-3 px-2.5 pt-2">
          <span className="text-[17px] font-medium tracking-tight text-neutral-950">{type}</span>
          <span className="rounded-full border border-neutral-200 bg-white/80 px-3 py-1 text-xs font-medium text-neutral-700 transition group-hover:border-neutral-300">View</span>
        </div>
        <div className="px-2.5 pt-3">
          <span className="inline-flex items-center rounded-xl border border-neutral-200/80 bg-white/70 px-2.5 py-1 text-xs font-medium text-neutral-700">{rate}</span>
          <h2 className="mt-2.5 line-clamp-2 text-[22px] font-medium leading-tight tracking-tight text-neutral-950">{campaign.title}</h2>
          <div className="mt-1.5">
            <BrandLine campaign={campaign} />
          </div>
        </div>
        <CoverImage seed={campaign.cover_seed} image={campaign.cover_url} className="mt-3.5 aspect-[5/4] rounded-[22px]">
          <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={OUTLINE_PILL}>{campaign.categories[0] ?? type}</span>
              <Applicants campaign={campaign} light />
            </div>
            <Platforms campaign={campaign} size={26} />
          </div>
        </CoverImage>
      </Link>
    )
  }

  return (
    <Link to={to} params={params} className={cn('group block overflow-hidden p-2 transition hover:-translate-y-0.5 hover:bg-white', GLASS, className)}>
      <CoverImage seed={campaign.cover_seed} image={campaign.cover_url} className="h-44 rounded-[22px]">
        <div className="absolute right-3 top-3 rounded-full bg-white/90 px-3 py-1.5 text-sm font-semibold text-neutral-950 shadow-sm backdrop-blur">{rate}</div>
        <span className={cn('absolute bottom-3 left-3 bg-black/25', OUTLINE_PILL)}>{type}</span>
      </CoverImage>
      <div className="px-3 pb-3 pt-3.5">
        <h2 className="line-clamp-2 text-lg font-medium leading-snug tracking-tight text-neutral-950">{campaign.title}</h2>
        <div className="mt-1.5">
          <BrandLine campaign={campaign} />
        </div>
        <div className="mt-3.5 flex items-center justify-between">
          <Applicants campaign={campaign} />
          <Platforms campaign={campaign} />
        </div>
      </div>
    </Link>
  )
}

const THUMB_VARIANTS = [undefined, 'zoom', 'mirror']

// Discover-style creator card: 3-up video strip, stats panel, name, location, activity, action.
export function CreatorCard({ creator, onInvite, invited, onMessage, to, params, selected, onSelect, className }) {
  const platforms = creator.platforms.map((p) => p.platform)
  const thumbs = creator.videos.length ? creator.videos : [{ id: `${creator.id}_x`, title: '' }]
  return (
    <div className={cn('group relative rounded-[28px] border border-white/80 bg-white/70 p-2 shadow-[0_10px_30px_-12px_rgba(40,30,80,0.12)] backdrop-blur-xl transition hover:bg-white', selected && 'ring-2 ring-neutral-950', className)}>
      <div className="grid grid-cols-3 gap-1 overflow-hidden rounded-[22px]">
        {thumbs.slice(0, 3).map((v, i) => (
          <VideoThumb key={v.id} seed={v.id} image={v.thumbnail_url ?? creator.cover_url} variant={THUMB_VARIANTS[i]} aspect="3/4" className="rounded-none" />
        ))}
      </div>
      {onSelect && (
        <input type="checkbox" checked={!!selected} onChange={() => onSelect(creator.id)} aria-label={`Select ${creator.name}`} className="absolute right-4 top-4 size-5 rounded-md border-white accent-neutral-950" />
      )}
      <div className="relative -mt-8 flex items-end gap-2 px-2">
        <Avatar name={creator.name} color={creator.avatar_color} src={creator.avatar_url} size={48} platforms={platforms} className="rounded-full ring-4 ring-white" />
        <dl className="mb-0.5 grid flex-1 grid-cols-3 rounded-2xl border border-white/80 bg-white/90 px-2 py-1.5 text-center shadow-sm backdrop-blur">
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
      </div>
      <div className="px-2 pb-1 pt-3">
        <div className="flex items-center gap-1.5">
          {to ? (
            <Link to={to} params={params} className="truncate text-base font-medium text-neutral-950 hover:underline">
              {creator.name}
            </Link>
          ) : (
            <span className="truncate text-base font-medium text-neutral-950">{creator.name}</span>
          )}
          {creator.is_verified && <VerifiedBadge size={15} />}
          {creator.rating?.count > 0 && (
            <span className="ml-auto flex shrink-0 items-center gap-1 text-sm font-medium">
              <Star className="size-4 fill-amber-400 text-amber-400" aria-hidden />
              {creator.rating.score.toFixed(1)} <span className="font-normal text-neutral-400">({creator.rating.count})</span>
            </span>
          )}
        </div>
        <p className="mt-0.5 text-sm text-neutral-500">
          {creator.location} · {creator.age}
        </p>
        <p className="mt-2 flex items-center gap-1.5 text-xs text-neutral-500">
          <span className="size-1.5 rounded-full bg-green-500" aria-hidden /> Active {timeAgo(creator.last_active_at)} · {creator.stats.approved} approved
        </p>
        {(onInvite || onMessage) && (
          <div className="mt-3 flex gap-2">
            {onInvite && (
              <Button className="flex-1" leftIcon={MessageCircle} variant={invited ? 'soft' : 'black'} disabled={invited} onClick={() => onInvite(creator)}>
                {invited ? 'Invited' : 'Invite'}
              </Button>
            )}
            {onMessage && <Button variant="outline" aria-label={`More actions for ${creator.name}`} leftIcon={MoreHorizontal} onClick={() => onMessage(creator)} className="px-3" />}
          </div>
        )}
      </div>
    </div>
  )
}
