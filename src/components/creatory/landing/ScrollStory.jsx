// Shared scroll story: one full-screen stage pinned under the nav.
// Scrolling rolls the headings up through a window at the top, while the visual
// and the background crossfade to the next step. No card swapping.
// Used by "For creators" (blue theme) and "For brands" (white theme, blue numbers).
// Main text + visuals only (see the no-small-text rule).
import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { PixelBubbles, usePrefersReducedMotion } from './ui'

const NAV = 68 // the sticky nav's height: the stage pins right under it

const clamp01 = (x) => Math.max(0, Math.min(1, x))
const smooth = (x) => x * x * (3 - 2 * x)

// Scroll position → t in [0, steps-1]. Each step holds still for most of its
// scroll distance, then eases into the next, so changes feel deliberate.
function easedStep(raw, count) {
  const span = raw * (count - 1)
  const seg = Math.min(Math.floor(span), count - 2)
  const frac = span - seg
  return seg + smooth(clamp01((frac - 0.3) / 0.4))
}

const WASH_MASK = 'radial-gradient(ellipse 80% 70% at 50% 80%, #000 15%, transparent 72%)'

function Background({ theme, step }) {
  if (theme === 'blue') {
    return (
      <div className="absolute inset-0 bg-vc-800">
        {step.video
          ? <video src={step.video} autoPlay muted loop playsInline className="absolute inset-0 size-full object-cover" />
          : <PixelBubbles block={9} balls={7} seed={step.seed} speed={0.5} />}
        <div className="absolute inset-0 bg-vc-950/15" />
      </div>
    )
  }
  // White theme: plain white with a faint pixel-blue wash low on the slide.
  return (
    <div className="absolute inset-0 bg-white">
      <div className="absolute inset-0 opacity-[0.1]" style={{ maskImage: WASH_MASK, WebkitMaskImage: WASH_MASK }}>
        <PixelBubbles block={10} balls={5} seed={step.seed} speed={0.5} />
      </div>
    </div>
  )
}

function Heading({ theme, step }) {
  const blue = theme === 'blue'
  return (
    <div className="relative flex h-full flex-col items-center justify-center px-6 text-center">
      {/* Soft glow behind the words so they always read over the background. */}
      <div
        className="pointer-events-none absolute inset-x-[8%] inset-y-0 -z-10 blur-2xl"
        style={{ background: blue ? 'radial-gradient(closest-side, rgba(14,85,154,0.6), rgba(14,85,154,0))' : 'radial-gradient(closest-side, rgba(255,255,255,0.95), rgba(255,255,255,0))' }}
        aria-hidden
      />
      <span
        className={cn(
          'grid size-11 place-items-center rounded-full text-[15px] font-semibold',
          blue ? 'bg-white/15 text-white ring-1 ring-white/30' : 'bg-gradient-to-b from-vc-700 to-vc-900 text-white shadow-[0_8px_20px_-8px_rgba(18,107,190,0.7)]',
        )}
        aria-hidden
      >
        {step.n}
      </span>
      <h3 className={cn('mt-5 text-balance text-[40px] font-medium leading-[1.02] tracking-[-0.04em] sm:text-[64px] lg:text-[84px]', blue ? 'text-white' : 'text-[#232323]')}>{step.title}</h3>
    </div>
  )
}

/**
 * steps: [{ n, title, seed, Visual, overlay?, video? }]
 * - Visual gets { active, theme }.
 * - overlay: true draws the Visual over the whole stage (e.g. a play button on a video background).
 */
export default function ScrollStory({ id, title, steps, theme = 'blue' }) {
  const trackRef = useRef(null)
  const [t, setT] = useState(0)
  const reduced = usePrefersReducedMotion()

  useEffect(() => {
    let raf = 0
    const update = () => {
      raf = 0
      const el = trackRef.current
      if (!el) return
      const r = el.getBoundingClientRect()
      const total = r.height - (window.innerHeight - NAV)
      const raw = clamp01((NAV - r.top) / Math.max(1, total))
      const next = easedStep(raw, steps.length)
      // Reduced motion: jump between steps instead of rolling and fading.
      setT(reduced ? Math.round(next) : next)
    }
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update) }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [reduced, steps.length])

  const active = Math.round(t)
  const fade = (i, k) => clamp01(1 - Math.abs(t - i) * k)

  return (
    <section id={id} className="scroll-mt-16 pt-16 sm:pt-24">
      <h2 className="mb-12 px-5 text-center text-[44px] font-medium leading-[1.02] tracking-[-0.04em] text-[#232323] sm:text-[72px]">{title}</h2>
      {/* Tall track: its scroll distance drives the stage. */}
      <div ref={trackRef} className="relative" style={{ height: `${steps.length * 100}svh` }}>
        <div className="sticky overflow-hidden" style={{ top: NAV, height: `calc(100svh - ${NAV}px)` }}>
          {/* Backgrounds crossfade. */}
          {steps.map((step, i) => (
            <div key={step.n} className="absolute inset-0" style={{ opacity: fade(i, 1) }} aria-hidden>
              <Background theme={theme} step={step} />
            </div>
          ))}

          {/* Full-stage overlays (e.g. the play button on step 1's video). */}
          {steps.map(({ n, Visual, overlay, video }, i) => overlay && (
            <div key={n} className="absolute inset-0 top-[18%]" style={{ opacity: fade(i, 1.6) }} aria-hidden>
              <Visual active={active === i} theme={theme} hasVideo={Boolean(video)} />
            </div>
          ))}

          <div className="relative flex h-full flex-col">
            {/* Heading window: the titles roll upward through it as you scroll. */}
            <div
              className="relative h-[42%] shrink-0 overflow-hidden sm:h-[40%]"
              style={{ maskImage: 'linear-gradient(to bottom, transparent, #000 18%, #000 82%, transparent)', WebkitMaskImage: 'linear-gradient(to bottom, transparent, #000 18%, #000 82%, transparent)' }}
            >
              <div className="absolute inset-0" style={{ transform: `translateY(${-t * 100}%)` }}>
                {steps.map((step, i) => (
                  <div key={step.n} className="absolute inset-x-0 h-full" style={{ top: `${i * 100}%`, opacity: fade(i, 1.2) }} aria-hidden={active !== i}>
                    <Heading theme={theme} step={step} />
                  </div>
                ))}
              </div>
            </div>

            {/* Visuals crossfade in place, with a small rise. */}
            <div className="relative min-h-0 flex-1">
              {steps.map(({ n, Visual, overlay }, i) => {
                if (overlay) return null
                const d = t - i
                const o = fade(i, 1.6)
                return (
                  <div
                    key={n}
                    className="absolute inset-0 flex items-center justify-center px-5 pb-8 sm:px-10 sm:pb-12"
                    style={{ opacity: o, transform: `translateY(${d * -28}px) scale(${0.97 + 0.03 * o})`, pointerEvents: active === i ? 'auto' : 'none', visibility: o === 0 ? 'hidden' : 'visible' }}
                    aria-hidden={active !== i}
                  >
                    <Visual active={active === i} theme={theme} />
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
