// The inbox, in both dashboards: one full-width list, newest first.
// Unread rows carry a blue dot; opening a row marks it read and goes to its page.
import { useNavigate } from '@tanstack/react-router'
import { Bell, CheckCheck } from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/lib/utils'
import { timeAgo } from '@/lib/creatory/format'
import { AppPage } from '../shell'
import { Button, Card, Chip, EmptyState, ErrorState, Spinner } from '../ui'
import { useInbox } from './useInbox'

export default function InboxPage() {
  const [filter, setFilter] = useState('all')
  const inbox = useInbox(filter)
  const navigate = useNavigate()
  const unread = inbox.items.filter((n) => !n.read_at)

  const open = (n) => {
    if (!n.read_at) inbox.markRead([n.id])
    if (n.link) navigate({ to: n.link })
  }

  return (
    <AppPage
      title="Inbox"
      actions={
        <Button variant="outline" leftIcon={CheckCheck} onClick={inbox.markAllRead} disabled={unread.length === 0 || inbox.marking}>
          Mark all read
        </Button>
      }
    >
      <div className="mb-4 flex gap-2" role="group" aria-label="Show">
        <Chip selected={filter === 'all'} onClick={() => setFilter('all')}>All</Chip>
        <Chip selected={filter === 'unread'} onClick={() => setFilter('unread')}>Unread</Chip>
      </div>
      {inbox.error ? (
        <ErrorState error={inbox.error} onRetry={inbox.refetch} />
      ) : inbox.isLoading ? (
        <div className="grid place-items-center py-20"><Spinner className="size-6" /></div>
      ) : inbox.items.length === 0 ? (
        <Card className="p-6">
          <EmptyState icon={Bell} title={filter === 'unread' ? "You're all caught up" : 'Nothing here yet'} />
        </Card>
      ) : (
        <Card as="ul" className="divide-y divide-neutral-900/5 p-2">
          {inbox.items.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => open(n)}
                className="flex w-full items-start gap-4 rounded-inner px-4 py-4 text-left transition hover:bg-neutral-900/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1269C1]/40"
              >
                <span className={cn('mt-2 size-2.5 shrink-0 rounded-full', n.read_at ? 'bg-transparent' : 'bg-[#1269C1]')} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className={cn('block text-[17px] leading-snug', n.read_at ? 'text-neutral-600' : 'font-medium text-neutral-950')}>
                    {n.title}
                    {!n.read_at && <span className="sr-only"> (unread)</span>}
                  </span>
                  {n.body && <span className="mt-1 block text-[15px] leading-relaxed text-neutral-500">{n.body}</span>}
                </span>
                <span className="shrink-0 text-[15px] text-neutral-500">{timeAgo(n.created_date)}</span>
              </button>
            </li>
          ))}
        </Card>
      )}
      {inbox.hasMore && (
        <div className="mt-4 flex justify-center">
          <Button variant="outline" onClick={inbox.loadMore} loading={inbox.loadingMore}>Load more</Button>
        </div>
      )}
    </AppPage>
  )
}
