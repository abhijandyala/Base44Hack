// Report and block controls (Phase 10 card 2, docs/build/report-block-design.md).
// SafetyMenu is the ⋯ overflow menu each screen places: Report (reason + optional note,
// confirm) and Block / Unblock (confirm). BlockedList is the "Blocked" card in brand
// settings and on the creator's profile. Words and payloads: lib/creatory/report-block.js.
// UI rules: full width, card rule, main text only.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban, Flag, MoreHorizontal, ShieldCheck, UserRound } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { api } from '@/lib/creatory/api'
import {
  NOTE_MAX,
  blockConfirmText,
  blockDoneText,
  blockErrorText,
  blockPayload,
  blockedByMe,
  myBlocks,
  otherName,
  reasonsFor,
  reportDoneText,
  reportErrorText,
  reportPayload,
  reportTitle,
  signedOutCanReport,
  unblockConfirmText,
} from '@/lib/creatory/report-block'
import { useSession } from '@/lib/creatory/session'
import { cn } from '@/lib/utils'
import { Button, ErrorState, Modal, Skeleton } from './ui'

export const blocksKey = (as, brandId) => ['blocks', as, as === 'brand' ? brandId ?? null : null]

/** list_blocks for the caller's side. Off when the side can't be named (signed out, no brand). */
export function useBlocks(as, brandId, enabled = true) {
  const on = enabled && (as === 'creator' || (as === 'brand' && !!brandId))
  return useQuery({
    queryKey: blocksKey(as, brandId),
    queryFn: () => api.listBlocks(as === 'brand' ? { as, brand_id: brandId } : { as }),
    enabled: on,
    staleTime: 60_000,
    retry: (n, err) => err?.code !== 'unauthorized' && err?.code !== 'not_found' && n < 1,
  })
}

/** The ⋯ trigger and its items. `items`: [{ key, label, icon, onSelect, danger }] (falsy items skipped). */
export function MoreMenu({ items, label = 'More options', className, triggerClassName }) {
  const shown = items.filter(Boolean)
  if (!shown.length) return null
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={label}
          title={label}
          className={cn('grid size-10 shrink-0 place-items-center rounded-full text-neutral-700 transition hover:bg-neutral-900/5 hover:text-neutral-950 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/20', triggerClassName, className)}
        >
          <MoreHorizontal className="size-5" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[240px] rounded-inner border-neutral-200 bg-white p-2 shadow-lg">
        {shown.map((it) => (
          <DropdownMenuItem
            key={it.key}
            onSelect={it.onSelect}
            className={cn('cursor-pointer gap-3 rounded-thumb px-3 py-2.5 text-[16px] font-medium', it.danger ? 'text-red-700 focus:bg-red-50 focus:text-red-700' : 'text-neutral-900 focus:bg-neutral-100')}
          >
            {it.icon && <it.icon className="size-5" aria-hidden />}
            {it.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * One ⋯ menu with Report and/or Block for one screen.
 * - `report`: `{ kind, id }` or null (hidden on the caller's own content: the screen decides).
 * - `block`: `{ as, target: { conversation_id } | { brand_id, creator_id }, name, blocked? }` or null.
 *   Without `blocked`, the menu reads list_blocks (needs `target.brand_id` / `target.creator_id`).
 */
export function SafetyMenu({ report, block, label, className, triggerClassName, onChanged }) {
  const { isSignedIn, signInWithBase44, user } = useSession()
  const [open, setOpen] = useState(null) // report | block
  const known = typeof block?.blocked === 'boolean'
  const brandId = block?.as === 'brand' ? block?.target?.brand_id ?? user?.brand_id : null
  const blocks = useBlocks(block?.as, brandId, !!block && !known && isSignedIn)
  const blocked = known ? block.blocked : blockedByMe(blocks.data?.blocks, block?.target)
  const canBlock = !!block && isSignedIn && !!blockPayload(block.target, block.as) && (known || blocks.isSuccess)

  const items = [
    report && {
      key: 'report',
      label: 'Report',
      icon: Flag,
      onSelect: () => (isSignedIn || signedOutCanReport(report.kind) ? setOpen('report') : signInWithBase44()),
    },
    canBlock && {
      key: 'block',
      label: blocked ? `Unblock ${block.name ?? ''}`.trim() : `Block ${block.name ?? ''}`.trim(),
      icon: blocked ? ShieldCheck : Ban,
      danger: !blocked,
      onSelect: () => setOpen('block'),
    },
  ]
  return (
    <>
      <MoreMenu items={items} label={label} className={className} triggerClassName={triggerClassName} />
      {report && <ReportDialog open={open === 'report'} onClose={() => setOpen(null)} kind={report.kind} id={report.id} />}
      {canBlock && <BlockDialog open={open === 'block'} onClose={() => setOpen(null)} as={block.as} target={block.target} name={block.name} blocked={blocked} onChanged={onChanged} />}
    </>
  )
}

export function ReportDialog({ open, onClose, kind, id }) {
  const reasons = reasonsFor(kind)
  const [reason, setReason] = useState(null)
  const [note, setNote] = useState('')
  const close = () => {
    setReason(null)
    setNote('')
    onClose()
  }
  const payload = reportPayload({ kind, id, reason, note })
  const send = useMutation({
    mutationFn: () => api.reportContent(payload),
    onSuccess: (out) => {
      toast.success(reportDoneText(out))
      close()
    },
    onError: (err) => {
      toast.error(reportErrorText(err))
      if (err?.code !== 'temporary_failure' && err?.code !== 'invalid_input') close()
    },
  })
  return (
    <Modal
      open={open}
      onClose={close}
      title={reportTitle(kind)}
      footer={
        <>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button variant="primary" leftIcon={Flag} loading={send.isPending} disabled={!payload} onClick={() => send.mutate()}>
            Send report
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div role="radiogroup" aria-label="Why are you reporting it?" className="grid gap-2 sm:grid-cols-2">
          {reasons.map((r) => (
            <button
              key={r.value}
              type="button"
              role="radio"
              aria-checked={reason === r.value}
              onClick={() => setReason(r.value)}
              className={cn(
                'rounded-inner border px-4 py-3 text-left text-[17px] font-medium transition',
                reason === r.value ? 'border-[#1269C1] bg-[#1269C1]/[0.06] text-neutral-950 ring-2 ring-[#1269C1]/20' : 'border-neutral-200 bg-white text-neutral-900 hover:border-neutral-300',
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={NOTE_MAX}
          rows={4}
          aria-label="Anything else we should know"
          placeholder="Anything else we should know"
          className="w-full rounded-inner border border-neutral-200 p-3 text-[17px] outline-none placeholder:text-neutral-400 focus:border-neutral-400"
        />
      </div>
    </Modal>
  )
}

export function BlockDialog({ open, onClose, as, target, name, blocked, onChanged }) {
  const qc = useQueryClient()
  const action = blocked ? 'unblock' : 'block'
  const who = name || 'them'
  const run = useMutation({
    mutationFn: () => (action === 'block' ? api.blockUser : api.unblockUser)(blockPayload(target, as)),
    onSuccess: (out) => {
      toast.success(blockDoneText(action, out, who))
      onClose()
      onChanged?.(out)
    },
    onError: (err) => {
      toast.error(blockErrorText(err))
      onClose()
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['blocks'] })
      qc.invalidateQueries({ queryKey: ['conversation'] })
      qc.invalidateQueries({ queryKey: ['conversations'] })
    },
  })
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={action === 'block' ? `Block ${who}?` : `Unblock ${who}?`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={action === 'block' ? 'danger' : 'primary'} leftIcon={action === 'block' ? Ban : ShieldCheck} loading={run.isPending} onClick={() => run.mutate()}>
            {action === 'block' ? 'Block' : 'Unblock'}
          </Button>
        </>
      }
    >
      <p className="text-[17px] text-neutral-800">{action === 'block' ? blockConfirmText(as) : unblockConfirmText()}</p>
    </Modal>
  )
}

/** The "Blocked" card: the caller's side's own blocks, each with Unblock. */
export function BlockedList({ as, brandId }) {
  const qc = useQueryClient()
  const q = useBlocks(as, brandId)
  const rows = myBlocks(q.data?.blocks)
  const unblock = useMutation({
    mutationFn: (row) => api.unblockUser(blockPayload({ brand_id: row.brand_id, creator_id: row.creator_id }, as)),
    onSuccess: (out, row) => toast.success(blockDoneText('unblock', out, otherName(row, as))),
    onError: (err) => toast.error(blockErrorText(err)),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['blocks'] })
      qc.invalidateQueries({ queryKey: ['conversation'] })
      qc.invalidateQueries({ queryKey: ['conversations'] })
    },
  })
  return (
    <section aria-label="Blocked" className="space-y-4 rounded-card border border-white/80 bg-white/90 p-6 shadow-sm">
      <h2 className="text-[20px] font-medium tracking-tight text-neutral-950">Blocked</h2>
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : q.isPending ? (
        <div className="space-y-4" aria-busy="true">
          <Skeleton className="h-16 rounded-inner" />
          <Skeleton className="h-16 rounded-inner" />
        </div>
      ) : rows.length === 0 ? (
        <p className="text-[17px] text-neutral-800">{as === 'brand' ? "You haven't blocked any creators." : "You haven't blocked any brands."}</p>
      ) : (
        <ul className="space-y-4">
          {rows.map((row) => {
            const name = otherName(row, as)
            const busy = unblock.isPending && unblock.variables?.brand_id === row.brand_id && unblock.variables?.creator_id === row.creator_id
            return (
              <li key={`${row.brand_id}:${row.creator_id}`} className="flex flex-wrap items-center gap-4 rounded-inner bg-neutral-50 p-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-neutral-200 text-neutral-600">
                  <UserRound className="size-5" aria-hidden />
                </span>
                <p className="min-w-0 flex-1 truncate text-[17px] font-medium text-neutral-950">{name}</p>
                <Button variant="outline" leftIcon={ShieldCheck} loading={busy} disabled={unblock.isPending && !busy} onClick={() => unblock.mutate(row)}>
                  Unblock
                </Button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
