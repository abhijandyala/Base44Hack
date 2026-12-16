// Right pane of Messages: header, grouped bubbles, composer. Also used for a brand-new
// conversation (no `conversation` yet): the first send creates it.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { motion } from 'framer-motion'
import { ArrowLeft, Megaphone, SendHorizontal } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { timeAgo } from '@/lib/creatory/format'
import { ErrorState, Skeleton } from '@/components/creatory/ui'
import { PartyAvatar, clockTime, dayLabel, groupMessages, presenceOf } from './parts'

export function Thread({ role, conversation, party, campaign, newTarget, basePath, onBack }) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const convId = conversation?.id
  const msgsKey = ['messages', convId]
  const other = role === 'brand' ? 'creator' : 'brand'

  const msgsQ = useQuery({
    queryKey: msgsKey,
    queryFn: () => api.listMessages({ conversation_id: convId, role }),
    enabled: !!convId,
    refetchInterval: 4000,
  })

  // Reading the thread marks it read on the server; refresh the inbox so badges drop.
  const unread = conversation?.unread_count ?? 0
  useEffect(() => {
    if (msgsQ.dataUpdatedAt && unread > 0) qc.invalidateQueries({ queryKey: ['conversations'] })
  }, [msgsQ.dataUpdatedAt, unread, qc])

  const messages = msgsQ.data?.messages ?? []
  const lastOther = [...messages].reverse().find((m) => m.sender_role === other)
  const presence = presenceOf(party, lastOther?.created_at)

  const [draft, setDraft] = useState('')
  const textRef = useRef(null)
  const scrollRef = useRef(null)

  const send = useMutation({
    mutationFn: (body) => (convId ? api.sendMessage({ conversation_id: convId, sender_role: role, body }) : api.sendMessage({ ...newTarget, sender_role: role, body })),
    onMutate: async (body) => {
      if (!convId) return {}
      await qc.cancelQueries({ queryKey: msgsKey })
      const prev = qc.getQueryData(msgsKey)
      const temp = { id: `tmp_${Date.now()}`, conversation_id: convId, sender_role: role, body, created_at: new Date().toISOString(), read_by: [role], pending: true }
      qc.setQueryData(msgsKey, (d) => ({ messages: [...(d?.messages ?? []), temp] }))
      return { prev }
    },
    onError: (err, body, ctx) => {
      if (ctx?.prev) qc.setQueryData(msgsKey, ctx.prev)
      toast.error(err.message)
      setDraft((d) => d || body)
    },
    onSuccess: async ({ conversation: conv }) => {
      if (convId) return
      // First message created the conversation: load it into the inbox, then open it.
      await qc.refetchQueries({ queryKey: ['conversations'] })
      navigate({ to: basePath, search: { conversation: conv.id }, replace: true })
    },
    onSettled: (res) => {
      qc.invalidateQueries({ queryKey: ['messages', res?.conversation?.id ?? convId] })
      qc.invalidateQueries({ queryKey: ['conversations'] })
      if (res && !convId) qc.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })

  useLayoutEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages.length, convId])

  useEffect(() => {
    if (window.matchMedia('(min-width: 768px)').matches) textRef.current?.focus()
  }, [convId, party?.id])

  const autosize = () => {
    const el = textRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  }

  const submit = () => {
    const body = draft.trim()
    if (!body || send.isPending) return
    send.mutate(body)
    setDraft('')
    requestAnimationFrame(autosize)
  }

  const groups = groupMessages(messages)
  const campaignLink = campaign
    ? role === 'brand'
      ? { to: '/brand/campaigns/$campaignId', params: { campaignId: campaign.id } }
      : { to: '/creator/marketplace/$campaignId', params: { campaignId: campaign.id } }
    : null

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Header */}
      <header className="flex items-center gap-3 border-b border-neutral-900/5 px-5 py-4">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to conversations"
          className="grid size-10 shrink-0 place-items-center rounded-full border border-neutral-300/70 bg-white/70 text-neutral-900 hover:bg-white md:hidden"
        >
          <ArrowLeft className="size-5" strokeWidth={1.7} aria-hidden />
        </button>
        <PartyAvatar party={party} size={44} presence={presence} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2">
            {party?.kind === 'creator' ? (
              <Link to="/creators/$creatorId" params={{ creatorId: party.id }} className="truncate text-lg font-medium tracking-tight text-neutral-950 hover:underline">
                {party.name}
              </Link>
            ) : (
              <span className="truncate text-lg font-medium tracking-tight text-neutral-950">{party?.name}</span>
            )}
            <span className="shrink-0 rounded-full border border-neutral-300/70 px-2 text-[10px] font-medium leading-4 text-neutral-500">{party?.tag}</span>
          </p>
          <p className="truncate text-xs text-neutral-500">
            {presence === 'online' ? 'Online' : party?.lastActive ? `Active ${timeAgo(party.lastActive)}` : party?.sub}
            {party?.kind === 'creator' && party.sub ? ` · ${party.sub}` : ''}
          </p>
        </div>
        {campaignLink && (
          <Link
            {...campaignLink}
            className="hidden max-w-[40%] items-center gap-2 truncate rounded-full border border-neutral-300/70 bg-white/60 py-1.5 pl-3 pr-3 text-xs font-medium text-neutral-700 backdrop-blur hover:bg-white sm:flex"
          >
            <Megaphone className="size-5 shrink-0 text-neutral-900" strokeWidth={1.7} aria-hidden />
            <span className="truncate">{campaign.title}</span>
          </Link>
        )}
      </header>

      {/* Messages */}
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-5 py-5" aria-live="polite" aria-label="Messages">
        {convId && msgsQ.isPending ? (
          <div className="space-y-4" aria-hidden>
            <Skeleton className="h-10 w-2/3 rounded-inner" />
            <Skeleton className="ml-auto h-10 w-1/2 rounded-inner" />
            <Skeleton className="h-16 w-3/5 rounded-inner" />
          </div>
        ) : msgsQ.isError ? (
          <ErrorState error={msgsQ.error} onRetry={msgsQ.refetch} />
        ) : groups.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <PartyAvatar party={party} size={56} />
            <h2 className="mt-3 text-lg font-medium tracking-tight text-neutral-950">Start a conversation with {party?.first}</h2>
            <p className="mt-1 max-w-xs text-sm text-neutral-500">
              {role === 'brand' ? 'Say hi, share the brief, or ask about their availability.' : 'Introduce yourself or ask a question about the campaign.'}
            </p>
          </div>
        ) : (
          <ol className="space-y-3">
            {groups.map((g, gi) => {
              const mine = g.sender_role === role
              const isLastGroup = gi === groups.length - 1
              const last = g.messages.at(-1)
              return (
                <li key={g.key}>
                  {g.newDay && (
                    <div className="my-3 flex items-center gap-3 text-[11px] font-medium text-neutral-400">
                      <span className="h-px flex-1 bg-neutral-900/5" />
                      <span className="rounded-full border border-white/80 bg-white/70 px-3 py-0.5">{dayLabel(g.messages[0].created_at)}</span>
                      <span className="h-px flex-1 bg-neutral-900/5" />
                    </div>
                  )}
                  <div className={cn('flex items-end gap-2', mine ? 'justify-end' : 'justify-start')}>
                    {!mine && <PartyAvatar party={party} size={28} className="mb-5" />}
                    <div className={cn('flex max-w-[78%] flex-col gap-0.5', mine ? 'items-end' : 'items-start')}>
                      {g.messages.map((m, i) => {
                        const first = i === 0
                        const end = i === g.messages.length - 1
                        return (
                          <motion.p
                            key={m.id}
                            layout="position"
                            initial={{ opacity: 0, y: 6, scale: 0.98 }}
                            animate={{ opacity: m.pending ? 0.7 : 1, y: 0, scale: 1 }}
                            transition={{ duration: 0.18 }}
                            className={cn(
                              'whitespace-pre-wrap break-words px-4 py-2.5 text-[14px] leading-snug',
                              mine ? 'bg-neutral-950 text-white' : 'border border-white/90 bg-white/90 text-neutral-900 shadow-[0_4px_14px_-8px_rgba(40,30,80,0.25)]',
                              'rounded-inner',
                              mine ? !first && 'rounded-tr-sm' : !first && 'rounded-tl-sm',
                              mine ? !end && 'rounded-br-sm' : !end && 'rounded-bl-sm',
                            )}
                          >
                            {m.body}
                          </motion.p>
                        )
                      })}
                      <span className="mt-0.5 px-1 text-[11px] text-neutral-400">
                        {clockTime(last.created_at)}
                        {mine && isLastGroup && (last.pending ? ' · Sending…' : last.read_by?.includes(other) ? ' · Seen' : ' · Sent')}
                      </span>
                    </div>
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </div>

      {/* Composer */}
      <form
        className="p-4 pt-2"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <div className="flex items-end gap-2 rounded-inner border border-white/90 bg-white/85 p-2 pl-5 shadow-[0_14px_36px_-16px_rgba(40,30,80,0.22)] backdrop-blur-xl transition focus-within:bg-white focus-within:ring-4 focus-within:ring-neutral-950/5">
          <label htmlFor="composer" className="sr-only">
            Message {party?.name}
          </label>
          <textarea
            id="composer"
            ref={textRef}
            rows={1}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value)
              autosize()
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                submit()
              }
            }}
            placeholder={`Message ${party?.first ?? ''}…`}
            className="max-h-40 min-h-[40px] flex-1 resize-none bg-transparent py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none"
          />
          <button
            type="submit"
            aria-label="Send message"
            disabled={!draft.trim() || send.isPending}
            className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-600 text-white transition hover:bg-blue-700 disabled:bg-blue-300 disabled:text-white"
          >
            <SendHorizontal className="size-5" strokeWidth={1.7} aria-hidden />
          </button>
        </div>
        <p className="mt-2 hidden px-5 text-[11px] text-neutral-400 sm:block">
          <kbd className="font-sans font-medium">Enter</kbd> to send · <kbd className="font-sans font-medium">Shift + Enter</kbd> for a new line
        </p>
      </form>
    </div>
  )
}
