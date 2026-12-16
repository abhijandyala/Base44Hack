// /admin/proofs (Phase 4 card 3): founders check ownership photos by hand when the
// automatic check is off (no GEMINI_API_KEY) or unsure. The full admin page is Phase 10.
// The backend enforces founders-only; this page only hides itself from others.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BadgeCheck, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/creatory/api'
import { timeAgo } from '@/lib/creatory/format'
import { useSession } from '@/lib/creatory/session'
import { Logo } from '../shell'
import { Avatar, Button, EmptyState, ErrorState, inputClass, Skeleton } from '../ui'

const REASONS = [
  ['no_code', 'No code on paper'],
  ['wrong_code', 'Wrong code'],
  ['wrong_item', 'Not this item'],
  ['not_real', 'A screen or printout'],
  ['unclear', 'Too dark or blurry'],
]

export default function AdminProofs() {
  const { user, ready } = useSession()
  const isAdmin = ready && user?.is_admin
  const list = useQuery({ queryKey: ['admin-proofs'], queryFn: () => api.listPendingProofs(), enabled: !!isAdmin, refetchInterval: 30_000 })
  const items = list.data?.items ?? []
  return (
    <div className="creatory-bg flex min-h-screen flex-col">
      <header className="flex h-[72px] items-center px-5 sm:px-8 lg:px-12">
        <Logo />
      </header>
      <main className="flex-1 space-y-6 px-5 pb-16 sm:px-8 lg:px-12">
        <h1 className="text-[32px] font-medium tracking-tight text-neutral-950">Ownership photos to check</h1>
        {!ready ? null : !isAdmin ? (
          <EmptyState icon={ShieldCheck} title="Founders only" />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => list.refetch()} />
        ) : list.isLoading ? (
          <Skeleton className="h-64 rounded-card" />
        ) : items.length === 0 ? (
          <EmptyState icon={BadgeCheck} title="Nothing to check" />
        ) : (
          <ul className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
            {items.map((p) => (
              <ProofCard key={p.ownership_id} p={p} />
            ))}
          </ul>
        )}
      </main>
    </div>
  )
}

function ProofCard({ p }) {
  const qc = useQueryClient()
  const [reason, setReason] = useState('')
  const review = useMutation({
    mutationFn: (decision) => api.reviewOwnershipProof({ ownership_id: p.ownership_id, decision, ...(decision === 'reject' ? { reason } : {}) }),
    onSuccess: (r) => {
      toast.success(r.status === 'verified' ? `Verified ${p.item_label}` : `Rejected ${p.item_label}`)
      qc.invalidateQueries({ queryKey: ['admin-proofs'] })
    },
    onError: (err) => toast.error(err.message),
  })
  return (
    <li className="space-y-4 rounded-card border border-white/80 bg-white/90 p-6 shadow-sm">
      <div className="flex items-center gap-3">
        <Avatar name={p.creator.first_name ?? '?'} src={p.creator.photo_url} size={40} />
        <div className="min-w-0">
          <p className="truncate text-[18px] font-medium text-neutral-950">{p.item_label}{p.variant_label ? ` · ${p.variant_label}` : ''}</p>
          <p className="text-[16px] text-neutral-700">{p.creator.first_name ?? 'Creator'} · {p.submitted_at ? timeAgo(p.submitted_at) : ''}</p>
        </div>
      </div>
      {p.photo_url ? (
        <a href={p.photo_url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-inner bg-neutral-100">
          <img src={p.photo_url} alt={`Proof photo for ${p.item_label}`} className="aspect-[4/3] w-full object-contain" />
        </a>
      ) : (
        <div className="grid aspect-[4/3] place-items-center rounded-inner bg-neutral-100 text-[16px] text-neutral-700">No photo</div>
      )}
      <div className="flex flex-wrap items-center gap-3 text-[16px] text-neutral-900">
        <span className="rounded-full bg-neutral-100 px-3 py-1 font-mono font-semibold tracking-widest">{p.code ?? '—'}</span>
        <span>{p.ai ? `AI: code ${p.ai.reads_code ? 'read' : 'not read'}, item ${p.ai.shows_item ? 'seen' : 'not seen'}, ${Math.round(p.ai.confidence * 100)}%` : p.note ?? 'No automatic check'}</span>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => review.mutate('verify')} loading={review.isPending && review.variables === 'verify'} leftIcon={BadgeCheck}>
          Verify
        </Button>
        <select value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reason to reject" className={`${inputClass} w-auto flex-1`}>
          <option value="">Reject because…</option>
          {REASONS.map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
        <Button variant="outline" onClick={() => review.mutate('reject')} disabled={!reason} loading={review.isPending && review.variables === 'reject'}>
          Reject
        </Button>
      </div>
    </li>
  )
}
