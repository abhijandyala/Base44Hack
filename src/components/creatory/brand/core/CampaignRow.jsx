// Brand-side campaign card (Campaigns list): cover photo with rate + status, title + menu,
// flat stats, actions.
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { Archive, ArchiveRestore, CalendarDays, CheckCircle2, ExternalLink, EyeOff, Film, MoreVertical, Store, UserPlus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { bonusLabel, CONTENT_TYPE_LABELS, formatDate, formatMoney } from '@/lib/creatory/format'
import { CoverImage, PlatformIcon, Skeleton } from '@/components/creatory/ui'
import { campaignStatus } from './widgets'

export function useCampaignActions() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ campaign_id, patch }) => api.updateCampaign({ campaign_id, ...patch }),
    onSuccess: (_res, { message }) => {
      if (message) toast.success(message)
      qc.invalidateQueries()
    },
    onError: (err) => toast.error(err.message),
  })
}

function Menu({ campaign, onAction }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const close = (e) => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !ref.current?.contains(e.target)) setOpen(false)
    }
    window.addEventListener('mousedown', close)
    window.addEventListener('keydown', close)
    return () => {
      window.removeEventListener('mousedown', close)
      window.removeEventListener('keydown', close)
    }
  }, [open])
  const archived = campaign.status === 'archived'
  const items = [
    campaign.status === 'active' && {
      icon: campaign.is_on_marketplace ? EyeOff : Store,
      label: campaign.is_on_marketplace ? 'Hide from marketplace' : 'List on marketplace',
      run: () => onAction({ is_on_marketplace: !campaign.is_on_marketplace }, campaign.is_on_marketplace ? 'Hidden from the marketplace' : 'Listed on the marketplace'),
    },
    campaign.status !== 'draft' && {
      icon: archived ? ArchiveRestore : Archive,
      label: archived ? 'Unarchive' : 'Archive',
      run: () => onAction({ status: archived ? 'active' : 'archived' }, archived ? 'Campaign restored' : 'Campaign archived'),
    },
    campaign.status === 'draft' && {
      icon: Store,
      label: 'Publish to marketplace',
      run: () => onAction({ status: 'active', is_on_marketplace: true }, 'Campaign published'),
    },
  ].filter(Boolean)

  return (
    <div className="relative z-10" ref={ref}>
      <button type="button" aria-label={`More actions for ${campaign.title}`} aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen((o) => !o)} className="grid size-9 place-items-center rounded-full text-neutral-500 transition hover:bg-white hover:text-neutral-900">
        <MoreVertical className="size-5" strokeWidth={1.7} aria-hidden />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div role="menu" initial={{ opacity: 0, y: -4, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.12 }} className="absolute right-0 top-full z-20 mt-1 w-56 rounded-inner border border-white/80 bg-white/95 p-1.5 shadow-lg backdrop-blur-xl">
            {items.map((it) => (
              <button
                key={it.label}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  it.run()
                }}
                className="flex w-full items-center gap-2.5 rounded-thumb px-3 py-2 text-left text-sm text-neutral-800 hover:bg-neutral-900/5"
              >
                <it.icon className="size-4 text-neutral-500" aria-hidden />
                {it.label}
              </button>
            ))}
            <Link to="/campaigns/$campaignId" params={{ campaignId: campaign.id }} role="menuitem" className="flex w-full items-center gap-2.5 rounded-thumb px-3 py-2 text-sm text-neutral-800 hover:bg-neutral-900/5">
              <ExternalLink className="size-4 text-neutral-500" aria-hidden />
              View public listing
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function CampaignRow({ campaign, videos = 0, grid }) {
  const actions = useCampaignActions()
  const status = campaignStatus(campaign)
  const stats = [
    { label: 'Applicants', value: campaign.applicants_count ?? 0 },
    { label: 'Creators', value: campaign.creators_count ?? 0 },
    { label: 'Videos', value: videos },
  ]
  return (
    <motion.article
      layout
      whileHover={{ y: -2 }}
      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
      className={cn(
        'group relative flex gap-2 rounded-card border border-white/80 bg-white/70 p-2 shadow-[0_10px_30px_-12px_rgba(40,30,80,0.12)] backdrop-blur-xl transition-shadow hover:shadow-[0_18px_40px_-16px_rgba(40,30,80,0.22)]',
        grid ? 'flex-col' : 'flex-col sm:flex-row',
      )}
    >
      <CoverImage seed={campaign.cover_seed ?? campaign.id} image={campaign.cover_url} className={cn('shrink-0 overflow-hidden rounded-inner text-white', grid ? 'h-48' : 'h-44 sm:h-auto sm:min-h-[176px] sm:w-[240px]')}>
        <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-black/25" />
        <div className="relative flex h-full flex-col justify-between gap-3 p-4">
          <span className="inline-flex w-fit items-center gap-1 rounded-full border border-white/50 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
            {status.tone === 'outlineGreen' && <CheckCircle2 className="size-3.5" aria-hidden />}
            {status.label}
          </span>
          <div>
            <span className="text-[28px] font-medium leading-none tracking-tight">
              {formatMoney(campaign.rate?.amount)}
              <span className="text-sm text-white/75">/{campaign.rate?.unit === 'month' ? 'mo' : 'video'}</span>
            </span>
            {bonusLabel(campaign.rate) && <p className="mt-1 text-[11px] text-white/75">{bonusLabel(campaign.rate)}</p>}
          </div>
        </div>
      </CoverImage>

      <div className="flex min-w-0 flex-1 flex-col gap-4 px-3 pb-3 pt-3 sm:px-4">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-medium leading-snug tracking-tight text-neutral-950">
              <Link to="/brand/campaigns/$campaignId" params={{ campaignId: campaign.id }} className="outline-none after:absolute after:inset-0 after:rounded-card after:content-[''] hover:underline focus-visible:underline">
                {campaign.title}
              </Link>
            </h3>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-500">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="size-3.5" aria-hidden />
                {formatDate(campaign.starts_at)} → {campaign.ends_at ? formatDate(campaign.ends_at) : 'Ongoing'}
              </span>
              <span aria-hidden>·</span>
              <span>{CONTENT_TYPE_LABELS[campaign.content_type] ?? 'Campaign'}</span>
            </p>
          </div>
          <Menu campaign={campaign} onAction={(patch, message) => actions.mutate({ campaign_id: campaign.id, patch, message })} />
        </div>

        <dl className="flex flex-wrap gap-x-8 gap-y-2">
          {stats.map((s) => (
            <div key={s.label} className="flex flex-col-reverse">
              <dt className="text-xs text-neutral-500">{s.label}</dt>
              <dd className="text-2xl font-medium leading-tight tabular-nums text-neutral-950">{s.value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-auto flex flex-wrap items-center gap-2">
          <Link
            to="/brand/applicants"
            search={{ campaign: campaign.id }}
            className="relative z-10 inline-flex h-9 items-center gap-1.5 rounded-full bg-neutral-950 px-4 text-[13px] font-medium text-white transition hover:bg-neutral-800"
          >
            <UserPlus className="size-4" aria-hidden />
            Review applicants
          </Link>
          <Link
            to="/brand/submissions"
            search={{ campaign: campaign.id }}
            className="relative z-10 inline-flex h-9 items-center gap-1.5 rounded-full border border-neutral-300/70 bg-white/70 px-4 text-[13px] font-medium text-neutral-900 transition hover:bg-white"
          >
            <Film className="size-4" aria-hidden />
            Videos
          </Link>
          <span className="relative z-10 ml-auto flex items-center -space-x-1" aria-label={`Platforms: ${campaign.platforms.join(', ')}`}>
            {campaign.platforms.map((p) => (
              <PlatformIcon key={p} platform={p} size={28} />
            ))}
          </span>
        </div>
      </div>
    </motion.article>
  )
}

export function CampaignRowSkeleton({ grid }) {
  return (
    <div className={cn('flex gap-2 rounded-card border border-white/80 bg-white/60 p-2', grid ? 'flex-col' : 'flex-col sm:flex-row')} aria-hidden>
      <div className={cn('shrink-0 animate-pulse rounded-inner bg-white/80', grid ? 'h-48' : 'h-44 sm:h-auto sm:min-h-[176px] sm:w-[240px]')} />
      <div className="flex-1 space-y-4 p-3 sm:px-4">
        <Skeleton className="h-5 w-1/2 rounded-md bg-white/80" />
        <Skeleton className="h-3 w-32 rounded-md bg-white/80" />
        <div className="flex gap-8">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-10 w-16 rounded-md bg-white/80" />
          ))}
        </div>
        <Skeleton className="h-9 w-40 rounded-full bg-white/80" />
      </div>
    </div>
  )
}
