import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, Check, Package, X } from 'lucide-react'

import { useSession } from '@/lib/creatory/session'
import { api } from '@/lib/creatory/api'
import { cn } from '@/lib/utils'
import { dollars } from '../public/Jobs'
import { ErrorState, Skeleton } from '../ui'
import { VideoPreview } from '../VideoPreview'
import { ApplyWithVideo } from './ApplyWithVideo'

const CARD = 'rounded-card border border-white/80 bg-white/90 shadow-sm'
const STATUS = {
  uploading: 'Upload not finished',
  processing: 'Pending',
  checking: 'Pending',
  ready: 'With the brand',
  changes_requested: 'Change requested',
  approved: 'Approved',
  declined: 'Not picked this time',
  not_picked: 'Not picked this time',
  failed_check: "Didn't pass the check",
  withdrawn: 'Withdrawn',
  upload_expired: 'Upload expired',
}
const shortDate = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '')

export function workspaceQuery(postingId, user) {
  return {
    queryKey: ['job-workspace', postingId, user?.creator_id ?? null],
    queryFn: () => api.getJobWorkspace({ posting_id: postingId, ...(user?.method === 'demo' ? { creator_id: user.creator_id } : {}) }),
    retry: (n, err) => !['not_found', 'invalid_input', 'unauthorized', 'forbidden'].includes(err?.code) && n < 2,
  }
}

// The creator's workspace for one job (Phase 5 card 5): the brief and shot list, every
// take they sent with its status and their own video, and other open questions about
// the same product. `data` is get_job_workspace's answer.
export default function Workspace({ data }) {
  const { posting: p, product, viewer, my_submissions: takes, other_open_questions_for_product: others } = data
  const brief = [
    { title: 'What the video must show', items: p.brief.requirements },
    { title: '20-second shot list', items: p.brief.shot_list },
    { title: 'Avoid', items: p.brief.avoid },
  ].filter((b) => b.items.length)

  return (
    <div className="space-y-4 px-5 pb-16 pt-8 sm:px-8 lg:px-12">
      <Link to="/creator" className="inline-flex items-center gap-2 text-[16px] font-medium text-neutral-700 hover:text-neutral-950">
        <ArrowLeft className="size-4" aria-hidden /> Home
      </Link>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <section className={cn(CARD, 'grid gap-6 p-6 md:grid-cols-[200px_minmax(0,1fr)]')}>
            {product?.image_url ? (
              <img src={product.image_url} alt="" className="aspect-square w-full rounded-inner bg-neutral-50 object-cover" />
            ) : (
              <span className="grid aspect-square w-full place-items-center rounded-inner bg-neutral-100 text-neutral-400">
                <Package className="size-12" aria-hidden />
              </span>
            )}
            <div className="space-y-4">
              <div className="flex items-center gap-3 text-[16px] text-neutral-700">
                {p.brand.logo_url && <img src={p.brand.logo_url} alt="" className="size-8 rounded-full object-cover" />}
                <span>{p.brand.name}</span>
              </div>
              <h1 className="text-[30px] font-medium leading-tight tracking-tight text-neutral-950 sm:text-[36px]">“{p.question_text}”</h1>
              {product?.title && <p className="text-[18px] text-neutral-800">{product.title}</p>}
            </div>
          </section>

          <section className={cn(CARD, 'space-y-4 p-6')}>
            <h2 className="text-[20px] font-medium tracking-tight text-neutral-950">Your videos</h2>
            {takes.length === 0 ? (
              <p className="text-[17px] text-neutral-800">You haven't sent a video for this job yet.</p>
            ) : (
              <ul className="space-y-4">
                {takes.map((t) => (
                  <li key={t.id} className={cn('grid gap-4 rounded-inner bg-neutral-50 p-4', t.playback && 'sm:grid-cols-[160px_minmax(0,1fr)]')}>
                    {t.playback && <VideoPreview playback={t.playback} />}
                    <div className="space-y-2">
                      <p className="text-[20px] font-medium tracking-tight text-neutral-950">Take {t.take}</p>
                      <p className={cn('text-[17px] font-medium', t.status === 'failed_check' ? 'text-amber-800' : 'text-[#1269C1]')}>{STATUS[t.status] ?? t.status}</p>
                      {t.sent_at && <p className="text-[17px] text-neutral-800">Sent {shortDate(t.sent_at)}</p>}
                      {(t.problems ?? []).map((line) => (
                        <p key={line} className="text-[17px] text-neutral-800">{line}</p>
                      ))}
                      {t.change_note && <p className="text-[17px] text-neutral-800">“{t.change_note}”</p>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {brief.map((b) => (
            <section key={b.title} className={cn(CARD, 'space-y-4 p-6')}>
              <h2 className="text-[20px] font-medium tracking-tight text-neutral-950">{b.title}</h2>
              <ul className="space-y-3">
                {b.items.map((item, i) => (
                  <li key={i} className="flex gap-3 text-[17px] leading-relaxed text-neutral-800">
                    <span className={cn('mt-1 grid size-6 shrink-0 place-items-center rounded-full', b.title === 'Avoid' ? 'bg-neutral-900/5 text-neutral-600' : 'bg-[#1269C1]/10 text-[#1269C1]')}>
                      {b.title === 'Avoid' ? <X className="size-3.5" aria-hidden /> : <Check className="size-3.5" aria-hidden />}
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <section className={cn(CARD, 'space-y-5 p-6')}>
            <p className="text-[44px] font-medium leading-none tracking-tight text-neutral-950">{dollars(p.price_cents)}</p>
            <p className="text-[17px] text-neutral-800">Closes {shortDate(p.deadline_at)}</p>
            {viewer.owns_item || viewer.my_submission ? (
              <ApplyWithVideo viewer={viewer} posting={p} />
            ) : (
              <Link to="/creator/marketplace/$campaignId" params={{ campaignId: p.id }} className="block text-[17px] font-medium text-[#1269C1]">
                See who can answer
              </Link>
            )}
          </section>
          {others.length > 0 && (
            <section className={cn(CARD, 'space-y-4 p-6')}>
              <h2 className="text-[20px] font-medium tracking-tight text-neutral-950">More questions about this product</h2>
              <ul className="space-y-3">
                {others.map((o) => (
                  <li key={o.id}>
                    <Link to="/creator/marketplace/$campaignId" params={{ campaignId: o.id }} className="flex items-start justify-between gap-4 rounded-inner bg-neutral-50 p-4 transition hover:bg-neutral-100">
                      <span className="text-[17px] text-neutral-900">“{o.question_text}”</span>
                      <span className="text-[17px] font-medium text-neutral-950">{dollars(o.price_cents)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  )
}

export function WorkspaceLoading() {
  return (
    <div className="grid gap-4 px-5 pb-16 pt-8 sm:px-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:px-12">
      <Skeleton className="h-[520px] rounded-card bg-white/70" />
      <Skeleton className="h-80 rounded-card bg-white/70" />
    </div>
  )
}

export function WorkspaceError({ error, onRetry }) {
  return (
    <div className="px-5 pb-16 pt-8 sm:px-8 lg:px-12">
      <ErrorState error={error} onRetry={onRetry} />
    </div>
  )
}

export function useWorkspace(postingId) {
  const { user } = useSession()
  return useQuery(workspaceQuery(postingId, user))
}
