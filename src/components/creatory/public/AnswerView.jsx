// Public › /answers/:id (Phase 7 card 3): one published owner answer, shareable.
// Signed out. The video, the question, who answered and the disclosure, the product
// on the brand's own site, and the other answers for that product.
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowUpRight, BadgeCheck, Play, ShieldQuestion, UserRound } from 'lucide-react'
import { useEffect } from 'react'
import { api } from '@/lib/creatory/api'
import { canReport } from '@/lib/creatory/report-block'
import { useSession } from '@/lib/creatory/session'
import { Logo } from '@/components/creatory/shell'
import { SafetyMenu } from '@/components/creatory/ReportBlock'
import { Button, EmptyState, Skeleton } from '@/components/creatory/ui'

const CARD = 'rounded-card border border-white/80 bg-white/80 shadow-[0_10px_30px_-12px_rgba(40,30,80,0.12)]'

export default function AnswerView({ answerId }) {
  const q = useQuery({ queryKey: ['answer-page', answerId], queryFn: () => api.getAnswerPage({ answer_id: answerId }), retry: false })
  const page = q.data
  useEffect(() => {
    if (page?.answer?.question_text) document.title = `${page.answer.question_text} · ${page.brand.name}`
  }, [page])

  return (
    <div className="min-h-dvh bg-[#F5F7FB]">
      <header className="flex items-center justify-between px-6 py-4">
        <Logo />
        <Link to="/marketplace" className="text-[17px] font-medium text-neutral-800 hover:text-neutral-950">Marketplace</Link>
      </header>
      <main className="space-y-4 px-6 pb-12">
        {q.isLoading && (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
            <Skeleton className="h-[70vh] rounded-card" />
            <Skeleton className="h-80 rounded-card" />
          </div>
        )}
        {q.isError && (
          <div className={CARD}>
            <EmptyState icon={ShieldQuestion} title="This answer isn't available" />
          </div>
        )}
        {page && <Answer page={page} />}
        {page?.more?.length > 0 && <More page={page} />}
      </main>
    </div>
  )
}

function Answer({ page }) {
  const { answer: a, brand, product } = page
  const { user } = useSession()
  const verified = a.label.startsWith('Verified')
  // Anyone can report a published answer, signed out too; never your own: get_answer_page's
  // answer.mine is true for its creator and its brand's team (brand.id covers a stale session).
  const reportable = canReport(user, { mine: a.mine, brand_id: brand.id })
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]" style={{ '--brand': brand.color }}>
      <section className={`${CARD} grid place-items-center bg-neutral-950 p-4`}>
        <div className="relative w-full max-w-[min(100%,calc(78vh*9/16))]">
          <video
            key={a.id}
            src={a.video_url}
            poster={a.poster_url ?? undefined}
            controls
            playsInline
            preload="metadata"
            crossOrigin={a.captions_url ? 'anonymous' : undefined}
            className="aspect-[9/16] w-full rounded-inner bg-black object-cover"
          >
            {a.captions_url && <track kind="captions" srcLang="en" label="English" src={a.captions_url} default />}
          </video>
          {a.mode === 'dev' && (
            <span className="pointer-events-none absolute left-3 top-3 rounded-thumb bg-black/65 px-3 py-1.5 text-[15px] font-semibold text-white">{a.label}</span>
          )}
        </div>
      </section>
      <aside className="flex flex-col gap-4">
        <section className={`${CARD} space-y-5 p-6`}>
          <div className="flex items-start gap-4">
            <h1 className="min-w-0 flex-1 text-[28px] font-semibold leading-tight tracking-tight text-neutral-950">{a.question_text || `A question about ${product?.title ?? brand.name}`}</h1>
            {reportable && <SafetyMenu label="Answer options" report={{ kind: 'answer', id: a.id }} className="-mr-2 -mt-1" />}
          </div>
          <p className="flex items-center gap-2 text-[17px] font-medium text-neutral-900">
            {verified && <BadgeCheck className="size-5 shrink-0" style={{ color: brand.color }} aria-hidden />}
            {a.label}
          </p>
          <div className="flex items-center gap-3">
            {a.creator_card.photo_url ? (
              <img src={a.creator_card.photo_url} alt="" className="size-12 rounded-full object-cover" />
            ) : (
              <span className="grid size-12 place-items-center rounded-full bg-neutral-100 text-neutral-500"><UserRound className="size-5" aria-hidden /></span>
            )}
            <div className="min-w-0">
              <p className="text-[19px] font-medium text-neutral-950">{a.creator_card.first_name}</p>
              {a.creator_card.fit_line && <p className="text-[17px] text-neutral-800">{a.creator_card.fit_line}</p>}
            </div>
          </div>
        </section>
        {product && (
          <section className={`${CARD} space-y-4 p-6`}>
            <div className="flex items-center gap-4">
              {product.image_url && <img src={product.image_url} alt="" className="size-16 rounded-thumb object-cover" />}
              <div className="min-w-0">
                <p className="truncate text-[19px] font-medium text-neutral-950">{product.title}</p>
                <p className="text-[17px] text-neutral-800">{brand.name}</p>
              </div>
            </div>
            {product.url && (
              <a href={product.url} target="_blank" rel="noopener noreferrer" className="block">
                <Button variant="primary" rightIcon={ArrowUpRight} className="w-full">See it on {brand.name}</Button>
              </a>
            )}
          </section>
        )}
      </aside>
    </div>
  )
}

function More({ page }) {
  return (
    <section className="space-y-4">
      <h2 className="text-[22px] font-medium tracking-tight text-neutral-950">More answers about {page.product?.title ?? page.brand.name}</h2>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {page.more.map((m) => (
          <Link key={m.id} to="/answers/$slug" params={{ slug: m.id }} className={`${CARD} group flex flex-col gap-3 p-3`}>
            <div className="relative aspect-[9/16] overflow-hidden rounded-inner bg-neutral-900">
              {m.poster_url && <img src={m.poster_url} alt="" className="absolute inset-0 size-full object-cover" loading="lazy" />}
              <span className="absolute inset-0 grid place-items-center">
                <span className="grid size-12 place-items-center rounded-full bg-white/95 shadow-lg"><Play className="ml-0.5 size-5" style={{ color: page.brand.color }} aria-hidden /></span>
              </span>
            </div>
            <p className="line-clamp-3 text-[17px] font-medium text-neutral-950">{m.question_text}</p>
          </Link>
        ))}
      </div>
    </section>
  )
}
