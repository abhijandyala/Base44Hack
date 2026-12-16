// My jobs (Phase 7 card 1): the creator's latest video on each job, from list_my_jobs.
// Active → Approved → Closed, as the same photo tiles the creator home uses.
import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { motion } from 'framer-motion'
import { Store } from 'lucide-react'
import { useState } from 'react'
import { api } from '@/lib/creatory/api'
import { useSession } from '@/lib/creatory/session'
import { AppPage } from '../shell'
import { Button, EmptyState, ErrorState, SegmentedControl, Skeleton, stagger } from '../ui'
import { JobTile } from './Home'

const TABS = [
  { value: 'active', label: 'Active' },
  { value: 'approved', label: 'Approved' },
  { value: 'closed', label: 'Closed' },
]
const EMPTY = {
  active: 'Nothing in progress',
  approved: 'No approved videos yet',
  closed: 'Nothing closed',
}

export default function Jobs() {
  const { user } = useSession()
  const [tab, setTab] = useState('active')
  const who = user.method === 'demo' ? { creator_id: user.creator_id } : {}
  const q = useInfiniteQuery({
    queryKey: ['my-jobs', user.creator_id, tab],
    queryFn: ({ pageParam }) => api.listMyJobs({ ...who, tab, ...(pageParam ? { cursor: pageParam } : {}) }),
    initialPageParam: null,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  })
  const counts = q.data?.pages[0]?.counts
  const items = q.data?.pages.flatMap((p) => p.items) ?? []

  return (
    <AppPage
      title="My jobs"
      actions={
        <Link to="/creator/marketplace" className="hidden sm:block">
          <Button variant="dark" leftIcon={Store}>
            Find jobs
          </Button>
        </Link>
      }
    >
      <SegmentedControl options={TABS.map((t) => ({ ...t, count: counts?.[t.value] }))} value={tab} onChange={setTab} className="mb-6" />
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : q.isPending ? (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="aspect-[4/5] rounded-card" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Store}
          title={EMPTY[tab]}
          action={
            <Link to="/creator/marketplace">
              <Button variant="dark">Find a job</Button>
            </Link>
          }
        />
      ) : (
        <>
          <motion.ul variants={stagger.container} initial="hidden" animate="show" className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
            {items.map((j) => (
              <motion.li key={j.submission_id} variants={stagger.item}>
                <JobTile job={j} />
              </motion.li>
            ))}
          </motion.ul>
          {q.hasNextPage && (
            <div className="mt-6 flex justify-center">
              <Button variant="outline" onClick={() => q.fetchNextPage()} loading={q.isFetchingNextPage}>
                Show more
              </Button>
            </div>
          )}
        </>
      )}
    </AppPage>
  )
}
