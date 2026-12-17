// Creatory landing page. Structure follows docs/design/landing-spec.md
// (Sideshift's section order, our words, the blue pixel-bubble colour).
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowRight, Check, ChevronDown, FileText, Menu, MessageCircle, Play, Send, Smartphone, UserPlus, Wallet, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DemoSwitch } from '@/components/creatory/shell'
import { homeFor, useSession } from '@/lib/creatory/session'
import { BlueButton, Card, Chip, Glass, GhostButton, PixelBubbles, Reveal, Section, SectionHeader, useInView } from './ui'
import { STILLS } from './stills'
import CreatorSlides from './CreatorSlides'
import BrandSlides from './BrandSlides'
import JobStrip from './JobStrip'
import { CreatoryLockup, CreatoryMark } from '@/components/creatory/brand-mark'

const byKey = Object.fromEntries(STILLS.map((s) => [s.key, s]))

export default function Landing() {
  return (
    <div className="min-h-screen bg-[#F9F9F9] text-[#232323] antialiased" style={{ fontFamily: "'Geist', ui-sans-serif, system-ui, sans-serif" }}>
      <Nav />
      <main>
        <Hero />
        <CreatorSlides />
        <BrandSlides />
        <JobStrip />
        <WhyOneVideo />
        <HowItWorks />
        <WhatYouGet />
        <WhereItShows />
        <FirstWeek />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </div>
  )
}

// ---------- 1. Nav ----------
const NAV_LINKS = [
  { href: '#creators', label: 'For creators' },
  { href: '#brands', label: 'For brands' },
  { href: '#faq', label: 'FAQ' },
]

function Wordmark() {
  return (
    <Link to="/" aria-label="Creatory home" className="flex items-center">
      <CreatoryLockup markClassName="size-8" />
    </Link>
  )
}

function Nav() {
  const { user, ready } = useSession()
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  return (
    <header className={cn('sticky top-0 z-40 transition-colors duration-200', scrolled ? 'border-b border-black/5 bg-[#F9F9F9]/80 backdrop-blur-xl' : 'border-b border-transparent')}>
      <div className="flex h-[68px] items-center gap-8 px-5 sm:px-8 lg:px-12">
        <Wordmark />
        <nav aria-label="Main" className="hidden items-center gap-7 md:flex">
          {NAV_LINKS.map((l) => (
            <a key={l.href} href={l.href} className="text-[15px] text-neutral-600 transition hover:text-neutral-950">{l.label}</a>
          ))}
          <Link to="/marketplace" className="text-[15px] text-neutral-600 transition hover:text-neutral-950">Open jobs</Link>
        </nav>
        <div className="ml-auto flex items-center gap-2.5">
          <div className="hidden sm:block"><DemoSwitch /></div>
          {ready && user ? (
            <BlueButton to={homeFor(user)} size="sm">Go to dashboard</BlueButton>
          ) : (
            <>
              <Link to="/sign-in" className="hidden px-2 text-[15px] font-medium text-neutral-800 hover:text-neutral-950 sm:block">Sign in</Link>
              <GhostButton to="/sign-in" search={{ role: 'brand' }} size="sm" className="hidden sm:inline-flex">I'm a brand</GhostButton>
              <BlueButton to="/sign-in" search={{ role: 'creator' }} size="sm">Start earning</BlueButton>
            </>
          )}
          <button type="button" className="grid size-9 place-items-center rounded-full text-neutral-700 md:hidden" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>
      {open && (
        <div className="border-t border-black/5 bg-[#F9F9F9] px-5 pb-5 pt-2 md:hidden">
          <div className="py-2 sm:hidden"><DemoSwitch /></div>
          {[...NAV_LINKS, { href: '/marketplace', label: 'Open jobs' }, { href: '/sign-in?role=brand', label: "I'm a brand" }, { href: '/sign-in', label: 'Sign in' }].map((l) => (
            <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="block py-3 text-[16px] text-neutral-800">{l.label}</a>
          ))}
        </div>
      )}
    </header>
  )
}

// ---------- 2. Hero ----------
function Hero() {
  return (
    <section className="relative overflow-hidden px-5 pb-12 pt-16 sm:px-8 sm:pb-16 sm:pt-24">
      {/* Faint pixel-bubble wash, fading out downwards and at the sides. */}
      <div
        className="pointer-events-none absolute inset-x-0 -top-[68px] h-[620px] opacity-[0.13]"
        style={{ maskImage: 'radial-gradient(ellipse 60% 70% at 50% 15%, #000 30%, transparent 75%)', WebkitMaskImage: 'radial-gradient(ellipse 60% 70% at 50% 15%, #000 30%, transparent 75%)' }}
        aria-hidden
      >
        <PixelBubbles block={10} balls={7} seed={11} speed={0.6} />
      </div>
      <div className="relative mx-auto max-w-[920px] text-center">
        <Reveal>
          <h1 className="mx-auto max-w-[1100px] text-balance text-[40px] font-medium leading-[1.06] tracking-[-0.035em] text-[#232323] sm:text-[54px] lg:text-[66px]">
            <span className="block">Short videos for small brands.</span><span className="block">Side income for creators.</span>
          </h1>
        </Reveal>
        <Reveal delay={100} className="mt-10 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
          <BlueButton to="/sign-in" search={{ role: 'creator' }} size="lg">Start earning</BlueButton>
          <GhostButton to="/sign-in" search={{ role: 'brand' }} size="lg">I'm a brand</GhostButton>
        </Reveal>
      </div>
    </section>
  )
}

// ---------- 3. For creators: scroll deck (CreatorSlides.jsx) ----------

// ---------- 4. Why one video helps everyone ----------
function Bubble({ children, className, who }) {
  return (
    <Glass className={cn('flex items-start gap-2.5 px-3.5 py-3', className)}>
      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-neutral-100 text-[11px] font-semibold text-neutral-600">{who}</span>
      <p className="text-[13px] leading-snug text-neutral-800">{children}</p>
    </Glass>
  )
}

function PainShoppers() {
  return (
    <div className="relative mx-auto h-full w-full max-w-[340px]">
      <Glass className="absolute left-0 top-2 w-[230px] p-3" tilt={-3}>
        <div className="mb-2 h-20 rounded-xl bg-gradient-to-br from-neutral-100 to-neutral-200" />
        <div className="h-2 w-28 rounded bg-neutral-200" />
        <div className="mt-1.5 h-2 w-16 rounded bg-neutral-100" />
        <div className="mt-3 flex gap-1.5">{['S', 'M', 'L', 'XL'].map((s) => <span key={s} className={cn('rounded-md border px-2 py-0.5 text-[11px]', s === 'M' ? 'border-neutral-800 text-neutral-900' : 'border-neutral-200 text-neutral-400')}>{s}</span>)}</div>
      </Glass>
      <Bubble who="J" className="absolute bottom-3 right-0 w-[210px]">Will a medium fit me? I'm 6'5".</Bubble>
    </div>
  )
}

function PainBrands() {
  const qs = ['Does it run small?', 'Is it see-through?', 'How long is it on a tall person?']
  return (
    <div className="relative mx-auto w-full max-w-[320px] space-y-2">
      {qs.map((q, i) => (
        <Glass key={q} className="flex items-center gap-3 px-3.5 py-2.5" tilt={i === 1 ? 1.5 : 0}>
          <MessageCircle className="size-4 shrink-0 text-neutral-400" aria-hidden />
          <span className="text-[13px] text-neutral-800">{q}</span>
          <span className="ml-auto size-1.5 rounded-full bg-neutral-300" aria-hidden />
        </Glass>
      ))}
    </div>
  )
}

function PainModels() {
  return (
    <div className="relative mx-auto flex w-full max-w-[320px] items-center justify-center gap-4">
      <Glass className="w-[130px] p-2" tilt={-4}>
        <div className="aspect-[3/4] rounded-xl bg-gradient-to-b from-neutral-100 to-neutral-200" />
        <p className="mt-2 text-center text-[11px] text-neutral-500">Model is 6'2", wears M</p>
      </Glass>
      <Glass className="w-[130px] overflow-hidden p-2" tilt={3}>
        <img src={byKey.jacket.src} alt="" loading="lazy" className="aspect-[3/4] w-full rounded-xl object-cover" />
        <p className="mt-2 text-center text-[11px] font-medium text-neutral-800">You are 6'5"</p>
      </Glass>
    </div>
  )
}

function PainStuff() {
  return (
    <div className="relative mx-auto flex w-full max-w-[320px] items-center justify-center">
      <Glass className="w-[170px] p-2" tilt={-3}>
        <img src={byKey.camerabag.src} alt="" loading="lazy" className="aspect-square w-full rounded-xl object-cover" />
        <p className="mt-2 px-1 text-[12px] text-neutral-500">Camera bag, bought 2023</p>
      </Glass>
      <span className="absolute right-6 top-2 rounded-full bg-vc-800 px-3 py-1 text-[13px] font-semibold text-white shadow-lg">$25</span>
    </div>
  )
}

const PAINS = [
  { title: 'Shoppers guess', Art: PainShoppers },
  { title: 'Brands repeat themselves', Art: PainBrands },
  { title: 'Models aren’t you', Art: PainModels },
  { title: 'Your stuff just sits there', Art: PainStuff },
]

function WhyOneVideo() {
  return (
    <Section>
      <SectionHeader title={<>Why one short video<br className="hidden sm:block" /> helps everyone.</>} />
      <div className="grid gap-4 md:grid-cols-2">
        {PAINS.map(({ title, Art }, i) => (
          <Reveal key={title} delay={i * 80}>
            <Card className="flex h-full flex-col p-6 sm:p-7">
              <h3 className="text-[17px] font-medium text-[#232323]">{title}</h3>
              <div className="mt-8 flex min-h-[190px] flex-1 items-center"><Art /></div>
            </Card>
          </Reveal>
        ))}
      </div>
      <div className="mt-12 flex justify-center">
        <BlueButton to="/sign-in" search={{ role: 'creator' }}>Start earning</BlueButton>
      </div>
    </Section>
  )
}

// ---------- 5. How it works ----------
function AvatarCloud() {
  const spots = [[8, 30, 56], [22, 8, 46], [24, 58, 52], [40, 26, 64], [56, 4, 44], [58, 56, 50], [72, 28, 58], [86, 8, 42], [88, 54, 48], [12, 72, 40], [44, 70, 42], [74, 74, 40]]
  return (
    <div className="relative mx-auto h-[220px] w-full max-w-[360px]">
      {spots.map(([x, y, s], i) => (
        <img key={i} src={STILLS[i % STILLS.length].src} alt="" loading="lazy" className="absolute rounded-full border-2 border-white object-cover shadow-md" style={{ left: `${x}%`, top: `${y}%`, width: s, height: s, objectPosition: '50% 25%', transform: 'translate(-50%, 0)' }} />
      ))}
    </div>
  )
}

function JobCard() {
  return (
    <Glass className="mx-auto w-full max-w-[320px] p-4">
      <div className="flex items-center gap-3">
        <img src={byKey.sneakers.src} alt="" loading="lazy" className="size-11 rounded-xl object-cover" style={{ objectPosition: '45% 60%' }} />
        <div>
          <p className="text-[11px] text-neutral-400">Job · Example</p>
          <p className="text-[14px] font-medium text-neutral-900">Sneaker fit check</p>
        </div>
        <span className="ml-auto rounded-full bg-vc-50 px-2.5 py-1 text-[13px] font-semibold text-vc-900">$25</span>
      </div>
      <div className="mt-4 space-y-2.5 border-t border-neutral-100 pt-3.5">
        {[['What to film', 'Walk, sit, show the fit'], ['Length', '30 seconds'], ['Filmed on', 'Your phone']].map(([k, v]) => (
          <div key={k} className="flex items-center justify-between text-[13px]">
            <span className="text-neutral-500">{k}</span>
            <span className="text-neutral-900">{v}</span>
          </div>
        ))}
      </div>
    </Glass>
  )
}

function EarningsChart() {
  const [ref, inView] = useInView({ threshold: 0.5 })
  const d = 'M4 96 C 60 94, 90 84, 130 70 S 210 30, 276 12'
  return (
    <div ref={ref} className="mx-auto w-full max-w-[340px]">
      <p className="text-[12px] text-neutral-400">Example week</p>
      <div className="mt-2 flex gap-8">
        {[['Videos', '3'], ['Paid', '$75'], ['View bonus', '$20']].map(([k, v]) => (
          <div key={k}><p className="text-[11px] text-neutral-400">{k}</p><p className="text-[22px] font-medium tracking-tight text-neutral-900">{v}</p></div>
        ))}
      </div>
      <svg viewBox="0 0 280 100" className="mt-3 w-full overflow-visible" aria-hidden>
        <defs>
          <linearGradient id="cr-area" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#4FAEE1" stopOpacity="0.28" /><stop offset="1" stopColor="#4FAEE1" stopOpacity="0" /></linearGradient>
          <linearGradient id="cr-line" x1="0" x2="1"><stop offset="0" stopColor="#126BBE" /><stop offset="1" stopColor="#4FAEE1" /></linearGradient>
        </defs>
        <path d={`${d} L 276 100 L 4 100 Z`} fill="url(#cr-area)" className="transition-opacity duration-300" style={{ opacity: inView ? 1 : 0, transitionDelay: '600ms' }} />
        <path d={d} fill="none" stroke="url(#cr-line)" strokeWidth="2.5" strokeLinecap="round" pathLength="1" strokeDasharray="1" style={{ strokeDashoffset: inView ? 0 : 1, transition: 'stroke-dashoffset 700ms ease-out' }} />
        <rect x="271" y="7" width="10" height="10" fill="#126BBE" className="transition-opacity duration-200" style={{ opacity: inView ? 1 : 0, transitionDelay: '700ms' }} />
      </svg>
    </div>
  )
}

const STEPS = [
  { n: '01', title: <>Pick jobs for things<br />you already own.</>, Art: AvatarCloud },
  { n: '02', title: <>Film a short video<br />on your phone.</>, Art: JobCard },
  { n: '03', title: <>Get approved.<br />Get paid.</>, Art: EarningsChart },
]

function HowItWorks() {
  return (
    <Section id="how">
      <SectionHeader title={<>How it works.</>} />
      <div className="space-y-16 sm:space-y-24">
        {STEPS.map(({ n, title, Art }, i) => (
          <div key={n} className={cn('grid items-center gap-10 md:grid-cols-2 md:gap-16', i % 2 === 1 && 'md:[&>*:first-child]:order-2')}>
            <Reveal>
              <h3 className="text-[28px] font-medium leading-[1.12] tracking-[-0.025em] text-[#232323] sm:text-[32px]">{title}</h3>
            </Reveal>
            <Reveal delay={100}><Art /></Reveal>
          </div>
        ))}
      </div>
      <div className="mt-16 flex justify-center">
        <BlueButton to="/sign-in" search={{ role: 'creator' }}>Start earning</BlueButton>
      </div>
    </Section>
  )
}

// ---------- 6. What you get ----------
function WhatYouGet() {
  return (
    <Section id="get">
      <SectionHeader title={<>Good for the people filming.<br className="hidden sm:block" /> Good for the brands paying.</>} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Reveal>
          <Card className="h-full p-7 sm:p-8">
            <h3 className="text-[24px] font-medium leading-tight tracking-[-0.02em]">Turn your stuff into pay.</h3>
            <div className="mt-7 space-y-3 rounded-2xl border border-neutral-200/80 bg-white p-5 text-[15px]">
              <div className="flex justify-between"><span className="text-neutral-500">3 videos × $25</span><span>$75</span></div>
              <div className="flex justify-between"><span className="text-neutral-500">View bonus (one video hits 20K views)</span><span>$20</span></div>
              <div className="flex justify-between border-t border-neutral-100 pt-3 font-medium"><span>Example week</span><span className="text-vc-900">$95</span></div>
            </div>
          </Card>
        </Reveal>
        <Reveal delay={80}>
          <Card className="h-full p-7 sm:p-8">
            <h3 className="text-[24px] font-medium leading-tight tracking-[-0.02em]">Real owners answer your shoppers.</h3>
            <ul className="mt-7 space-y-3 text-[15px] text-neutral-700">
              {['Videos from people who already own your product', 'Fit, size and “is it worth it” answered on video', 'Pay only for the videos you approve', 'Use them on product pages, ads and social'].map((t) => (
                <li key={t} className="flex gap-3"><Check className="mt-0.5 size-4 shrink-0 text-vc-700" aria-hidden />{t}</li>
              ))}
            </ul>
            <GhostButton to="/sign-in" search={{ role: 'brand' }} arrow className="mt-7">Post a job</GhostButton>
          </Card>
        </Reveal>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        {['$10–40 a video', 'Zero followers needed', 'Paid after approval'].map((big, i) => (
          <Reveal key={big} delay={i * 80}>
            <Card className="p-6">
              <p className="text-[26px] font-medium tracking-[-0.03em] text-[#232323]">{big}</p>
            </Card>
          </Reveal>
        ))}
      </div>
    </Section>
  )
}

// ---------- 7. Where it shows up ----------
const PLACES = [
  { label: 'Product pages', chips: ['Under “Will it fit me?”', 'Next to reviews', 'Size guides'] },
  { label: 'Ads', chips: ['TikTok', 'Instagram', 'Facebook'] },
  { label: 'Social', chips: ['TikTok', 'Instagram', 'YouTube Shorts'] },
  { label: 'Creatory', chips: ['Answer pages', 'The brand’s job page'] },
]

function WhereItShows() {
  return (
    <Section>
      <SectionHeader title={<>Where your video shows up.</>} />
      <Reveal className="divide-y divide-neutral-200/80 border-y border-neutral-200/80">
        {PLACES.map(({ label, chips }) => (
          <div key={label} className="flex flex-col gap-3 py-6 sm:flex-row sm:items-center sm:gap-8">
            <p className="w-60 shrink-0 text-[22px] font-medium tracking-[-0.02em] text-[#232323]">{label}</p>
            <div className="flex flex-wrap gap-2">{chips.map((c) => <Chip key={c}>{c}</Chip>)}</div>
          </div>
        ))}
      </Reveal>
    </Section>
  )
}

// ---------- 8. Your first week ----------
const WEEK = [
  { when: 'Today', icon: UserPlus, title: 'Sign up and list what you own.' },
  { when: 'Day 1–3', icon: FileText, title: 'Apply to jobs for your things.' },
  { when: 'When accepted', icon: Smartphone, title: 'Film it and upload.' },
  { when: 'Payday', icon: Wallet, title: 'Get paid once it’s approved.' },
]

function FirstWeek() {
  const listRef = useRef(null)
  const [progress, setProgress] = useState(0)
  useEffect(() => {
    const on = () => {
      const el = listRef.current
      if (!el) return
      const r = el.getBoundingClientRect()
      const vh = window.innerHeight
      // Wide screens: the steps sit in one row, so fill as the row rises through the screen.
      const p = window.innerWidth >= 1024 ? (vh * 0.9 - r.top) / (vh * 0.5) : (vh * 0.6 - r.top) / r.height
      setProgress(Math.max(0, Math.min(1, p)))
    }
    on()
    window.addEventListener('scroll', on, { passive: true })
    window.addEventListener('resize', on)
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on) }
  }, [])
  return (
    <Section>
      <SectionHeader title={<>From “what is this?”<br className="hidden sm:block" /> to your first payout.</>} />
      <div ref={listRef} className="relative">
        {/* Vertical line on phones/tablets, horizontal line on wide screens. */}
        <div className="absolute bottom-6 left-[15px] top-6 w-px bg-neutral-200 lg:hidden" aria-hidden>
          <div className="absolute inset-x-0 top-0 h-full origin-top bg-gradient-to-b from-vc-900 to-vc-500" style={{ transform: `scaleY(${progress})` }} />
        </div>
        <div className="absolute left-0 right-0 top-[64px] hidden h-px bg-neutral-200 lg:block" aria-hidden>
          <div className="absolute inset-y-0 left-0 w-full origin-left bg-gradient-to-r from-vc-900 to-vc-500" style={{ transform: `scaleX(${progress})` }} />
        </div>
        <div className="grid lg:grid-cols-4 lg:gap-8">
          {WEEK.map(({ when, icon: Icon, title }, i) => {
            const on = progress >= (i + 0.15) / WEEK.length
            return (
              <div key={when} className="relative grid grid-cols-[32px_1fr] gap-x-4 border-b border-neutral-200/70 py-6 last:border-0 lg:flex lg:flex-col lg:gap-0 lg:border-0 lg:py-0">
                <p className="col-start-2 pb-1 text-[15px] text-neutral-500 lg:order-1 lg:h-11 lg:pb-0">{when}</p>
                <span className={cn('relative z-10 row-span-2 row-start-1 grid size-8 place-items-center rounded-full border bg-white transition-colors duration-300 lg:order-2 lg:size-10', on ? 'border-vc-700 text-vc-800' : 'border-neutral-200 text-neutral-400')}>
                  <Icon className="size-4 lg:size-5" aria-hidden />
                </span>
                <h3 className="col-start-2 text-[19px] font-medium tracking-[-0.015em] text-[#232323] lg:order-3 lg:mt-6 lg:text-[24px] lg:leading-tight">{title}</h3>
              </div>
            )
          })}
        </div>
      </div>
      <div className="mt-14 flex justify-center">
        <BlueButton to="/sign-in" search={{ role: 'creator' }}>Start earning</BlueButton>
      </div>
    </Section>
  )
}

// ---------- 9. FAQ ----------
const FAQS = [
  ['What counts as a job?', 'A brand asks for a short phone video of one of its products. You film it with the one you own: a fit check, an unboxing, how you use it day to day.'],
  ['Do I need followers?', 'No. Brands pay for the video itself, not for your audience. Anyone who owns the product can apply.'],
  ['How much can I make?', 'Every job shows its pay before you apply. The examples on this page run $10–40 per video, and some jobs add a bonus when a video gets views.'],
  ['When do I get paid?', 'After the brand approves your video.'],
  ['What if my video isn’t approved?', 'You’ll see the brand’s feedback. Only approved videos are paid, so read what the job asks for before you film.'],
  ['Where will my video appear?', 'Wherever the job says: usually the brand’s product pages, ads or social accounts.'],
  ['I’m a brand. How do I start?', 'Post a job: what to film, how long, and what you pay. Owners of your product apply, and you approve the videos you want.'],
]

function FaqItem({ q, a }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="border-b border-neutral-200/80">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center justify-between gap-6 py-5 text-left text-[17px] font-medium text-[#232323]">
        {q}
        <ChevronDown className={cn('size-5 shrink-0 text-neutral-400 transition-transform duration-200', open && 'rotate-180 text-vc-700')} aria-hidden />
      </button>
      <div className={cn('grid transition-[grid-template-rows] duration-300 ease-out', open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
        <div className="overflow-hidden"><p className="pb-5 pr-10 text-[15px] leading-relaxed text-neutral-500">{a}</p></div>
      </div>
    </div>
  )
}

function Faq() {
  return (
    <Section id="faq">
      <SectionHeader title="Frequently asked questions" />
      <Reveal className="grid gap-x-12 lg:grid-cols-2">
        {[FAQS.slice(0, 4), FAQS.slice(4)].map((col, c) => (
          <div key={c} className={cn("border-t border-neutral-200/80", c === 1 && "max-lg:border-t-0")}>
            {col.map(([q, a]) => <FaqItem key={q} q={q} a={a} />)}
          </div>
        ))}
      </Reveal>
    </Section>
  )
}

// ---------- 10. Final CTA ----------
function FinalCta() {
  const navigate = useNavigate()
  const [text, setText] = useState('')
  return (
    <section className="px-5 pb-20 sm:px-8 lg:px-12">
      <Reveal className="relative overflow-hidden rounded-[28px] bg-vc-800 px-6 py-16 text-center text-white sm:px-10 sm:py-20">
        <PixelBubbles block={8} balls={7} seed={21} />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-vc-950/10 via-vc-950/25 to-vc-950/10" aria-hidden />
        <div className="relative mx-auto max-w-[640px] [text-shadow:0_1px_12px_rgba(14,85,154,0.35)]">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-white shadow-lg"><CreatoryMark className="size-9" /></span>
          <h2 className="mt-6 text-balance text-[34px] font-medium leading-[1.08] tracking-[-0.03em] sm:text-[44px]">Your stuff is worth more than you think.</h2>
          <form
            className="mx-auto mt-8 flex max-w-[520px] flex-col gap-2 rounded-[22px] bg-white/15 p-1.5 backdrop-blur sm:flex-row sm:rounded-full"
            onSubmit={(e) => { e.preventDefault(); navigate({ to: '/sign-in', search: { role: 'creator' } }) }}
          >
            <label htmlFor="cr-own" className="sr-only">Something you own</label>
            <input
              id="cr-own"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="e.g. Stanley cup, belt bag, running shoes"
              className="h-11 min-w-0 flex-1 rounded-full bg-transparent px-4 text-[15px] text-white placeholder:text-white/60 focus:outline-none"
            />
            <button type="submit" className="group inline-flex h-11 items-center justify-center gap-2 rounded-full bg-white px-5 text-[15px] font-medium text-vc-900 shadow-sm transition hover:bg-vc-50">
              Start earning <Send className="size-4 transition-transform group-hover:translate-x-[2px]" aria-hidden />
            </button>
          </form>
          <Link to="/sign-in" search={{ role: 'brand' }} className="mt-6 inline-flex items-center gap-1.5 text-[14px] text-white/85 hover:text-white">
            I’m a brand: post a job <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      </Reveal>
    </section>
  )
}

// ---------- 11. Footer ----------
function Footer() {
  const cols = [
    ['Product', [['How it works', '#how'], ['Open jobs', '/marketplace'], ['FAQ', '#faq']]],
    ['Get started', [['Start earning', '/sign-in?role=creator'], ['Post a job', '/sign-in?role=brand'], ['Sign in', '/sign-in']]],
    ['Legal (drafts)', [['Terms of service', '/legal/terms'], ['Privacy policy', '/legal/privacy'], ['Creator agreement', '/legal/creator'], ['Brand agreement', '/legal/brand']]],
  ]
  return (
    <footer className="relative overflow-hidden px-5 pt-16 sm:px-8 lg:px-12">
      <div className="grid gap-10 border-t border-neutral-200/80 pt-12 sm:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Wordmark />
        </div>
        {cols.map(([title, links]) => (
          <div key={title}>
            <p className="text-[13px] font-medium text-neutral-900">{title}</p>
            <ul className="mt-4 space-y-3">
              {links.map(([label, href]) => <li key={label}><a href={href} className="text-[14px] text-neutral-500 hover:text-neutral-900">{label}</a></li>)}
            </ul>
          </div>
        ))}
      </div>
      <div className="mt-12 flex flex-col justify-between gap-2 text-[12px] text-neutral-400 sm:flex-row">
        <p>© {new Date().getFullYear()} Creatory</p>
      </div>
      <p
        aria-hidden
        className="pointer-events-none mt-6 select-none text-center text-[22vw] font-semibold leading-[0.78] tracking-[-0.06em] text-transparent sm:text-[19vw]"
        style={{ backgroundImage: 'linear-gradient(180deg, rgba(105,188,232,0.45) 0%, rgba(143,208,240,0.12) 70%, rgba(249,249,249,0) 100%)', WebkitBackgroundClip: 'text', backgroundClip: 'text' }}
      >
        Creatory
      </p>
    </footer>
  )
}

