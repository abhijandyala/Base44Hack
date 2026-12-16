// Inbox data for the bell and the Inbox page.
// Real accounts read list_notifications; demo accounts (localhost demo mode) get a
// few sample rows kept in memory so the screens can be seen filled in.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '@/lib/creatory/api'
import { DEMO_NOTIFICATIONS } from '@/lib/creatory/demo-accounts'
import { useSession } from '@/lib/creatory/session'

const KEY = ['notifications']

export function useUnreadCount() {
  const { user } = useSession()
  const real = user && user.method !== 'demo'
  const q = useQuery({
    queryKey: [...KEY, 'unread'],
    queryFn: () => api.listNotifications({ unread_only: true, limit: 50 }),
    enabled: !!real,
    refetchInterval: 60_000,
  })
  if (!user) return 0
  if (!real) return demoState.items(user.role).filter((n) => !n.read_at).length
  return q.data?.items.length ?? user.unread?.notifications ?? 0
}

export function useInbox(filter) {
  const { user } = useSession()
  const real = user && user.method !== 'demo'
  const qc = useQueryClient()
  const [, bump] = useState(0)

  const list = useInfiniteQuery({
    queryKey: [...KEY, 'list', filter],
    queryFn: ({ pageParam }) => api.listNotifications({ unread_only: filter === 'unread', cursor: pageParam ?? undefined, limit: 20 }),
    initialPageParam: null,
    getNextPageParam: (last) => last.next_cursor,
    enabled: !!real,
  })
  const mark = useMutation({
    mutationFn: (payload) => api.markNotificationsRead(payload),
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  })

  if (!user || real) {
    return {
      items: list.data?.pages.flatMap((p) => p.items) ?? [],
      isLoading: list.isLoading,
      error: list.error,
      refetch: list.refetch,
      hasMore: !!list.hasNextPage,
      loadMore: () => list.fetchNextPage(),
      loadingMore: list.isFetchingNextPage,
      markRead: (ids) => mark.mutate({ ids }),
      markAllRead: () => mark.mutate({ all: true }),
      marking: mark.isPending,
    }
  }
  const items = demoState.items(user.role).filter((n) => filter !== 'unread' || !n.read_at)
  return {
    items,
    isLoading: false,
    error: null,
    refetch: () => {},
    hasMore: false,
    loadMore: () => {},
    loadingMore: false,
    markRead: (ids) => { demoState.mark(user.role, ids); bump((n) => n + 1) },
    markAllRead: () => { demoState.mark(user.role, null); bump((n) => n + 1) },
    marking: false,
  }
}

// Demo rows live in memory for the page session, so marking read sticks until reload.
const demoState = {
  rows: null,
  items(role) {
    if (!this.rows) this.rows = Object.fromEntries(Object.entries(DEMO_NOTIFICATIONS).map(([r, list]) => [r, list.map((n) => ({ ...n }))]))
    return this.rows[role] ?? []
  },
  mark(role, ids) {
    const now = new Date().toISOString()
    for (const n of this.items(role)) if (!ids || ids.includes(n.id)) n.read_at ??= now
  },
}
