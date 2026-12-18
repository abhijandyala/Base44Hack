// "For creators" scroll story (blue theme). Engine: ScrollStory.jsx.
import { Check, Play } from 'lucide-react'
import { cn } from '@/lib/utils'
import ScrollStory from './ScrollStory'
import { STILLS } from './stills'

const byKey = Object.fromEntries(STILLS.map((s) => [s.key, s]))

// ---------- Visuals ----------
// Step 1's visual sits over the full-screen video background: a play button and,
// until the real video exists, construction tape across the whole slide.
function VideoOverlay({ hasVideo }) {
  return (
    <div className="pointer-events-none absolute inset-0">
      <div className="absolute inset-0 grid place-items-center">
        <span className="grid size-24 place-items-center rounded-full bg-white/95 shadow-xl sm:size-28">
          <Play className="ml-1.5 size-10 fill-vc-800 text-vc-800 sm:size-12" aria-hidden />
        </span>
      </div>
      {!hasVideo && (
        <div
          className="absolute -left-[5%] bottom-[14%] w-[110%] -rotate-[4deg] overflow-hidden whitespace-nowrap py-3 text-center text-[14px] font-semibold uppercase tracking-[0.22em] text-vc-950 shadow-lg sm:text-[18px]"
          style={{ backgroundImage: 'repeating-linear-gradient(135deg, #fff 0 22px, #E3F2FB 22px 44px)' }}
        >
          Video coming soon · Video coming soon · Video coming soon · Video coming soon · Video coming soon
        </div>
      )}
    </div>
  )
}

const TASKS = [
  { key: 'sneakers', match: true },
  { key: 'camerabag', match: true },
  { key: 'dogfeeder', match: false },
]

function TaskMatch({ active }) {
  return (
    <div className="w-full max-w-[760px] space-y-4">
      {TASKS.map(({ key, match }, i) => {
        const s = byKey[key]
        return (
          <div
            key={key}
            className={cn(
              'flex items-center gap-4 rounded-[22px] border bg-white p-3 pr-4 shadow-[0_16px_40px_-22px_rgba(16,24,40,0.3)] transition-all duration-500 sm:gap-5 sm:p-4 sm:pr-6',
              match ? 'border-vc-300' : 'border-neutral-200 grayscale',
              active ? 'translate-y-0' : 'translate-y-4',
              match ? (active ? 'opacity-100' : 'opacity-0') : (active ? 'opacity-45' : 'opacity-0'),
            )}
            style={{ transitionDelay: `${active ? i * 140 : 0}ms` }}
          >
            <img src={s.src} alt="" className="size-16 shrink-0 rounded-2xl object-cover sm:size-24" style={{ objectPosition: s.pos || '50% 30%' }} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[17px] font-medium text-[#232323] sm:text-[24px]">{s.item}: {s.job.toLowerCase()}</p>
              <p className="mt-0.5 text-[17px] font-semibold text-vc-900 sm:text-[22px]">${s.pay}</p>
            </div>
            {match ? (
              <span className="inline-flex shrink-0 items-center gap-2 rounded-full bg-vc-800 p-2 text-[16px] font-medium text-white sm:px-4">
                <Check className="size-4" aria-hidden /><span className="max-sm:sr-only">You own this</span>
              </span>
            ) : (
              <span className="shrink-0 rounded-full bg-neutral-100 px-4 py-2 text-[16px] text-neutral-500 max-sm:hidden">Not yours</span>
            )}
          </div>
        )
      })}
    </div>
  )
}

function RecordPhone({ active }) {
  const s = byKey.sneakers
  return (
    <div className="relative aspect-[9/19] h-full max-h-[640px]">
      <div className="relative size-full overflow-hidden rounded-[44px] border-[8px] border-[#1d1d1f] bg-black shadow-[0_50px_90px_-30px_rgba(14,85,154,0.6)]">
        <img src={s.src} alt="" className="absolute inset-0 size-full object-cover" style={{ objectPosition: s.pos || '50% 30%' }} />
        <div className="absolute inset-x-0 top-4 flex justify-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1 text-[14px] font-medium text-white backdrop-blur">
            <span className="size-2 animate-pulse rounded-full bg-red-500" /> 0:24
          </span>
        </div>
        <div className="absolute inset-x-6 bottom-[96px] h-1.5 overflow-hidden rounded-full bg-white/30">
          <div className="h-full rounded-full bg-white transition-[width] [transition-duration:1600ms] ease-out" style={{ width: active ? '80%' : '8%' }} />
        </div>
        <div className="absolute inset-x-0 bottom-6 flex justify-center">
          <span className="grid size-[68px] place-items-center rounded-full border-4 border-white/90">
            <span className="size-7 rounded-lg bg-red-500" />
          </span>
        </div>
      </div>
      <span
        className={cn(
          'absolute left-1/2 top-[46%] inline-flex -translate-x-1/2 sm:left-[78%] sm:top-[30%] sm:translate-x-0 items-center gap-2 whitespace-nowrap rounded-full bg-white px-5 py-3 text-[17px] font-semibold text-vc-900 shadow-xl transition-all duration-500 sm:text-[20px]',
          active ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0',
        )}
        style={{ transitionDelay: active ? '900ms' : '0ms' }}
      >
        <Check className="size-5" aria-hidden /> Approved · ${s.pay}
      </span>
    </div>
  )
}

// ---------- Steps ----------
const STEPS = [
  // Step 1: set video to the clip's URL when it's ready; it plays full screen behind the heading.
  { n: '01', title: 'Take something lying around.', seed: 31, video: null, overlay: true, Visual: VideoOverlay },
  { n: '02', title: 'Find a task you qualify for.', seed: 47, Visual: TaskMatch },
  { n: '03', title: 'Record a video. You’re done.', seed: 59, Visual: RecordPhone },
]

export default function CreatorSlides() {
  return <ScrollStory id="creators" title="For creators." steps={STEPS} theme="blue" />
}
