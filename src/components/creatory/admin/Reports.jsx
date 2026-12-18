// Reports and Disputes tabs: open Reports (admin_list_queue queues reports / disputes),
// each with what it's about and the three resolutions (admin_resolve_report, note
// required). A dispute about a video the brand paid for can also go back to the brand's
// wallet (admin_refund_to_wallet).
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, Flag, Scale, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/creatory/api'
import { timeAgo } from '@/lib/creatory/format'
import {
  canRefundToWallet,
  noteOk,
  refundToWalletConfirm,
  refundToWalletDone,
  refundToWalletPayload,
  resolveDone,
  resolvePayload,
  reportReasonLabel,
  resolutionConfirm,
  RESOLUTIONS,
  reportedBy,
  targetLabel,
} from '@/lib/creatory/admin'
import { Button, Pill } from '../ui'
import { CARD, ConfirmModal, INNER, NoteInput, QueueList, useAdminQueue, useConfirm } from './shared'

export default function ReportsTab({ disputes = false }) {
  const query = useAdminQueue(disputes ? 'disputes' : 'reports')
  return (
    <QueueList query={query} emptyIcon={disputes ? Scale : Flag} emptyTitle={disputes ? 'No open disputes' : 'No open reports'} className="lg:grid-cols-2 2xl:grid-cols-3">
      {(item) => <ReportCard key={item.report_id} item={item} dispute={disputes} />}
    </QueueList>
  )
}

function ReportCard({ item, dispute }) {
  const qc = useQueryClient()
  const [note, setNote] = useState('')
  const { confirm, ask, close } = useConfirm()
  const done = (message, tone = 'success') => {
    if (tone === 'warning') toast.warning(message)
    else toast.success(message)
    close()
    qc.invalidateQueries({ queryKey: ['admin-queue'] })
  }
  const resolve = useMutation({
    mutationFn: (resolution) => api.adminResolveReport(resolvePayload(item, resolution, note)),
    onSuccess: (out, resolution) => {
      const d = resolveDone(resolution, out)
      done(d.message, d.tone)
    },
    onError: (err) => toast.error(err.message),
  })
  const refund = useMutation({
    mutationFn: () => api.adminRefundToWallet(refundToWalletPayload(item, note)),
    onSuccess: (out) => done(refundToWalletDone(out)),
    onError: (err) => toast.error(err.message),
  })
  const t = item.target ?? {}
  const summary = [t.who?.name, t.what].filter(Boolean).join(' · ')
  const canNote = noteOk(note)
  const busy = resolve.isPending || refund.isPending
  const act = (r) => {
    if (!r.destructive) return resolve.mutate(r.value)
    ask({ title: `${r.label}?`, what: resolutionConfirm(item, r.value), label: r.label, run: () => resolve.mutate(r.value) })
  }
  return (
    <li className={`${CARD} space-y-4`}>
      <div className="flex flex-wrap items-center gap-3">
        <Pill tone="red" className="px-3 py-1 text-[15px]">{reportReasonLabel(item.reason_code)}</Pill>
        <Pill className="px-3 py-1 text-[15px]">{targetLabel(item.target_kind)}</Pill>
        {item.created_at && <span className="text-[16px] text-neutral-700">{timeAgo(item.created_at)}</span>}
      </div>
      <div className={`${INNER} space-y-2`}>
        <p className="text-[18px] font-medium text-neutral-950">{summary || `${targetLabel(item.target_kind)} ${item.target_id}`}</p>
        {t.link && (
          <a href={t.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[16px] font-medium text-blue-700 hover:underline">
            Open <ExternalLink className="size-4" aria-hidden />
          </a>
        )}
        <p className="text-[17px] text-neutral-800">{reportedBy(item)}</p>
      </div>
      {item.note && <p className="text-[16px] text-neutral-900">“{item.note}”</p>}
      <NoteInput value={note} onChange={setNote} />
      <div className="flex flex-wrap gap-3">
        {RESOLUTIONS.map((r) => (
          <Button
            key={r.value}
            variant={r.destructive ? 'danger' : 'outline'}
            disabled={!canNote || busy}
            loading={!r.destructive && resolve.isPending && resolve.variables === r.value}
            onClick={() => act(r)}
          >
            {r.label}
          </Button>
        ))}
        {dispute && canRefundToWallet(item) && (
          <Button
            variant="danger"
            leftIcon={Undo2}
            disabled={!canNote || busy}
            onClick={() => ask({ title: 'Refund to brand wallet?', what: refundToWalletConfirm(), label: 'Refund to wallet', run: () => refund.mutate() })}
          >
            Refund to brand wallet
          </Button>
        )}
      </div>
      <ConfirmModal confirm={confirm} onClose={close} loading={busy} />
    </li>
  )
}
