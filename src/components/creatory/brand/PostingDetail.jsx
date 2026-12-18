// A posting for its brand: drafts open in the builder; once published it opens on its
// videos (Ready to pick), with the brief and settings one tab away.
import { useQuery } from '@tanstack/react-query'
import { useParams } from '@tanstack/react-router'
import { useState } from 'react'

import { api } from '@/lib/creatory/api'
import { cn } from '@/lib/utils'
import { AppPage } from '../shell'
import { Skeleton } from '../ui'
import PostingBuilder from './PostingBuilder'
import PostingVideos from './PostingVideos'

export default function PostingDetail() {
  const { postingId } = useParams({ strict: false })
  const [view, setView] = useState('videos')
  const q = useQuery({ queryKey: ['posting', postingId], queryFn: () => api.getPosting({ posting_id: postingId }) })

  if (q.isPending) {
    return (
      <AppPage title="Posting">
        <Skeleton className="h-[520px] rounded-card bg-white/70" />
      </AppPage>
    )
  }
  const posting = q.data?.posting
  // Drafts and errors: the builder shows them as before.
  if (q.isError || !posting || posting.status === 'draft') return <PostingBuilder />

  const switcher = (
    <div role="tablist" aria-label="Posting view" className="inline-flex rounded-full border border-white/80 bg-white/60 p-1">
      {[
        { value: 'videos', label: 'Videos' },
        { value: 'details', label: 'Details' },
      ].map((t) => (
        <button
          key={t.value}
          type="button"
          role="tab"
          aria-selected={view === t.value}
          onClick={() => setView(t.value)}
          className={cn('h-10 rounded-full px-5 text-[16px] font-medium transition', view === t.value ? 'bg-neutral-950 text-white' : 'text-neutral-700 hover:text-neutral-950')}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
  return view === 'videos' ? <PostingVideos posting={posting} actions={switcher} /> : <PostingBuilder actions={switcher} />
}
