// Pieces every admin tab uses: the card surface, a required note, the confirm step for
// destructive actions and the paged queue list (admin_list_queue, 25 a page, every 30 s).
import { useInfiniteQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { NOTE_MAX, noteOk } from '@/lib/creatory/admin'
import { api } from '@/lib/creatory/api'
import { cn } from '@/lib/utils'
import { Button, EmptyState, ErrorState, inputClass, Modal, Skeleton } from '../ui'

export const CARD = 'rounded-card border border-white/80 bg-white/90 p-6 shadow-sm'
export const INNER = 'rounded-inner bg-neutral-100/80 p-4'
export const REFRESH_MS = 30_000

export const adminQueueKey = (queue, q) => ['admin-queue', queue, ...(q ? [q] : [])]

// One admin_list_queue queue, paged by next_cursor and refreshed every 30 s.
export function useAdminQueue(queue, { enabled = true, q } = {}) {
  return useInfiniteQuery({
    queryKey: adminQueueKey(queue, q),
    queryFn: ({ pageParam }) => api.adminListQueue({ queue, ...(q ? { q } : {}), ...(pageParam ? { cursor: pageParam } : {}) }),
    getNextPageParam: (last) => last?.next_cursor ?? undefined,
    initialPageParam: null,
    enabled: enabled && !!queue,
    refetchInterval: REFRESH_MS,
    retry: 1,
  })
}

export const queueItems = (query) => query.data?.pages.flatMap((p) => p?.items ?? []) ?? []

// Loading, error and empty states around a queue's items.
export function QueueList({ query, emptyIcon, emptyTitle, className, children }) {
  const items = queueItems(query)
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />
  if (query.isLoading) return <Skeleton className="h-64 rounded-card" />
  if (items.length === 0) return <EmptyState icon={emptyIcon} title={emptyTitle} />
  return (
    <div className="space-y-4">
      <ul className={cn('grid gap-4', className)}>{items.map(children)}</ul>
      {query.hasNextPage && (
        <Button variant="outline" onClick={() => query.fetchNextPage()} loading={query.isFetchingNextPage}>
          Show more
        </Button>
      )}
    </div>
  )
}

export function Section({ id, title, action, className, children }) {
  return (
    <section id={id} className={cn(CARD, 'space-y-4', className)}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-[22px] font-medium tracking-tight text-neutral-950">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

// max matches the backend: NOTE_MAX (500) for notes, REASON_MAX (300) for reasons.
export function NoteInput({ value, onChange, label = 'Note', placeholder = 'Note (required)', max = NOTE_MAX, className }) {
  return (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
      placeholder={placeholder}
      rows={2}
      maxLength={max}
      className={cn(inputClass, 'resize-y text-[16px]', className)}
    />
  )
}

// Confirm step: says plainly what will happen before anything changes.
// confirm = { title, what, label, run, needsNote?, noteMax? } or null. With needsNote the
// founder writes the reason here (up to noteMax characters) and run(note) gets it.
// notice: what went wrong on the last try, shown in the dialog (the founder may retry).
export function ConfirmModal({ confirm, onClose, loading, notice }) {
  const [note, setNote] = useState('')
  const [shownFor, setShownFor] = useState(null)
  if (confirm !== shownFor) {
    setShownFor(confirm)
    setNote('')
  }
  const blocked = !!confirm?.needsNote && !noteOk(note)
  return (
    <Modal
      open={!!confirm}
      onClose={onClose}
      title={confirm?.title}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Go back
          </Button>
          <Button variant="danger" loading={loading} disabled={blocked} onClick={() => confirm?.run(note.trim())}>
            {confirm?.label ?? 'Confirm'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-[17px] leading-relaxed text-neutral-900">{confirm?.what}</p>
        {notice && (
          <p role="alert" className="rounded-inner bg-amber-50 px-4 py-3 text-[17px] leading-relaxed text-amber-900">
            {notice}
          </p>
        )}
        {confirm?.needsNote && <NoteInput value={note} onChange={setNote} label="Reason" placeholder="Reason (required)" max={confirm.noteMax ?? NOTE_MAX} />}
      </div>
    </Modal>
  )
}

export function useConfirm() {
  const [confirm, setConfirm] = useState(null)
  return { confirm, ask: setConfirm, close: () => setConfirm(null) }
}
