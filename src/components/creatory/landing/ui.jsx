// Landing UI foundation: the blue pixel-bubble overlay ("vcolor") and the
// small building blocks every landing section uses. See docs/design/landing-spec.md.
import { useEffect, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'

// ---------- Colour ----------
// Flat bands, dark to light, measured from the reference video.
export const VC_BANDS = ['#126BBE', '#1A76CA', '#2B86D0', '#429DD9', '#4AA6DD', '#4FAEE1', '#69BCE8']
const BAND_RGB = VC_BANDS.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)))
const THRESHOLDS = [0.55, 0.85, 1.15, 1.5, 1.95, 2.6] // field strength where each band starts

export function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(mq.matches)
    const on = (e) => setReduced(e.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return reduced
}

function makeBalls(seed, count) {
  // Deterministic per seed so every instance looks different but stable.
  let s = seed * 9301 + 49297
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280)
  return Array.from({ length: count }, () => ({
    x: rnd(), y: rnd(),
    ax: 0.18 + rnd() * 0.25, ay: 0.14 + rnd() * 0.22,
    fx: 0.035 + rnd() * 0.05, fy: 0.03 + rnd() * 0.05,
    px: rnd() * Math.PI * 2, py: rnd() * Math.PI * 2,
    r: 0.22 + rnd() * 0.22,
  }))
}

/**
 * Slowly morphing metaballs, posterised into the blue bands and drawn in
 * square blocks. Fills its parent (position it absolutely).
 * block: block size in CSS px. speed: 1 = reference pace. Pauses offscreen
 * and draws one still frame under prefers-reduced-motion.
 * mode "waves": overlapping sine waves stretched so every band shows,
 * spread evenly across the element (used for small, wide things like buttons).
 * scale: wave feature size in CSS px (waves mode only).
 */
export function PixelBubbles({ className, block = 7, speed = 1, balls = 6, seed = 1, mode = 'blobs', scale = 20, style }) {
  const ref = useRef(null)
  const speedRef = useRef(speed)
  speedRef.current = speed
  const reduced = usePrefersReducedMotion()

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const field = makeBalls(seed, balls)
    let w = 0, h = 0, img = null
    let raf = 0, visible = true, t = seed * 13, last = performance.now(), lastDraw = 0

    const resize = () => {
      const r = canvas.getBoundingClientRect()
      w = Math.max(2, Math.ceil(r.width / block))
      h = Math.max(2, Math.ceil(r.height / block))
      canvas.width = w
      canvas.height = h
      img = ctx.createImageData(w, h)
    }

    const drawWaves = () => {
      const d = img.data
      const k = block / scale // CSS px per block / feature size
      const ph = seed * 1.7
      for (let j = 0; j < h; j++) {
        const y = j * k
        for (let i = 0; i < w; i++) {
          const x = i * k
          let f = Math.sin(x + y * 0.6 + t * 0.9 + ph)
            + Math.sin(x * 0.55 - y * 1.15 + t * 0.7 + 1.7 + ph)
            + 0.7 * Math.sin(x * 1.7 + y * 1.3 - t * 1.1 + 0.4)
          f = 0.5 + 0.5 * Math.max(-1, Math.min(1, (f / 2.7) * 1.55))
          const c = BAND_RGB[Math.min(6, Math.max(0, Math.floor(f * 7)))]
          const o = (j * w + i) * 4
          d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255
        }
      }
      ctx.putImageData(img, 0, 0)
    }

    const draw = () => {
      if (!img) return
      if (mode === 'waves') return drawWaves()
      const d = img.data
      const aspect = w / h
      const pts = field.map((b) => ({
        x: (b.x + Math.sin(t * b.fx + b.px) * b.ax) * aspect,
        y: b.y + Math.cos(t * b.fy + b.py) * b.ay,
        r2: b.r * b.r,
      }))
      for (let j = 0; j < h; j++) {
        const y = (j + 0.5) / h
        for (let i = 0; i < w; i++) {
          const x = ((i + 0.5) / w) * aspect
          let f = 0
          for (let k = 0; k < pts.length; k++) {
            const dx = x - pts[k].x, dy = y - pts[k].y
            f += pts[k].r2 / (dx * dx + dy * dy + 0.0004)
          }
          let band = 0
          while (band < THRESHOLDS.length && f > THRESHOLDS[band]) band++
          const c = BAND_RGB[band]
          const o = (j * w + i) * 4
          d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255
        }
      }
      ctx.putImageData(img, 0, 0)
    }

    const loop = (now) => {
      raf = requestAnimationFrame(loop)
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      t += dt * speedRef.current
      if (now - lastDraw < 1000 / 30) return // 30 fps is plenty for this pace
      lastDraw = now
      draw()
    }

    resize()
    draw()
    const ro = new ResizeObserver(() => { resize(); draw() })
    ro.observe(canvas)
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
      cancelAnimationFrame(raf)
      if (visible && !reduced) { last = performance.now(); raf = requestAnimationFrame(loop) }
    })
    io.observe(canvas)
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect() }
  }, [block, balls, seed, reduced, mode, scale])

  return (
    <canvas
      ref={ref}
      aria-hidden
      className={cn('pointer-events-none absolute inset-0 h-full w-full', className)}
      style={{ imageRendering: 'pixelated', ...style }}
    />
  )
}

// ---------- Buttons ----------
const pill = 'group relative inline-flex select-none items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-full font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vc-500 focus-visible:ring-offset-2'
const sizes = { sm: 'h-9 px-4 text-[13px]', md: 'h-11 px-5 text-[15px]', lg: 'h-[52px] px-7 text-base' }

function Arrow() {
  return <ArrowRight className="relative size-4 transition-transform duration-200 group-hover:translate-x-[3px]" aria-hidden />
}

function Wrap({ to, search, href, onClick, type, className, children, ...rest }) {
  if (to) return <Link to={to} search={search} className={className} {...rest}>{children}</Link>
  if (href) return <a href={href} className={className} {...rest}>{children}</a>
  return <button type={type ?? 'button'} onClick={onClick} className={className} {...rest}>{children}</button>
}

/** Primary action: filled with the live pixel bubbles. */
export function BlueButton({ children, size = 'md', arrow = true, className, ...props }) {
  const [hover, setHover] = useState(false)
  return (
    <Wrap
      {...props}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      className={cn(pill, sizes[size], 'bg-vc-800 text-white shadow-[0_10px_24px_-10px_rgba(18,107,190,0.75),inset_0_1px_0_rgba(255,255,255,0.35)] hover:-translate-y-px', className)}
    >
      <PixelBubbles mode="waves" block={4} scale={18} seed={7} speed={hover ? 2.6 : 1} />
      <span className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-b from-white/15 to-transparent" aria-hidden />
      <span className="relative [text-shadow:0_1px_2px_rgba(14,85,154,0.5)]">{children}</span>
      {arrow && <Arrow />}
    </Wrap>
  )
}

/** Secondary action: white pill with a hairline border that turns blue. */
export function GhostButton({ children, size = 'md', arrow = false, className, ...props }) {
  return (
    <Wrap {...props} className={cn(pill, sizes[size], 'border border-[#D6E6F5] bg-white text-neutral-900 shadow-[0_1px_2px_rgba(16,24,40,0.05)] hover:border-vc-700', className)}>
      <span className="relative">{children}</span>
      {arrow && <Arrow />}
    </Wrap>
  )
}

// ---------- Type ----------
export function Eyebrow({ children, className, dash = true }) {
  return (
    <p className={cn('inline-flex items-center gap-2 text-[13px] font-medium text-neutral-500', className)}>
      {dash && <span className="h-px w-5 bg-vc-700" aria-hidden />}
      {children}
    </p>
  )
}

/** Sideshift's section header: eyebrow, centred two-line H2, one grey line. */
// Rule: headings only. No eyebrow labels, subtitles or small print under them.
export function SectionHeader({ title, className }) {
  return (
    <Reveal className={cn('mx-auto mb-14 max-w-4xl text-center', className)}>
      <h2 className="text-balance text-[34px] font-medium leading-[1.08] tracking-[-0.03em] text-[#232323] sm:text-[48px]">{title}</h2>
    </Reveal>
  )
}

export function Section({ id, children, className }) {
  return (
    <section id={id} className={cn('scroll-mt-24 px-5 py-20 sm:px-8 sm:py-28 lg:px-12', className)}>
      <div className="w-full">{children}</div>
    </section>
  )
}

// ---------- Surfaces ----------
export function Card({ children, className }) {
  return (
    <div className={cn('relative overflow-hidden rounded-[20px] border border-[#ECECEC] bg-gradient-to-b from-white to-[#F6F6F6] shadow-[0_1px_2px_rgba(16,24,40,0.04)]', className)}>
      {children}
    </div>
  )
}

/** Small glassy UI piece used inside illustrations. */
export function Glass({ children, className, tilt = 0 }) {
  return (
    <div
      className={cn('rounded-2xl border border-[#E6E6E6] bg-white/95 shadow-[0_12px_30px_-14px_rgba(16,24,40,0.25)]', className)}
      style={tilt ? { transform: `rotate(${tilt}deg)` } : undefined}
    >
      {children}
    </div>
  )
}

export function Chip({ children, className }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full border border-[#E8E8E8] bg-white px-3 py-1.5 text-[13px] font-medium text-neutral-800 transition duration-150 hover:border-vc-700', className)}>
      {children}
    </span>
  )
}

export function ExampleTag({ className }) {
  return <span className={cn('rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-white backdrop-blur', className)}>Example</span>
}

// ---------- Motion ----------
export function useInView(options = { threshold: 0.2, rootMargin: '0px 0px -10% 0px' }) {
  const ref = useRef(null)
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setInView(true); io.disconnect() }
    }, options)
    io.observe(el)
    return () => io.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return [ref, inView]
}

/** The one shared entrance: 12px rise + fade, 450ms ease-out, optional stagger. */
export function Reveal({ children, className, delay = 0, as: Tag = 'div' }) {
  const [ref, inView] = useInView()
  return (
    <Tag
      ref={ref}
      className={cn('transition-[opacity,transform] [transition-duration:450ms] ease-out motion-reduce:transition-none', inView ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0 motion-reduce:translate-y-0 motion-reduce:opacity-100', className)}
      style={{ transitionDelay: inView ? `${delay}ms` : '0ms' }}
    >
      {children}
    </Tag>
  )
}
