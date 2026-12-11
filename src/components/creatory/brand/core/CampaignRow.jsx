// Brand-side campaign card (Campaigns list): title + type tag + menu, stats strip, actions,
// and a dark rate tile with the marketplace status on the right.
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { Archive, ArchiveRestore, CalendarDays, CheckCircle2, ExternalLink, EyeOff, Film, MoreVertical, Store, UserPlus, Users } from 'lucide-react'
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
      <button type="button" aria-label={`More actions for ${campaign.title}`} aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen((o) => !o)} className="grid size-8 place-items-center rounded-lg text-neutral-500 transition hover:bg-zinc-100 hover:text-neutral-900">
        <MoreVertical className="size-4" aria-hidden />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div role="menu" initial={{ opacity: 0, y: -4, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.12 }} className="absolute right-0 top-full z-20 mt-1 w-56 rounded-xl border border-zinc-200 bg-white p-1 shadow-lg">
            {items.map((it) => (
              <button
                key={it.label}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  it.run()
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-neutral-800 hover:bg-zinc-100"
              >
                <it.icon className="size-4 text-neutral-500" aria-hidden />
                {it.label}
              </button>
            ))}
            <Link to="/campaigns/$campaignId" params={{ campaignId: campaign.id }} role="menuitem" className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-neutral-800 hover:bg-zinc-100">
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
    { icon: UserPlus, label: 'Applicants', value: campaign.applicants_count ?? 0 },
    { icon: Users, label: 'Creators', value: campaign.creators_count ?? 0 },
    { icon: Film, label: 'Videos', value: videos },
  ]
  return (
    <motion.article
      layout
      whileHover={{ scale: 1.005 }}
      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
      className={cn('group relative flex overflow-hidden rounded-[20px] border border-zinc-200 bg-white transition-shadow hover:shadow-lg hover:shadow-black/5', grid ? 'flex-col-reverse' : 'flex-col-reverse sm:flex-row')}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-3 p-4">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="text-[17px] font-semibold leading-snug text-neutral-950">
              <Link to="/brand/campaigns/$campaignId" params={{ campaignId: campaign.id }} className="outline-none after:absolute after:inset-0 after:content-[''] hover:text-blue-600 focus-visible:underline">
                {campaign.title}
              </Link>
            </h3>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-neutral-500">
              <CalendarDays className="size-3.5" aria-hidden />
              {formatDate(campaign.starts_at)} → {campaign.ends_at ? formatDate(campaign.ends_at) : 'Ongoing'}
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-violet-600 px-2.5 py-0.5 text-xs font-semibold text-white">{CONTENT_TYPE_LABELS[campaign.content_type] ?? 'Campaign'}</span>
          <Menu campaign={campaign} onAction={(patch, message) => actions.mutate({ campaign_id: campaign.id, patch, message })} />
        </div>

        <dl className="grid grid-cols-3 divide-x divide-zinc-200 rounded-xl border border-zinc-200">
          {stats.map((s) => (
            <div key={s.label} className="flex items-center gap-2.5 px-3 py-2.5">
              <span className="hidden size-9 shrink-0 place-items-center rounded-full border border-zinc-200 text-neutral-700 sm:grid">
                <s.icon className="size-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <dt className="truncate text-xs text-neutral-500">{s.label}</dt>
                <dd className="text-lg font-bold leading-tight tabular-nums text-neutral-950">{s.value}</dd>
              </div>
            </div>
          ))}
        </dl>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/brand/applicants"
            search={{ campaign: campaign.id }}
            className="relative z-10 inline-flex h-8 items-center gap-1.5 rounded-lg bg-neutral-950 px-3 text-[13px] font-semibold text-white transition hover:bg-neutral-800"
          >
            <UserPlus className="size-4" aria-hidden />
            Review applicants
          </Link>
          <Link
            to="/brand/submissions"
            search={{ campaign: campaign.id }}
            className="relative z-10 inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-[13px] font-semibold text-neutral-900 transition hover:bg-zinc-50"
          >
            <Film className="size-4" aria-hidden />
            Videos
          </Link>
          <span className="ml-auto flex items-center -space-x-1" aria-label={`Platforms: ${campaign.platforms.join(', ')}`}>
            {campaign.platforms.map((p) => (
              <PlatformIcon key={p} platform={p} size={22} />
            ))}
          </span>
        </div>
      </div>

      <CoverImage seed={campaign.cover_seed} className={cn('shrink-0 text-white', grid ? 'h-32' : 'h-32 sm:h-auto sm:w-[200px]')}>
        <div className="absolute inset-0 bg-neutral-950/70 backdrop-blur-[2px]" />
        <div className="relative flex h-full flex-col items-center justify-center gap-1 p-4 text-center">
          <span className="text-xs text-white/70">Rate</span>
          <span className="text-2xl font-bold leading-none">
            {formatMoney(campaign.rate?.amount)}
            <span className="text-sm font-semibold text-white/70">/{campaign.rate?.unit === 'month' ? 'mo' : 'video'}</span>
          </span>
          {bonusLabel(campaign.rate) && <span className="text-[11px] text-white/70">{bonusLabel(campaign.rate)}</span>}
          <span
            className={cn(
              'mt-2 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
              status.tone === 'outlineGreen' ? 'border-green-400/50 bg-green-500/10 text-green-300' : status.tone === 'orange' ? 'border-orange-300/50 bg-orange-500/10 text-orange-200' : 'border-white/30 bg-white/10 text-white/80',
            )}
          >
            {status.tone === 'outlineGreen' && <CheckCircle2 className="size-3.5" aria-hidden />}
            {status.label}
          </span>
        </div>
      </CoverImage>
    </motion.article>
  )
}

export function CampaignRowSkeleton({ grid }) {
  return (
    <div className={cn('flex overflow-hidden rounded-[20px] border border-zinc-200 bg-white', grid ? 'flex-col-reverse' : 'flex-col-reverse sm:flex-row')} aria-hidden>
      <div className="flex-1 space-y-3 p-4">
        <div className="flex justify-between">
          <Skeleton className="h-5 w-1/2 rounded-md" />
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
        <Skeleton className="h-3 w-32 rounded-md" />
        <div className="grid grid-cols-3 gap-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-14 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-8 w-36 rounded-lg" />
      </div>
      <div className={cn('shrink-0 animate-pulse bg-neutral-300', grid ? 'h-32' : 'h-32 sm:h-auto sm:w-[200px]')} />
    </div>
  )
}
