// Messages (brand + creator): inbox list on the left, thread on the right; separate views on mobile.
// Deep links: ?conversation=<id>, or ?creator=<id> (brand) / ?brand=<id> (creator), which opens the
// existing chat with that party or a blank composer that creates the conversation on first send.
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { MessageCircle, MessageSquareOff, SquarePen } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { useSession } from '@/lib/creatory/session'
import { AppPage } from '@/components/creatory/shell'
import { Button, Card, EmptyState, ErrorState, SegmentedControl, Skeleton } from '@/components/creatory/ui'
import { SearchField } from '@/components/creatory/brand/talent/parts'
import { NewMessageModal } from './NewMessageModal'
import { Thread } from './Thread'
import { PartyAvatar, fromBrand, fromCreator, partyOf, presenceOf, shortTime } from './parts'

export default function MessagesPage({ role = 'brand' }) {
  const { user } = useSession()
  const navigate = useNavigate()
  const search = useSearch({ strict: false })
  const isBrand = role === 'brand'
  const selfId = isBrand ? user?.brand_id : user?.creator_id
  const partyParam = isBrand ? 'creator' : 'brand'
  const basePath = isBrand ? '/brand/messages' : '/creator/messages'
  const scope = isBrand ? { role, brand_id: selfId } : { role, creator_id: selfId }

  const [text, setText] = useState('')
  const [folder, setFolder] = useState('all')
  const [composeOpen, setComposeOpen] = useState(false)

  // Same key as the sidebar badge query, so reading a thread updates the badge.
  const convQ = useQuery({ queryKey: ['conversations', scope], queryFn: () => api.listConversations(scope), enabled: !!selfId, refetchInterval: 8000 })
  const conversations = useMemo(() => convQ.data?.conversations ?? [], [convQ.data])

  const convParam = search.conversation
  const partyId = search[partyParam]
  const existingForParty = partyId ? conversations.find((c) => (isBrand ? c.creator_id : c.brand_id) === partyId) : null

  // ?creator= / ?brand= with an existing chat → open that chat.
  useEffect(() => {
    if (!convParam && existingForParty) navigate({ to: basePath, search: { conversation: existingForParty.id }, replace: true })
  }, [convParam, existingForParty, navigate, basePath])

  const newMode = !convParam && !!partyId && convQ.isSuccess && !existingForParty
  const partyQ = useQuery({
    queryKey: isBrand ? ['creator', { creator_id: partyId }] : ['brand', { brand_id: partyId }],
    queryFn: () => (isBrand ? api.getCreator({ creator_id: partyId }) : api.getBrand({ brand_id: partyId })),
    enabled: newMode,
  })
  // Attach the campaign the two sides share (most recent application), if any.
  const linkFilters = isBrand ? { brand_id: selfId, creator_id: partyId } : { creator_id: selfId }
  const linkQ = useQuery({ queryKey: ['applications', linkFilters], queryFn: () => api.listApplications(linkFilters), enabled: newMode })
  const sharedCampaign = (linkQ.data?.applications ?? []).find((a) => (isBrand ? true : a.campaign?.brand_id === partyId))?.campaign ?? null

  const selected = convParam ? conversations.find((c) => c.id === convParam) : null
  const hasSelection = !!convParam || !!partyId
  const unreadTotal = conversations.filter((c) => c.unread_count > 0).length

  const shown = useMemo(() => {
    const t = text.trim().toLowerCase()
    return conversations.filter((c) => {
      if (folder === 'unread' && !c.unread_count) return false
      if (!t) return true
      const p = partyOf(role, c)
      return `${p.name} ${p.sub} ${c.campaign?.title ?? ''} ${c.last_message?.body ?? ''}`.toLowerCase().includes(t)
    })
  }, [conversations, folder, text, role])

  const back = () => navigate({ to: basePath, search: {} })
  const folders = [
    { value: 'all', label: 'All', count: conversations.length },
    { value: 'unread', label: 'Unread', count: unreadTotal },
  ]

  let pane
  if (convParam) {
    if (convQ.isPending) pane = <ThreadSkeleton />
    else if (convQ.isError) pane = <PaneError error={convQ.error} onRetry={convQ.refetch} />
    else if (selected) pane = <Thread key={selected.id} role={role} conversation={selected} party={partyOf(role, selected)} campaign={selected.campaign} basePath={basePath} onBack={back} />
    else
      pane = (
        <EmptyState
          className="my-auto"
          icon={MessageSquareOff}
          title="Conversation not found"
          description="It may have been removed, or it belongs to another account."
          action={
            <Button variant="outline" onClick={back}>
              Back to inbox
            </Button>
          }
        />
      )
  } else if (partyId) {
    if (!newMode || partyQ.isPending) pane = <ThreadSkeleton />
    else if (partyQ.isError) pane = <PaneError error={partyQ.error} onRetry={partyQ.refetch} />
    else {
      const party = isBrand ? fromCreator(partyQ.data.creator) : fromBrand(partyQ.data.brand)
      pane = (
        <Thread
          key={`new-${partyId}`}
          role={role}
          conversation={null}
          party={party}
          campaign={sharedCampaign}
          newTarget={{ brand_id: isBrand ? selfId : partyId, creator_id: isBrand ? partyId : selfId, campaign_id: sharedCampaign?.id }}
          basePath={basePath}
          onBack={back}
        />
      )
    }
  } else {
    pane = (
      <EmptyState
        className="my-auto"
        icon={MessageCircle}
        title="No conversation selected"
        description={isBrand ? 'Pick a creator on the left or start a new message.' : 'Pick a brand on the left or start a new message.'}
        action={
          <Button variant="black" leftIcon={SquarePen} onClick={() => setComposeOpen(true)}>
            New message
          </Button>
        }
      />
    )
  }

  return (
    <AppPage title="Messages" subtitle={isBrand ? 'Talk with creators directly' : 'Talk with brands directly'} contentClassName="py-4 lg:py-5">
      <div className="flex h-[calc(100dvh-230px)] min-h-[460px] gap-4 lg:h-[calc(100dvh-172px)]">
        {/* Inbox */}
        <Card
          as="aside"
          aria-label="Conversations"
          className={cn('w-full min-w-0 flex-col overflow-hidden md:flex md:w-[300px] md:shrink-0 lg:w-[360px]', hasSelection ? 'hidden' : 'flex')}
        >
          <div className="space-y-3 p-4">
            <div className="flex items-center gap-2">
              <SearchField className="min-w-0 flex-1" value={text} onChange={setText} placeholder="Search" label="Search conversations" />
              <button
                type="button"
                onClick={() => setComposeOpen(true)}
                aria-label="New message"
                title="New message"
                className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-600 text-white transition hover:bg-blue-700"
              >
                <SquarePen className="size-5" strokeWidth={1.7} aria-hidden />
              </button>
            </div>
            <SegmentedControl size="sm" options={folders} value={folder} onChange={setFolder} />
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
            {convQ.isPending ? (
              <ListSkeleton />
            ) : convQ.isError ? (
              <div className="px-2">
                <ErrorState error={convQ.error} onRetry={convQ.refetch} />
              </div>
            ) : conversations.length === 0 ? (
              <EmptyState
                className="py-10"
                icon={MessageCircle}
                title="No messages yet"
                description={isBrand ? 'Message a creator from Discover or Applicants, or start one here.' : 'When brands reach out, or you message one, it shows up here.'}
                action={
                  <Button size="sm" variant="black" leftIcon={SquarePen} onClick={() => setComposeOpen(true)}>
                    New message
                  </Button>
                }
              />
            ) : shown.length === 0 ? (
              <p className="px-2 py-8 text-center text-sm text-neutral-500">{folder === 'unread' && !text ? 'You’re all caught up. No unread messages.' : 'No conversations match.'}</p>
            ) : (
              <ul className="space-y-0.5">
                {shown.map((c) => (
                  <li key={c.id}>
                    <ConversationRow conv={c} role={role} active={c.id === convParam} basePath={basePath} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        {/* Thread */}
        <Card as="section" aria-label="Conversation" className={cn('min-w-0 flex-1 flex-col overflow-hidden', hasSelection ? 'flex' : 'hidden md:flex')}>
          {pane}
        </Card>
      </div>

      <NewMessageModal
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        role={role}
        selfId={selfId}
        conversations={conversations}
        onPick={(p) => {
          setComposeOpen(false)
          navigate({ to: basePath, search: { [partyParam]: p.id } })
        }}
      />
    </AppPage>
  )
}

function ConversationRow({ conv, role, active, basePath }) {
  const party = partyOf(role, conv)
  const last = conv.last_message
  const unread = conv.unread_count > 0
  const lastOtherAt = last && last.sender_role !== role ? last.created_at : null
  const presence = presenceOf(party, lastOtherAt)
  const who = !last ? '' : last.sender_role === role ? 'You' : party.first
  return (
    <Link
      to={basePath}
      search={{ conversation: conv.id }}
      aria-current={active ? 'page' : undefined}
      className={cn('flex items-center gap-3 rounded-inner px-3 py-3 transition focus-visible:bg-neutral-950/5 focus-visible:outline-none', active ? 'bg-white shadow-[0_6px_18px_-10px_rgba(40,30,80,0.25)]' : 'hover:bg-white/60')}
    >
      <PartyAvatar party={party} size={40} presence={presence} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className={cn('max-w-[65%] shrink-0 truncate text-[13px]', unread ? 'font-semibold text-neutral-950' : 'font-medium text-neutral-800')}>{party.name}</span>
          {conv.campaign ? (
            <span className="min-w-0 truncate rounded-full border border-neutral-300/70 px-2 text-[10px] font-medium leading-4 text-neutral-500">{conv.campaign.title}</span>
          ) : (
            <span className="shrink-0 text-[10px] font-medium text-neutral-400">{party.tag}</span>
          )}
          <span className={cn('ml-auto shrink-0 pl-1 text-[11px]', unread ? 'font-semibold text-neutral-950' : 'text-neutral-400')}>{last ? shortTime(last.created_at) : ''}</span>
        </span>
        <span className="mt-0.5 flex items-center gap-2">
          <span className={cn('min-w-0 flex-1 truncate text-xs', unread ? 'font-medium text-neutral-900' : 'text-neutral-500')}>
            {last ? (
              <>
                <span className="font-medium">{who}:</span> {last.body}
              </>
            ) : (
              <span className="italic text-neutral-400">No messages yet</span>
            )}
          </span>
          {unread && (
            <span className="grid min-w-5 shrink-0 place-items-center rounded-full bg-neutral-950 px-1 text-[11px] font-bold leading-5 text-white" aria-label={`${conv.unread_count} unread`}>
              {conv.unread_count}
            </span>
          )}
        </span>
      </span>
    </Link>
  )
}

function ListSkeleton() {
  return (
    <div className="space-y-1 px-1" aria-hidden>
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-1 py-2">
          <Skeleton className="size-10 shrink-0 rounded-full" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3 w-1/2 rounded" />
            <Skeleton className="h-2.5 w-4/5 rounded" />
          </div>
        </div>
      ))}
    </div>
  )
}

function ThreadSkeleton() {
  return (
    <div className="flex h-full flex-col" aria-hidden>
      <div className="flex items-center gap-3 border-b border-neutral-900/5 px-5 py-4">
        <Skeleton className="size-11 rounded-full" />
        <div className="flex-1 space-y-1.5">
          <Skeleton className="h-3.5 w-40 rounded" />
          <Skeleton className="h-2.5 w-28 rounded" />
        </div>
      </div>
      <div className="flex-1 space-y-4 p-4">
        <Skeleton className="h-10 w-2/3 rounded-inner" />
        <Skeleton className="ml-auto h-10 w-1/2 rounded-inner" />
        <Skeleton className="h-14 w-3/5 rounded-inner" />
      </div>
      <div className="p-4">
        <Skeleton className="h-14 w-full rounded-inner" />
      </div>
    </div>
  )
}

function PaneError({ error, onRetry }) {
  return (
    <div className="p-6">
      <ErrorState error={error} onRetry={onRetry} />
    </div>
  )
}
