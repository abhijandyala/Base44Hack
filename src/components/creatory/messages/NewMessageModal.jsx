// "New message" picker: brands pick a creator, creators pick a brand they've worked with or applied to.
import { useQuery } from '@tanstack/react-query'
import { Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { api } from '@/lib/creatory/api'
import { EmptyState, ErrorState, Modal, Skeleton } from '@/components/creatory/ui'
import { SearchField } from '@/components/creatory/brand/talent/parts'
import { PartyAvatar, fromBrand, fromCreator } from './parts'

export function NewMessageModal({ open, onClose, role, selfId, conversations = [], onPick }) {
  return (
    <Modal open={open} onClose={onClose} title="New message" description={role === 'brand' ? 'Pick a creator to message.' : 'Pick a brand you’ve applied to or worked with.'}>
      {open && <PickerBody role={role} selfId={selfId} conversations={conversations} onPick={onPick} />}
    </Modal>
  )
}

function PickerBody({ role, selfId, conversations, onPick }) {
  const [text, setText] = useState('')
  const creatorsQ = useQuery({ queryKey: ['creators', {}], queryFn: () => api.listCreators({}), enabled: role === 'brand' })
  const appsQ = useQuery({
    queryKey: ['applications', { creator_id: selfId }],
    queryFn: () => api.listApplications({ creator_id: selfId }),
    enabled: role === 'creator' && !!selfId,
  })
  const q = role === 'brand' ? creatorsQ : appsQ

  const parties = useMemo(() => {
    if (role === 'brand') return (creatorsQ.data?.creators ?? []).map((c) => fromCreator(c))
    const brands = new Map()
    for (const conv of conversations) if (conv.brand) brands.set(conv.brand.id, conv.brand)
    for (const a of appsQ.data?.applications ?? []) if (a.campaign?.brand) brands.set(a.campaign.brand.id, a.campaign.brand)
    return [...brands.values()].map((b) => fromBrand(b))
  }, [role, creatorsQ.data, appsQ.data, conversations])

  const t = text.trim().toLowerCase()
  const shown = t ? parties.filter((p) => `${p.name} ${p.sub}`.toLowerCase().includes(t.replace(/^@/, ''))) : parties

  return (
    <div className="space-y-3">
      <SearchField value={text} onChange={setText} placeholder={role === 'brand' ? 'Search creators by name or @handle' : 'Search brands'} />
      {q.isPending ? (
        <div className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-14 rounded-inner" />
          ))}
        </div>
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={q.refetch} />
      ) : shown.length === 0 ? (
        <EmptyState
          className="py-8"
          icon={Users}
          title={t ? 'No matches' : role === 'brand' ? 'No creators yet' : 'No brands yet'}
          description={role === 'creator' && !t ? 'Apply to a campaign first, then you can message the brand.' : 'Try a different name.'}
        />
      ) : (
        <ul className="-mx-2 max-h-[50vh] space-y-0.5 overflow-y-auto">
          {shown.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onPick(p)}
                className="flex w-full items-center gap-3 rounded-inner px-2 py-2 text-left hover:bg-neutral-950/[0.04] focus-visible:bg-neutral-950/[0.06] focus-visible:outline-none"
              >
                <PartyAvatar party={p} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-neutral-950">{p.name}</span>
                  <span className="block truncate text-xs text-neutral-500">{p.sub}</span>
                </span>
                {conversations.some((c) => (role === 'brand' ? c.creator_id : c.brand_id) === p.id) && <span className="rounded-full border border-neutral-300/70 px-2 py-0.5 text-[11px] font-medium text-neutral-500">Open chat</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
