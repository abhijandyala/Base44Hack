// "For brands" scroll story (white theme, blue step numbers). Engine: ScrollStory.jsx.
// Mirrors the creator steps: the brand's repeated question → a real customer
// answers it on video → approved, and the question is answered on the product page.
import { ArrowRight, Check, MessageCircle, Play } from 'lucide-react'
import { cn } from '@/lib/utils'
import ScrollStory from './ScrollStory'
import { STILLS } from './stills'

const byKey = Object.fromEntries(STILLS.map((s) => [s.key, s]))
const QUESTION = 'Will a medium fit me? I’m 6’5”.'

// Shared entrance for the parts of a visual: rise + fade, staggered.
function enter(active, delay) {
  return {
    className: cn('transition-all duration-500 ease-out', active ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'),
    style: { transitionDelay: active ? `${delay}ms` : '0ms' },
  }
}

// ---------- 01: the repeated question becomes a video job ----------
function QuestionToJob({ active }) {
  const product = byKey.jacket
  return (
    <div className="flex w-full max-w-[980px] flex-col items-center gap-5 lg:flex-row lg:justify-center lg:gap-10">
      {/* The same question, again and again. */}
      <div className="relative w-full max-w-[380px] space-y-2.5 sm:space-y-3">
        {['M', 'D', 'K'].map((who, i) => {
          const e = enter(active, i * 120)
          return (
            <div key={who} className={cn('flex items-center gap-3 rounded-2xl border border-neutral-200 bg-white px-4 py-3 shadow-[0_10px_30px_-20px_rgba(16,24,40,0.35)]', e.className, i > 0 && 'max-sm:hidden')} style={e.style}>
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-neutral-100 text-[13px] font-semibold text-neutral-600">{who}</span>
              <p className="flex-1 text-[15px] text-neutral-800 sm:text-[17px]">{QUESTION}</p>
              <MessageCircle className="size-4 shrink-0 text-neutral-300" aria-hidden />
            </div>
          )
        })}
        <span {...enter(active, 420)} className={cn(enter(active, 420).className, 'absolute -right-3 -top-3 rounded-full bg-vc-800 px-3 py-1 text-[14px] font-semibold text-white shadow-lg')}>×48</span>
      </div>

      <ArrowRight className={cn('size-7 shrink-0 text-vc-700 transition-opacity duration-500 max-lg:rotate-90', active ? 'opacity-100' : 'opacity-0')} style={{ transitionDelay: active ? '480ms' : '0ms' }} aria-hidden />

      {/* …turned into one video job. */}
      <div {...enter(active, 560)} className={cn(enter(active, 560).className, 'w-full max-w-[400px] rounded-[24px] border border-vc-200 bg-white p-5 shadow-[0_24px_60px_-30px_rgba(18,107,190,0.45)] sm:p-6')}>
        <div className="flex items-center gap-4">
          <img src={product.src} alt="" className="size-16 shrink-0 rounded-2xl object-cover sm:size-20" style={{ objectPosition: product.pos || '50% 30%' }} />
          <div className="min-w-0">
            <p className="text-[18px] font-medium leading-snug text-[#232323] sm:text-[21px]">Fit check at 6’5”</p>
            <p className="mt-1 text-[15px] text-neutral-500 sm:text-[16px]">Rain jacket · 30 sec video</p>
          </div>
        </div>
        <div className="mt-5 flex items-center justify-between border-t border-neutral-100 pt-4">
          <span className="text-[22px] font-semibold text-vc-900">$30</span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-vc-800 px-4 py-2 text-[15px] font-medium text-white">
            <Check className="size-4" aria-hidden /> Posted
          </span>
        </div>
      </div>
    </div>
  )
}

// ---------- 02: real customers record the answer ----------
const ANSWERS = [
  { key: 'jacket', time: '0:28', picked: true },
  { key: 'headphones', time: '0:31' },
  { key: 'beltbag', time: '0:24' },
]

function CustomerAnswers({ active }) {
  return (
    <div className="grid w-full max-w-[720px] grid-cols-3 gap-3 sm:gap-5">
      {ANSWERS.map(({ key, time, picked }, i) => {
        const s = byKey[key]
        const e = enter(active, i * 140)
        return (
          <div key={key} className={cn('relative aspect-[9/16] overflow-hidden rounded-[20px] bg-neutral-200 shadow-[0_24px_50px_-28px_rgba(16,24,40,0.5)] sm:rounded-[26px]', picked && 'ring-4 ring-vc-700 ring-offset-4 ring-offset-white', e.className)} style={e.style}>
            <img src={s.src} alt="" className="absolute inset-0 size-full object-cover" style={{ objectPosition: s.pos || '50% 30%' }} />
            <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
            <span className="absolute right-2 top-2 grid size-8 place-items-center rounded-full bg-white/90 sm:right-3 sm:top-3 sm:size-9">
              <Play className="ml-0.5 size-3.5 fill-neutral-900 text-neutral-900 sm:size-4" aria-hidden />
            </span>
            <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-1 sm:inset-x-3 sm:bottom-3">
              <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-white p-1.5 text-[11px] font-semibold text-vc-900 sm:px-2.5 sm:py-1 sm:text-[13px]">
                <Check className="size-3 sm:size-3.5" aria-hidden /><span className="max-sm:sr-only">Owns it</span>
              </span>
              <span className="text-[12px] font-medium text-white sm:text-[13px]">{time}</span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ---------- 03: approved, and the question is answered on the product page ----------
function AnsweredOnPage({ active }) {
  const product = byKey.jacket
  return (
    <div {...enter(active, 0)} className={cn(enter(active, 0).className, 'w-full max-w-[900px] overflow-hidden rounded-[26px] border border-neutral-200 bg-white shadow-[0_30px_70px_-35px_rgba(16,24,40,0.45)]')}>
      {/* Browser bar */}
      <div className="flex items-center gap-1.5 border-b border-neutral-100 px-4 py-3">
        {[0, 1, 2].map((d) => <span key={d} className="size-2.5 rounded-full bg-neutral-200" />)}
        <span className="ml-3 h-6 flex-1 rounded-full bg-neutral-100" />
      </div>
      <div className="grid gap-5 p-5 sm:grid-cols-[0.9fr_1.1fr] sm:gap-8 sm:p-7">
        <img src={product.src} alt="" className="h-[300px] w-full rounded-2xl object-cover max-sm:hidden lg:h-[340px]" style={{ objectPosition: product.pos || '50% 30%' }} />
        <div className="flex flex-col">
          <p className="text-[24px] font-medium tracking-[-0.02em] text-[#232323] sm:text-[30px]">Rain jacket</p>
          <p className="mt-1 text-[18px] text-neutral-500">$129</p>
          <div className="mt-4 flex gap-2">
            {['S', 'M', 'L', 'XL'].map((x) => <span key={x} className={cn('rounded-lg border px-3 py-1.5 text-[14px]', x === 'M' ? 'border-neutral-900 text-neutral-900' : 'border-neutral-200 text-neutral-400')}>{x}</span>)}
          </div>
          {/* The answered question, with the approved owner video. */}
          <div className={cn('mt-6 rounded-2xl border border-vc-200 bg-vc-50/60 p-3 transition-all duration-500 sm:p-4', active ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0')} style={{ transitionDelay: active ? '350ms' : '0ms' }}>
            <div className="flex items-center justify-between gap-3">
              <p className="text-[15px] font-medium text-neutral-800 sm:text-[16px]">{QUESTION}</p>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-vc-800 px-3 py-1.5 text-[13px] font-medium text-white sm:text-[14px]">
                <Check className="size-3.5" aria-hidden /> Answered
              </span>
            </div>
            <div className="mt-3 flex items-center gap-3">
              <div className="relative h-24 w-[54px] shrink-0 overflow-hidden rounded-xl sm:h-28 sm:w-[63px]">
                <img src={product.src} alt="" className="size-full object-cover" style={{ objectPosition: product.pos || '50% 30%' }} />
                <span className="absolute inset-0 grid place-items-center bg-black/15">
                  <Play className="size-5 fill-white text-white" aria-hidden />
                </span>
              </div>
              <p className="text-[15px] leading-snug text-neutral-700 sm:text-[16px]">“I’m 6’5” and the medium fits, sleeves included.”</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ---------- Steps ----------
const STEPS = [
  { n: '01', title: 'Get your most-asked question filmed.', seed: 13, Visual: QuestionToJob },
  { n: '02', title: 'Real customers record the answer.', seed: 23, Visual: CustomerAnswers },
  { n: '03', title: 'Approve it. Question answered.', seed: 37, Visual: AnsweredOnPage },
]

export default function BrandSlides() {
  return <ScrollStory id="brands" title="For brands." steps={STEPS} theme="white" />
}
