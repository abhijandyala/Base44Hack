// Messages (brand and creator): the inbox on the left, the open thread on the right; one at a
// time on phones. Deep links: ?conversation=<id>, or ?creator=<id> for a brand messaging a
// creator who sent it a video (opens the existing thread or starts one on first send).
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { MessageCircle, SquarePen } from 'lucide-react'
import { useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { useSession } from '@/lib/creatory/session'
import { AppPage } from '@/components/creatory/shell'
import { Button, Card, EmptyState, ErrorState, SegmentedControl, Skeleton } from '@/components/creatory/ui'
import { SearchField } from '@/components/creatory/brand/talent/parts'
import { NewMessageModal } from './NewMessageModal'
import { Thread } from './Thread'
import { PartyAvatar, shortTime } from './parts'

export const inboxQuery = (role, user) =>
  role === 'brand'
    ? { queryKey: ['conversations', 'brand', user?.brand_id], queryFn: () => api.listConversations({ as: 'brand', brand_id: user.brand_id }), enabled: !!user?.brand_id }
    : { queryKey: ['conversations', 'creator', user?.creator_id], queryFn: () => api.listConversations({ as: 'creator', creator_id: user.creator_id }), enabled: !!user?.creator_id }

export default function MessagesPage({ role = 'brand' }) {
  const { user } = useSession()
  const navigate = useNavigate()
  const search = useSearch({ strict: false })
  const isBrand = role === 'brand'
  const basePath = isBrand ? '/brand/messages' : '/creator/messages'

  const [text, setText] = useState('')
  const [folder, setFolder] = useState('all')
  const [composeOpen, setComposeOpen] = useState(false)

  const inbox = useQuery({ ...inboxQuery(role, user), refetchInterval: 8000 })
  const items = useMemo(() => inbox.data?.items ?? [], [inbox.data])
  const canStart = inbox.data?.can_start ?? []

  const convParam = search.conversation
  const creatorParam = isBrand ? search.creator : undefined
  const existing = creatorParam ? items.find((c) => c.other.id === creatorParam) : null
  const openId = convParam ?? existing?.id
  const pair = !openId && creatorParam ? { brand_id: user?.brand_id, creator_id: creatorParam, other: canStart.find((c) => c.id === creatorParam) } : null
  const hasSelection = !!openId || !!pair
  const unreadCount = items.filter((c) => c.unread > 0).length

  const shown = useMemo(() => {
    const t = text.trim().toLowerCase()
    return items.filter((c) => {
      if (folder === 'unread' && !c.unread) return false
      return !t || `${c.other.name} ${c.posting?.question_text ?? ''} ${c.last_preview}`.toLowerCase().includes(t)
    })
  }, [items, folder, text])

  const back = () => navigate({ to: basePath, search: {} })

  let pane
  if (openId) pane = <Thread key={openId} role={role} conversationId={openId} basePath={basePath} onBack={back} />
  else if (pair) pane = <Thread key={`new-${pair.creator_id}`} role={role} pair={pair} basePath={basePath} onBack={back} />
  else
    pane = (
      <EmptyState
        className="my-auto"
        icon={MessageCircle}
        title={items.length ? 'Pick a conversation.' : 'No messages yet.'}
        action={
          isBrand && canStart.length > 0 ? (
            <Button variant="black" leftIcon={SquarePen} onClick={() => setComposeOpen(true)}>
              New message
            </Button>
          ) : null
        }
      />
    )

  return (
    <AppPage title="Messages" contentClassName="py-4 lg:py-6">
      <div className="flex h-[calc(100dvh-200px)] min-h-[480px] gap-4 lg:h-[calc(100dvh-150px)]">
        <Card as="aside" aria-label="Conversations" className={cn('w-full min-w-0 flex-col overflow-hidden md:flex md:w-[320px] md:shrink-0 lg:w-[360px]', hasSelection ? 'hidden' : 'flex')}>
          <div className="space-y-4 p-6 pb-4">
            <div className="flex items-center gap-2">
              <SearchField className="min-w-0 flex-1" value={text} onChange={setText} placeholder="Search" label="Search conversations" />
              {isBrand && (
                <button
                  type="button"
                  onClick={() => setComposeOpen(true)}
                  aria-label="New message"
                  title="New message"
                  className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-600 text-white transition hover:bg-blue-700"
                >
                  <SquarePen className="size-5" strokeWidth={1.7} aria-hidden />
                </button>
              )}
            </div>
            <SegmentedControl
              size="sm"
              options={[
                { value: 'all', label: 'All', count: items.length },
                { value: 'unread', label: 'Unread', count: unreadCount },
              ]}
              value={folder}
              onChange={setFolder}
            />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
            {inbox.isPending ? (
              <ListSkeleton />
            ) : inbox.isError ? (
              <div className="px-3">
                <ErrorState error={inbox.error} onRetry={inbox.refetch} />
              </div>
            ) : items.length === 0 ? (
              <p className="px-3 py-10 text-center text-base text-neutral-500">{isBrand ? 'Message a creator who sent you a video.' : 'Brands you send videos to can message you here.'}</p>
            ) : shown.length === 0 ? (
              <p className="px-3 py-10 text-center text-base text-neutral-500">{folder === 'unread' && !text ? 'All caught up.' : 'No conversations match.'}</p>
            ) : (
              <ul className="space-y-1">
                {shown.map((c) => (
                  <li key={c.id}>
                    <Row conv={c} active={c.id === openId} basePath={basePath} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        <Card as="section" aria-label="Conversation" className={cn('min-w-0 flex-1 flex-col overflow-hidden', hasSelection ? 'flex' : 'hidden md:flex')}>
          {pane}
        </Card>
      </div>

      {isBrand && (
        <NewMessageModal
          open={composeOpen}
          onClose={() => setComposeOpen(false)}
          creators={canStart}
          onPick={(c) => {
            setComposeOpen(false)
            navigate({ to: basePath, search: { creator: c.id } })
          }}
        />
      )}
    </AppPage>
  )
}

function Row({ conv, active, basePath }) {
  const unread = conv.unread > 0
  return (
    <Link
      to={basePath}
      search={{ conversation: conv.id }}
      aria-current={active ? 'page' : undefined}
      className={cn('flex items-center gap-4 rounded-inner px-3 py-3 transition', active ? 'bg-neutral-100' : 'hover:bg-neutral-50')}
    >
      <PartyAvatar party={conv.other} size={44} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className={cn('min-w-0 flex-1 truncate text-base', unread ? 'font-semibold text-neutral-950' : 'font-medium text-neutral-900')}>{conv.other.name}</span>
          <span className={cn('shrink-0 text-sm', unread ? 'font-semibold text-neutral-950' : 'text-neutral-500')}>{shortTime(conv.last_message_at)}</span>
        </span>
        <span className="flex items-center gap-2">
          <span className={cn('min-w-0 flex-1 truncate text-sm', unread ? 'text-neutral-900' : 'text-neutral-500')}>{conv.last_preview || conv.posting?.question_text || ' '}</span>
          {unread && (
            <span className="grid min-w-6 shrink-0 place-items-center rounded-full bg-blue-600 px-1.5 text-sm font-semibold leading-6 text-white" aria-label={`${conv.unread} unread`}>
              {conv.unread}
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
        <div key={i} className="flex items-center gap-4 px-2 py-3">
          <Skeleton className="size-11 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/2 rounded" />
            <Skeleton className="h-3 w-4/5 rounded" />
          </div>
        </div>
      ))}
    </div>
  )
}
