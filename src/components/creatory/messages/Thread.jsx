// Right pane of Messages: header, grouped bubbles, composer. With `conversationId` it opens
// that thread; with `pair` (a brand messaging a creator for the first time) it opens or
// starts the thread for that brand and creator. Reading marks it read.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, SendHorizontal } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { blockedText } from '@/lib/creatory/report-block'
import { EmptyState, ErrorState, Skeleton } from '@/components/creatory/ui'
import { SafetyMenu } from '@/components/creatory/ReportBlock'
import { PartyAvatar, clockTime, dayLabel, groupMessages, postingLink } from './parts'

export function Thread({ role, conversationId, pair, basePath, onBack }) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const key = ['conversation', conversationId ?? pair]
  const q = useQuery({
    queryKey: key,
    queryFn: () => api.getConversation(conversationId ? { conversation_id: conversationId, as: role } : { ...pair, as: role }),
    refetchInterval: 5000,
  })
  const convo = q.data?.conversation ?? null
  const messages = q.data?.messages ?? []

  // Opening marks it read on the server: refresh the inbox and the nav badge.
  const opened = !!q.dataUpdatedAt
  useEffect(() => {
    if (opened) qc.invalidateQueries({ queryKey: ['conversations'] })
  }, [opened, conversationId, qc])

  const [draft, setDraft] = useState('')
  const textRef = useRef(null)
  const scrollRef = useRef(null)

  const send = useMutation({
    mutationFn: (body) => api.sendMessage(convo ? { conversation_id: convo.id, as: role, body } : { ...pair, as: role, body }),
    onMutate: async (body) => {
      await qc.cancelQueries({ queryKey: key })
      const prev = qc.getQueryData(key)
      const temp = { id: `tmp_${Date.now()}`, mine: true, body, created_at: new Date().toISOString(), pending: true }
      qc.setQueryData(key, (d) => ({ ...(d ?? {}), messages: [...(d?.messages ?? []), temp] }))
      return { prev }
    },
    onError: (err, body, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev)
      toast.error(blockedText(err) ?? err.message)
      setDraft((d) => d || body)
    },
    onSuccess: (res) => {
      if (!convo) navigate({ to: basePath, search: { conversation: res.conversation_id }, replace: true })
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: key })
      qc.invalidateQueries({ queryKey: ['conversations'] })
    },
  })

  useLayoutEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages.length, conversationId])

  const canSend = convo ? convo.can_send : !!q.data?.can_start
  useEffect(() => {
    if (canSend && window.matchMedia('(min-width: 768px)').matches) textRef.current?.focus()
  }, [canSend, conversationId])

  const autosize = () => {
    const el = textRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  }
  const submit = () => {
    const body = draft.trim()
    if (!body || send.isPending || !canSend) return
    send.mutate(body)
    setDraft('')
    requestAnimationFrame(autosize)
  }

  if (q.isPending) return <ThreadSkeleton />
  if (q.isError) {
    if (q.error?.code === 'not_found')
      return <EmptyState className="my-auto" title="Conversation not found" action={<BackButton onBack={onBack} label="Back to inbox" />} />
    return (
      <div className="p-6">
        <ErrorState error={q.error} onRetry={q.refetch} />
      </div>
    )
  }
  // With no thread yet (pair mode) get_conversation still says which side blocked the pair.
  const blockedByMe = !!(convo ? convo.blocked_by_me : q.data?.blocked_by_me)
  const blockedByThem = !!(convo ? convo.blocked_by_them : q.data?.blocked_by_them)
  if (!convo && !q.data?.can_start && !blockedByMe && !blockedByThem)
    return <EmptyState className="my-auto" title="You can message a creator once they send you a video." action={<BackButton onBack={onBack} label="Back to inbox" />} />

  const other = convo?.other ?? pair?.other ?? null
  const link = postingLink(role, convo?.posting)
  const groups = groupMessages(messages)
  const closedLine = convo?.read_only
    ? 'Demo conversation: you can read, not reply.'
    : blockedByMe
      ? `You blocked ${other?.name ?? 'them'}.`
      : convo?.status === 'blocked' || blockedByThem
        ? 'This conversation is blocked.'
        : null
  // Report and Block live in ⋯ menus; never on a demo thread or your own messages.
  const safety = !!convo && !convo.read_only
  // Block / Unblock in the header: the thread's pair, or the pair being opened for the first time.
  const headerBlock = safety
    ? { as: role, target: { conversation_id: convo.id, brand_id: convo.brand_id, creator_id: convo.creator_id }, name: other?.name, blocked: blockedByMe }
    : !convo && pair?.brand_id && pair?.creator_id
      ? { as: role, target: { brand_id: pair.brand_id, creator_id: pair.creator_id }, name: other?.name, blocked: blockedByMe }
      : null

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-center gap-4 border-b border-neutral-900/5 px-6 py-4">
        <button type="button" onClick={onBack} aria-label="Back to conversations" className="grid size-10 shrink-0 place-items-center rounded-full border border-neutral-300/70 bg-white text-neutral-900 hover:bg-neutral-50 md:hidden">
          <ArrowLeft className="size-5" strokeWidth={1.7} aria-hidden />
        </button>
        <PartyAvatar party={other} size={44} />
        <p className="min-w-0 flex-1 truncate text-lg font-medium tracking-tight text-neutral-950">{other?.name ?? 'New message'}</p>
        {link && (
          <Link {...link} className="hidden max-w-[45%] truncate rounded-full border border-neutral-300/70 bg-white px-4 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-50 sm:block">
            {convo.posting.question_text ?? 'Posting'}
          </Link>
        )}
        {headerBlock && <SafetyMenu label="Conversation options" block={headerBlock} />}
      </header>

      <div ref={scrollRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-6" aria-live="polite">
        {groups.length === 0 ? (
          canSend && <p className="pt-10 text-center text-base text-neutral-500">Say hello.</p>
        ) : (
          groups.map((g) => (
            <div key={g.key} className="space-y-1.5">
              {g.newDay && <p className="py-2 text-center text-sm font-medium text-neutral-500">{dayLabel(g.at)}</p>}
              <div className={cn('flex flex-col gap-1.5', g.mine ? 'items-end' : 'items-start')}>
                {g.messages.map((m) => {
                  const bubble = (
                    <p
                      key={m.id}
                      title={m.created_at ? clockTime(m.created_at) : undefined}
                      className={cn(
                        'max-w-[75%] whitespace-pre-wrap break-words rounded-inner px-4 py-2.5 text-[15px] leading-snug',
                        g.mine ? 'bg-blue-600 text-white' : 'bg-neutral-100 text-neutral-950',
                        m.pending && 'opacity-60',
                        m.removed && 'italic text-neutral-600',
                      )}
                    >
                      {m.body}
                    </p>
                  )
                  if (g.mine || !safety || m.removed || m.pending) return bubble
                  return (
                    <div key={m.id} className="group flex w-full items-center gap-1">
                      {bubble}
                      <SafetyMenu label="Message options" report={{ kind: 'message', id: m.id }} triggerClassName="size-9 opacity-100 md:opacity-0 md:focus-visible:opacity-100 md:group-hover:opacity-100 data-[state=open]:opacity-100" />
                    </div>
                  )
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {closedLine ? (
        <p className="border-t border-neutral-900/5 px-6 py-5 text-center text-base text-neutral-600">{closedLine}</p>
      ) : (
        <form
          className="flex items-end gap-3 border-t border-neutral-900/5 px-4 py-4"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <textarea
            ref={textRef}
            rows={1}
            value={draft}
            maxLength={2000}
            onChange={(e) => {
              setDraft(e.target.value)
              autosize()
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                submit()
              }
            }}
            placeholder="Write a message"
            aria-label="Message"
            className="min-h-12 flex-1 resize-none rounded-inner border border-neutral-300/70 bg-white px-4 py-3 text-base text-neutral-950 outline-none placeholder:text-neutral-400 focus:border-blue-500"
          />
          <button type="submit" disabled={!draft.trim() || send.isPending} aria-label="Send" className="grid size-12 shrink-0 place-items-center rounded-full bg-blue-600 text-white transition hover:bg-blue-700 disabled:opacity-40">
            <SendHorizontal className="size-5" strokeWidth={1.8} aria-hidden />
          </button>
        </form>
      )}
    </div>
  )
}

function BackButton({ onBack, label }) {
  return (
    <button type="button" onClick={onBack} className="rounded-full border border-neutral-300/70 bg-white px-5 py-2.5 text-sm font-medium text-neutral-900 hover:bg-neutral-50">
      {label}
    </button>
  )
}

export function ThreadSkeleton() {
  return (
    <div className="flex h-full flex-col" aria-hidden>
      <div className="flex items-center gap-4 border-b border-neutral-900/5 px-6 py-4">
        <Skeleton className="size-11 rounded-full" />
        <Skeleton className="h-4 w-40 rounded" />
      </div>
      <div className="flex-1 space-y-4 p-6">
        <Skeleton className="h-10 w-2/3 rounded-inner" />
        <Skeleton className="ml-auto h-10 w-1/2 rounded-inner" />
        <Skeleton className="h-14 w-3/5 rounded-inner" />
      </div>
    </div>
  )
}
