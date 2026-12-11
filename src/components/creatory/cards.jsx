// Shared cards used across marketplace, brand and creator screens.
import { Link } from '@tanstack/react-router'
import { BadgeCheck, MessageCircle, MoreHorizontal, Star, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import { bonusLabel, CONTENT_TYPE_LABELS, formatCompact, formatPercent, rateLabel, timeAgo } from '@/lib/creatory/format'
import { Avatar, BrandLogo, Button, CoverImage, PlatformIcon, Pill, VideoThumb } from './ui'

// Marketplace listing card (modelled on the public listing preview in the reference app).
export function CampaignCard({ campaign, to, params, className }) {
  const unverified = campaign.brand && !campaign.brand.is_verified
  return (
    <Link to={to} params={params} className={cn('group block overflow-hidden rounded-2xl border border-zinc-200 bg-white transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-black/5', className)}>
      <CoverImage seed={campaign.cover_seed} className="h-36">
        <div className="absolute right-3 top-3 rounded-xl bg-white px-3 py-1.5 text-right shadow-sm">
          <div className="text-sm font-bold leading-tight text-neutral-950">{rateLabel(campaign.rate)}</div>
          {bonusLabel(campaign.rate) && <div className="text-[11px] font-semibold text-neutral-500">{bonusLabel(campaign.rate)}</div>}
        </div>
        <div className="absolute bottom-3 left-3 flex gap-1">
          {campaign.platforms.map((p) => (
            <PlatformIcon key={p} platform={p} size={22} />
          ))}
        </div>
      </CoverImage>
      <div className="space-y-2 p-4">
        <h3 className="line-clamp-2 text-[17px] font-semibold leading-snug text-neutral-950 group-hover:text-blue-600">{campaign.title}</h3>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-neutral-500">
          <span className="flex items-center gap-1.5">
            <BrandLogo brand={campaign.brand} size={18} className="rounded-[5px]" />
            {campaign.brand?.name}
            {campaign.brand?.is_verified && <BadgeCheck className="size-4 text-blue-500" aria-label="Verified brand" />}
          </span>
          <span>{CONTENT_TYPE_LABELS[campaign.content_type] ?? campaign.content_type}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {campaign.categories.slice(0, 2).map((c) => (
            <Pill key={c}>{c}</Pill>
          ))}
          {unverified && <Pill tone="orange">Unverified brand</Pill>}
          <span className="ml-auto flex items-center gap-1 text-xs text-neutral-500">
            <Users className="size-3.5" aria-hidden /> {campaign.applicants_count ?? 0} applied
          </span>
        </div>
      </div>
    </Link>
  )
}

// Discover-style creator card: 3-up video strip, stats panel, name, location, activity, action.
export function CreatorCard({ creator, onInvite, invited, onMessage, to, params, selected, onSelect, className }) {
  const platforms = creator.platforms.map((p) => p.platform)
  const thumbs = creator.videos.length ? creator.videos : [{ id: `${creator.id}_x`, title: '' }]
  return (
    <div className={cn('group relative rounded-[20px] border border-zinc-200 bg-white p-2 transition hover:shadow-lg hover:shadow-black/5', selected && 'ring-2 ring-blue-500', className)}>
      <div className="grid grid-cols-3 gap-1 overflow-hidden rounded-2xl">
        {thumbs.slice(0, 3).map((v) => (
          <VideoThumb key={v.id} seed={v.id} aspect="3/4" className="rounded-none" />
        ))}
      </div>
      {onSelect && (
        <input type="checkbox" checked={!!selected} onChange={() => onSelect(creator.id)} aria-label={`Select ${creator.name}`} className="absolute right-4 top-4 size-5 rounded-md border-white accent-blue-500" />
      )}
      <div className="relative -mt-8 flex items-end gap-2 px-2">
        <Avatar name={creator.name} color={creator.avatar_color} size={48} platforms={platforms} className="rounded-full ring-4 ring-white" />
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
      </div>
      <div className="px-2 pb-1 pt-3">
        <div className="flex items-center gap-1.5">
          {to ? (
            <Link to={to} params={params} className="truncate text-[16px] font-semibold text-neutral-950 hover:underline">
              {creator.name}
            </Link>
          ) : (
            <span className="truncate text-[16px] font-semibold text-neutral-950">{creator.name}</span>
          )}
          {creator.is_verified && <BadgeCheck className="size-4 shrink-0 text-green-500" aria-label="Verified" />}
          {creator.rating?.count > 0 && (
            <span className="ml-auto flex shrink-0 items-center gap-1 text-sm font-semibold">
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
              <Button className="flex-1" leftIcon={MessageCircle} variant={invited ? 'soft' : 'primary'} disabled={invited} onClick={() => onInvite(creator)}>
                {invited ? 'Invited' : 'Invite'}
              </Button>
            )}
            {onMessage && <Button variant="outline" aria-label={`More actions for ${creator.name}`} leftIcon={MoreHorizontal} onClick={() => onMessage(creator)} />}
          </div>
        )}
      </div>
    </div>
  )
}
