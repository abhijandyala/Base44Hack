// Checks tab: videos the automatic check flagged as maybe unsafe or AI-made
// (admin_list_queue queue checks_needing_review). A founder watches and passes or fails
// each one (admin_review_check). Approved videos go through Disputes → Refund instead.
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, ShieldAlert, ShieldCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { VideoPreview } from '@/components/creatory/VideoPreview'
import { api } from '@/lib/creatory/api'
import { CHECK_FAIL_REASONS, checkFailConfirm, checkReviewPayload, flaggedItemText, noteOk, playbackFor } from '@/lib/creatory/admin'
import { Button, inputClass } from '../ui'
import { CARD, ConfirmModal, NoteInput, QueueList, useAdminQueue, useConfirm } from './shared'

const STATUS = { ready: 'Ready', changes_requested: 'Changes asked' }

export default function ChecksTab() {
  const query = useAdminQueue('checks_needing_review')
  return (
    <QueueList query={query} emptyIcon={ShieldCheck} emptyTitle="No videos to check" className="lg:grid-cols-2 2xl:grid-cols-3">
      {(item) => <CheckCard key={item.submission_id} item={item} />}
    </QueueList>
  )
}

function CheckCard({ item }) {
  const qc = useQueryClient()
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const { confirm, ask, close } = useConfirm()
  const playback = useMemo(() => playbackFor(item), [item])
  const flagged = item.flagged ?? []
  const review = useMutation({
    mutationFn: (decision) => api.adminReviewCheck(checkReviewPayload(item, decision, { reason_code: reason, note })),
    onSuccess: (_r, decision) => {
      toast.success(decision === 'pass' ? 'Video passed' : 'Video failed')
      close()
      qc.invalidateQueries({ queryKey: ['admin-queue'] })
    },
    onError: (err) => toast.error(err.message),
  })
  return (
    <li className={`${CARD} space-y-4`}>
      <div className="min-w-0 space-y-1">
        <p className="truncate text-[18px] font-medium text-neutral-950">{item.posting?.title ?? 'Video'}</p>
        <p className="text-[16px] text-neutral-700">
          {[item.creator?.name, item.brand?.name, STATUS[item.status] ?? item.status].filter(Boolean).join(' · ')}
        </p>
      </div>
      {playback ? (
        <VideoPreview playback={playback} className="mx-auto max-w-[360px]" />
      ) : (
        <div className="grid aspect-[9/16] max-h-[420px] w-full place-items-center rounded-inner bg-neutral-100 text-[16px] text-neutral-700">No preview</div>
      )}
      <ul className="space-y-2">
        {flagged.map((f, i) => (
          <li key={`${f.criterion}-${i}`} className="flex items-start gap-2 rounded-inner bg-amber-50 px-4 py-3 text-[16px] text-amber-900">
            <ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
            <span>{flaggedItemText(f)}</span>
          </li>
        ))}
      </ul>
      <NoteInput value={note} onChange={setNote} placeholder="Note (needed to fail)" />
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => review.mutate('pass')} loading={review.isPending && review.variables === 'pass'} leftIcon={Check}>
          Pass
        </Button>
        <select value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reason to fail" className={`${inputClass} w-auto flex-1 text-[16px]`}>
          <option value="">Fail because…</option>
          {CHECK_FAIL_REASONS.map((r) => (
            <option key={r.value} value={r.value}>{r.label}</option>
          ))}
        </select>
        <Button
          variant="danger"
          disabled={!reason || !noteOk(note)}
          onClick={() => ask({ title: 'Fail this video?', what: checkFailConfirm(item, reason), label: 'Fail video', run: () => review.mutate('fail') })}
        >
          Fail
        </Button>
      </div>
      <ConfirmModal confirm={confirm} onClose={close} loading={review.isPending && review.variables === 'fail'} />
    </li>
  )
}
