// Inbox data for the bell and the Inbox page.
// Real accounts read list_notifications. Demo accounts have no notification records, so their
// inbox is empty and the bell shows no count.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/creatory/api'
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
  if (!user || !real) return 0
  return q.data?.items.length ?? user.unread?.notifications ?? 0
}

export function useInbox(filter) {
  const { user } = useSession()
  const real = user && user.method !== 'demo'
  const qc = useQueryClient()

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
  return {
    items: [],
    isLoading: false,
    error: null,
    refetch: () => {},
    hasMore: false,
    loadMore: () => {},
    loadingMore: false,
    markRead: () => {},
    markAllRead: () => {},
    marking: false,
  }
}
