// Brand Home (Phase 3 card 5), one call to get_brand_home: the next thing to do,
// real counts, postings with videos waiting, and 7-day answer plays. Anything without
// data shows an honest empty state, never a made-up number. Wallet appears in Phase 8.
// UI rules: full width, main text and visuals only, card rule (360px side column).
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowRight, CheckCircle2, Film, Megaphone, MessageCircleQuestion, Play } from 'lucide-react'
import { api } from '@/lib/creatory/api'
import { useSession } from '@/lib/creatory/session'
import { cn } from '@/lib/utils'
import { count, watchTime } from '@/lib/creatory/stats'
import { AppPage } from '../shell'
import { Button, ErrorState, Skeleton } from '../ui'
import { money, PostingRow } from './Postings'

const CARD = 'rounded-card border border-white/80 bg-white/90 p-6 shadow-sm'

const NEXT = {
  finish_setup: () => ({ title: 'Finish setting up your brand.', cta: 'Continue' }),
  add_product: () => ({ title: 'Add the product shoppers ask about.', cta: 'Add a product' }),
  add_question: () => ({ title: 'Add a question shoppers keep asking.', cta: 'Add a question' }),
  verify_questions: (a) => ({ title: `${a.count} ${a.count === 1 ? 'question is' : 'questions are'} waiting for you to check.`, cta: 'Check them' }),
  post_question: (a) => ({ title: `Post “${a.text}”`, cta: 'Post it' }),
  finish_draft: () => ({ title: 'Your draft posting is ready to publish.', cta: 'Open the draft' }),
  review_videos: (a) => ({ title: `${a.count} ${a.count === 1 ? 'video is' : 'videos are'} ready for you to pick.`, cta: 'Review videos' }),
}

export default function BrandHome() {
  const { user } = useSession()
  const brand_id = user.brand_id
  const q = useQuery({ queryKey: ['brand-home', { brand_id }], queryFn: () => api.getBrandHome({ brand_id }), enabled: !!brand_id })
  const firstName = user.name?.split(' ')[0]
  const title = firstName ? `Welcome back, ${firstName}` : 'Welcome back'

  if (q.isLoading) {
    return (
      <AppPage title={title}>
        <div className="space-y-4">
          <Skeleton className="h-40 rounded-card bg-white/70" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-32 rounded-card bg-white/70" />
            ))}
          </div>
          <Skeleton className="h-80 rounded-card bg-white/70" />
        </div>
      </AppPage>
    )
  }
  if (q.isError) {
    return (
      <AppPage title={title}>
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      </AppPage>
    )
  }

  const { next_action, counts, postings_needing_review, plays_7d, wallet } = q.data
  const tiles = [
    { icon: Film, label: 'Videos to pick', value: counts.videos_ready, to: '/brand/postings', strong: counts.videos_ready > 0 },
    { icon: Megaphone, label: 'Open postings', value: counts.postings_open, to: '/brand/postings' },
    { icon: CheckCircle2, label: 'Answers live', value: counts.answers_live, to: '/brand/postings' },
    { icon: MessageCircleQuestion, label: 'Questions to check', value: counts.questions_suggested, to: '/brand/questions' },
  ]

  return (
    <AppPage title={title}>
      <div className="space-y-4 pb-10">
        <NextAction action={next_action} />

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {tiles.map((t) => (
            <Link key={t.label} to={t.to} className={cn(CARD, 'flex items-center justify-between gap-4 transition hover:shadow-md', t.strong && 'border-[#1269C1]/30')}>
              <div>
                <p className={cn('text-[40px] font-medium leading-none tracking-tight tabular-nums', t.strong ? 'text-[#1269C1]' : 'text-neutral-950')}>{t.value}</p>
                <p className="mt-3 text-[16px] text-neutral-700">{t.label}</p>
              </div>
              <span className={cn('grid size-12 shrink-0 place-items-center rounded-thumb', t.strong ? 'bg-[#1269C1] text-white' : 'bg-neutral-900/5 text-neutral-700')}>
                <t.icon className="size-5" aria-hidden />
              </span>
            </Link>
          ))}
        </div>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
          <section className="min-w-0 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[22px] font-medium tracking-tight text-neutral-950">Videos waiting on you</h2>
              <Link to="/brand/postings" className="inline-flex items-center gap-1 text-[16px] font-medium text-[#1269C1] hover:underline">
                All postings <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
            {postings_needing_review.length ? (
              <ul className="space-y-4">
                {postings_needing_review.map((p) => (
                  <li key={p.id}>
                    <PostingRow posting={p} compact />
                  </li>
                ))}
              </ul>
            ) : (
              <div className={cn(CARD, 'grid place-items-center gap-3 py-12 text-center')}>
                <span className="grid size-12 place-items-center rounded-full bg-neutral-900/5 text-neutral-600">
                  <Film className="size-5" aria-hidden />
                </span>
                <p className="text-[20px] font-medium tracking-tight text-neutral-950">No videos waiting.</p>
              </div>
            )}
          </section>

          <aside className="space-y-4">
            <Plays days={plays_7d} />
            {wallet && (
              <section className={cn(CARD, 'space-y-3')}>
                <h2 className="text-[20px] font-medium tracking-tight text-neutral-950">Wallet</h2>
                <p className="text-[36px] font-medium leading-none tracking-tight tabular-nums">{money(wallet.available_cents)}</p>
                <p className="text-[16px] text-neutral-700">{money(wallet.reserved_cents)} reserved</p>
              </section>
            )}
          </aside>
        </div>
      </div>
    </AppPage>
  )
}

function NextAction({ action }) {
  if (!action) {
    return (
      <section className="flex items-center gap-4 rounded-card border border-white/80 bg-white/90 p-6 shadow-sm">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-700">
          <CheckCircle2 className="size-6" aria-hidden />
        </span>
        <p className="text-[22px] font-medium tracking-tight text-neutral-950">You're all caught up.</p>
      </section>
    )
  }
  const copy = (NEXT[action.kind] ?? (() => ({ title: 'Keep going.', cta: 'Open' })))(action)
  return (
    <section className="flex flex-col gap-5 rounded-card bg-[#1269C1] p-6 text-white shadow-[0_18px_40px_-18px_rgba(18,105,193,0.6)] sm:flex-row sm:items-center sm:justify-between sm:p-8">
      <p className="max-w-3xl text-[26px] font-medium leading-tight tracking-tight sm:text-[32px]">{copy.title}</p>
      <Link to={action.href} className="shrink-0">
        <Button variant="soft" size="lg" className="bg-white text-[#1269C1] hover:bg-white/90">
          {copy.cta} <ArrowRight className="size-4" aria-hidden />
        </Button>
      </Link>
    </section>
  )
}

function Plays({ days }) {
  if (!days) {
    return (
      <section className={cn(CARD, 'grid place-items-center gap-3 py-10 text-center')}>
        <span className="grid size-12 place-items-center rounded-full bg-[#1269C1]/10 text-[#1269C1]">
          <Play className="size-5" aria-hidden />
        </span>
        <p className="text-[20px] font-medium tracking-tight text-neutral-950">Plays show once an answer is live.</p>
      </section>
    )
  }
  const total = days.reduce((t, d) => t + d.plays, 0)
  const watched = days.reduce((t, d) => t + (d.watch_ms ?? 0), 0)
  const carts = days.reduce((t, d) => t + (d.add_to_cart ?? 0), 0)
  const max = Math.max(1, ...days.map((d) => d.plays))
  return (
    <section className={cn(CARD, 'space-y-5')}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[20px] font-medium tracking-tight text-neutral-950">Answer plays</h2>
        <p className="text-[32px] font-medium leading-none tracking-tight tabular-nums text-neutral-950">{total.toLocaleString()}</p>
      </div>
      <div className="flex h-36 items-end gap-2" role="img" aria-label={`Answer plays over the last 7 days: ${days.map((d) => d.plays).join(', ')}`}>
        {days.map((d, i) => (
          <div key={d.date} className="flex h-full flex-1 flex-col justify-end gap-2">
            <div className={cn('w-full rounded-t-[6px]', i === days.length - 1 ? 'bg-[#1269C1]' : 'bg-[#1269C1]/35')} style={{ height: `${Math.max(4, (d.plays / max) * 100)}%` }} title={`${d.date}: ${d.plays}`} />
            <span className="text-center text-[13px] text-neutral-600">{new Date(`${d.date}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
          </div>
        ))}
      </div>
      <dl className="grid grid-cols-2 gap-4 border-t border-neutral-900/10 pt-4">
        <div>
          <dt className="text-[17px] text-neutral-800">Watched</dt>
          <dd className="text-[24px] font-medium tracking-tight tabular-nums text-neutral-950">{watchTime(watched)}</dd>
        </div>
        <div>
          <dt className="text-[17px] text-neutral-800">Add to cart</dt>
          <dd className="text-[24px] font-medium tracking-tight tabular-nums text-neutral-950">{count(carts)}</dd>
        </div>
      </dl>
    </section>
  )
}
