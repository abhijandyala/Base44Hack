// "Invite to a campaign" modal: pick one of the brand's active campaigns, invite one or many creators.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Check, Megaphone, Send } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { CONTENT_TYPE_LABELS, rateLabel } from '@/lib/creatory/format'
import { Avatar, Button, CoverImage, EmptyState, ErrorState, Modal, PlatformIcon, Skeleton } from '@/components/creatory/ui'

export function InviteModal({ open, onClose, creators = [], brandId, onInvited }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={creators.length > 1 ? `Invite ${creators.length} creators` : 'Invite to a campaign'}
      description={creators.length === 1 ? `Pick the campaign you want ${creators[0].name.split(' ')[0]} to join.` : 'Pick the campaign you want them to join.'}
    >
      {open && <InviteBody creators={creators} brandId={brandId} onClose={onClose} onInvited={onInvited} />}
    </Modal>
  )
}

function InviteBody({ creators, brandId, onClose, onInvited }) {
  const qc = useQueryClient()
  const filters = { brand_id: brandId, only_marketplace: false, status: 'active' }
  const q = useQuery({ queryKey: ['campaigns', filters], queryFn: () => api.listCampaigns(filters) })
  const campaigns = q.data?.campaigns ?? []
  const [picked, setPicked] = useState(null)
  const chosen = campaigns.find((c) => c.id === picked) ?? campaigns[0]

  const invite = useMutation({
    mutationFn: async (campaign) => {
      const results = []
      for (const c of creators) {
        const { application } = await api.inviteCreator({ campaign_id: campaign.id, creator_id: c.id })
        results.push(application)
      }
      return results
    },
    onSuccess: (apps, campaign) => {
      qc.invalidateQueries()
      const fresh = apps.filter((a) => a.status === 'invited')
      const already = apps.length - fresh.length
      const who = creators.length === 1 ? creators[0].name : `${creators.length} creators`
      toast.success(`Invited ${who}`, {
        description: already ? `${already} already applied or joined “${campaign.title}”.` : `They'll see the invite for “${campaign.title}”.`,
      })
      onInvited?.(
        creators.map((c) => c.id),
        campaign,
        fresh.map((a) => a.creator_id),
      )
      onClose()
    },
    onError: (err) => toast.error(err.message),
  })

  if (q.isPending) {
    return (
      <div className="space-y-2">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-[68px] rounded-inner" />
        ))}
      </div>
    )
  }
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />
  if (!campaigns.length) {
    return (
      <EmptyState
        className="py-8"
        icon={Megaphone}
        title="No active campaigns yet"
        description="Create a campaign first, then invite creators to it."
        action={
          <Link to="/brand/campaigns/new">
            <Button variant="black">Create a campaign</Button>
          </Link>
        }
      />
    )
  }

  return (
    <div className="space-y-4">
      {creators.length > 1 && (
        <div className="flex items-center gap-3 border-b border-neutral-900/5 pb-4">
          <span className="flex -space-x-2">
            {creators.slice(0, 6).map((c) => (
              <Avatar key={c.id} name={c.name} color={c.avatar_color} src={c.avatar_url} size={30} className="rounded-full ring-2 ring-white" />
            ))}
          </span>
          <span className="truncate text-sm text-neutral-600">{creators.map((c) => c.name.split(' ')[0]).join(', ')}</span>
        </div>
      )}
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-neutral-900">Active campaigns</legend>
        <div className="-mx-2 space-y-1" role="radiogroup">
          {campaigns.map((c) => {
            const selected = chosen?.id === c.id
            return (
              <label
                key={c.id}
                className={cn(
                  'flex cursor-pointer items-center gap-3 rounded-inner p-2 transition has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-neutral-950/10',
                  selected ? 'bg-neutral-950/[0.06]' : 'hover:bg-neutral-950/[0.03]',
                )}
              >
                <input type="radio" name="invite-campaign" className="sr-only" checked={selected} onChange={() => setPicked(c.id)} />
                <CoverImage seed={c.cover_seed} image={c.cover_url} className="size-12 shrink-0 rounded-thumb" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-neutral-950">{c.title}</span>
                  <span className="mt-0.5 flex items-center gap-2 text-xs text-neutral-500">
                    {CONTENT_TYPE_LABELS[c.content_type]} · {rateLabel(c.rate)}
                    <span className="flex -space-x-1">
                      {c.platforms.map((p) => (
                        <PlatformIcon key={p} platform={p} size={20} />
                      ))}
                    </span>
                  </span>
                </span>
                <span className={cn('grid size-5 shrink-0 place-items-center rounded-md border', selected ? 'border-neutral-950 bg-neutral-950 text-white' : 'border-neutral-300')}>
                  {selected && <Check className="size-3" aria-hidden />}
                </span>
              </label>
            )
          })}
        </div>
      </fieldset>
      <div className="flex justify-end gap-2 border-t border-neutral-900/5 pt-4">
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="black" leftIcon={Send} loading={invite.isPending} disabled={!chosen} onClick={() => invite.mutate(chosen)}>
          {creators.length > 1 ? `Send ${creators.length} invites` : 'Send invite'}
        </Button>
      </div>
    </div>
  )
}
