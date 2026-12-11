// /sign-in?role=creator|brand&redirect=/path — role picker merged with sign-in.
// Left: role cards, then the sign-in panel for the chosen role. Right: social-proof tiles.
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, BadgeCheck, Building2, ChevronRight, Clapperboard, LogOut, PlayCircle, Star, Store } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { bonusLabel, CONTENT_TYPE_LABELS, formatCompact, formatPercent, rateLabel } from '@/lib/creatory/format'
import { DEMO_ACCOUNTS, homeFor, useSession } from '@/lib/creatory/session'
import { Logo } from '../shell'
import { Avatar, BrandLogo, Button, CoverImage, Field, inputClass, PlatformIcon, Spinner } from '../ui'
import { safeRedirect } from './parts'

// Remembers where to go when the visitor comes back from the hosted Base44 sign-in.
const RETURN_KEY = 'creatory.signin_return'
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

const ROLES = {
  creator: {
    icon: Clapperboard,
    title: 'I’m a creator',
    subtitle: 'Get paid to make videos for brands',
    heading: 'Start earning with short videos',
    lead: 'Sign in to apply to campaigns, chat with brands and submit your videos.',
    demo: `Explore as ${DEMO_ACCOUNTS.creator.name}, a creator with active jobs.`,
  },
  brand: {
    icon: Building2,
    title: 'I’m a brand',
    subtitle: 'Hire creators for short-form video',
    heading: 'Hire creators for your brand',
    lead: 'Sign in to post campaigns, review applicants and approve videos.',
    demo: 'Explore as Trailhead Gear, a brand with live campaigns and applicants.',
  },
}

const step = {
  initial: { opacity: 0, y: 24, filter: 'blur(6px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] } },
  exit: { opacity: 0, y: -16, filter: 'blur(4px)', transition: { duration: 0.2 } },
}

export default function SignIn() {
  const search = useSearch({ strict: false })
  const role = search.role === 'creator' || search.role === 'brand' ? search.role : null
  const redirect = safeRedirect(search.redirect)
  const navigate = useNavigate()
  const session = useSession()
  const { user, ready } = session
  const [justActed, setJustActed] = useState(false)

  const destinationFor = (u) => (u.onboarded && redirect ? redirect : homeFor(u))

  // Coming back from Base44: once the session holds the user, continue where they meant to go.
  useEffect(() => {
    if (!ready || !user) return
    let pending
    try {
      pending = sessionStorage.getItem(RETURN_KEY)
    } catch {
      pending = null
    }
    if (pending == null) return
    sessionStorage.removeItem(RETURN_KEY)
    const back = safeRedirect(pending)
    navigate({ to: user.onboarded && back ? back : homeFor(user), replace: true })
  }, [ready, user, navigate])

  const setRole = (next) => navigate({ to: '/sign-in', search: (prev) => ({ ...prev, role: next ?? undefined }) })

  const go = (u, message) => {
    setJustActed(true)
    toast.success(message)
    navigate({ to: destinationFor(u) })
  }

  const handlers = {
    base44: () => {
      try {
        sessionStorage.setItem(RETURN_KEY, redirect ?? '')
      } catch {
        // storage unavailable: the visitor still lands on their home after sign-in
      }
      session.signInWithBase44(role)
    },
    signUp: ({ name, email }) => {
      session.signUpLocal(role, { name, email })
      go({ role, onboarded: false }, `Welcome to Creatory, ${name.split(' ')[0]}!`)
    },
    demo: () => {
      session.signInDemo(role)
      go(DEMO_ACCOUNTS[role], `Signed in to the demo ${role} account`)
    },
  }

  return (
    <div className="grid min-h-screen bg-white text-neutral-900 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex min-h-screen flex-col">
        <header className="flex h-16 items-center justify-between border-b border-zinc-100 px-5 sm:px-8">
          <Logo />
          <Link to="/" className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-neutral-600 hover:bg-zinc-100 hover:text-neutral-950">
            <Store className="size-4" aria-hidden /> Browse the marketplace
          </Link>
        </header>
        <main id="main" className="relative flex flex-1 items-center justify-center overflow-hidden px-5 py-10 sm:px-8">
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_60%_at_50%_100%,#EEF3FC_0%,rgba(255,255,255,0)_70%)]" />
          <div className="relative w-full max-w-[560px]">
            {!ready ? (
              <div className="grid place-items-center py-20">
                <Spinner className="size-6" />
              </div>
            ) : (
              <AnimatePresence mode="wait" initial={false}>
                {user && !justActed ? (
                  <motion.div key="signed-in" {...step}>
                    <SignedInPanel user={user} destination={destinationFor(user)} onSignOut={session.signOut} />
                  </motion.div>
                ) : role ? (
                  <motion.div key={role} {...step}>
                    <RolePanel role={role} onBack={() => setRole(null)} onSwitch={() => setRole(role === 'brand' ? 'creator' : 'brand')} handlers={handlers} />
                  </motion.div>
                ) : (
                  <motion.div key="pick" {...step}>
                    <RolePicker onPick={setRole} />
                  </motion.div>
                )}
              </AnimatePresence>
            )}
          </div>
        </main>
      </div>
      <ProofPanel role={role} />
    </div>
  )
}

// ---------- Role picker ----------
function RolePicker({ onPick }) {
  return (
    <div className="text-center">
      <span className="inline-block rounded-full bg-zinc-100 px-3.5 py-1.5 text-[13px] font-semibold text-neutral-800">Welcome to Creatory</span>
      <h1 className="mt-5 text-balance text-[36px] font-extrabold leading-[1.08] tracking-tight text-neutral-950 sm:text-[44px]">Where brands and creators make videos together.</h1>
      <p className="mx-auto mt-4 max-w-md text-[15px] text-neutral-500">Tell us how you’ll use Creatory and we’ll get you set up.</p>
      <div className="mt-8 grid gap-3 text-left sm:grid-cols-2">
        {['creator', 'brand'].map((r, i) => (
          <motion.div key={r} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 + i * 0.06 }}>
            <RoleCard role={r} onClick={() => onPick(r)} />
          </motion.div>
        ))}
      </div>
      <p className="mt-6 text-[13px] text-neutral-500">
        Just looking?{' '}
        <Link to="/" className="font-semibold text-neutral-900 underline-offset-2 hover:underline">
          Browse open campaigns
        </Link>
      </p>
    </div>
  )
}

function RoleCard({ role, onClick }) {
  const r = ROLES[role]
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full items-center gap-3 rounded-[14px] border border-zinc-200 bg-white p-4 text-left shadow-[0_1px_3px_rgba(0,0,0,0.08)] outline-none transition hover:border-neutral-500 hover:shadow-md focus-visible:border-neutral-950 focus-visible:ring-4 focus-visible:ring-neutral-950/10"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-[10px] border border-zinc-200 bg-zinc-50 text-neutral-600">
        <r.icon className="size-[18px]" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-bold text-neutral-950">{r.title}</span>
        <span className="block text-[13px] text-neutral-500">{r.subtitle}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-neutral-400 transition group-hover:translate-x-0.5 group-hover:text-neutral-700" aria-hidden />
    </button>
  )
}

// ---------- Sign-in panel ----------
function RolePanel({ role, onBack, onSwitch, handlers }) {
  const r = ROLES[role]
  const [base44Loading, setBase44Loading] = useState(false)
  return (
    <div className="mx-auto max-w-[420px]">
      <button type="button" onClick={onBack} className="-ml-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-neutral-500 hover:bg-zinc-100 hover:text-neutral-950">
        <ArrowLeft className="size-4" aria-hidden /> Change role
      </button>
      <div className="mt-6 flex items-center gap-2">
        <span className="grid size-9 place-items-center rounded-[10px] border border-zinc-200 bg-zinc-50 text-neutral-700">
          <r.icon className="size-4" aria-hidden />
        </span>
        <span className="text-[13px] font-semibold text-neutral-500">{role === 'brand' ? 'Brand account' : 'Creator account'}</span>
      </div>
      <h1 className="mt-3 text-[30px] font-extrabold leading-tight tracking-tight text-neutral-950">{r.heading}</h1>
      <p className="mt-2 text-[15px] text-neutral-500">{r.lead}</p>

      <Button
        variant="black"
        size="lg"
        className="mt-7 w-full"
        loading={base44Loading}
        onClick={() => {
          setBase44Loading(true)
          handlers.base44()
        }}
      >
        {!base44Loading && <GoogleMark />}
        Continue with Google or email
      </Button>

      <div className="my-6 flex items-center gap-3 text-xs font-medium text-neutral-400" role="separator">
        <span className="h-px flex-1 bg-zinc-200" />
        or create an account here
        <span className="h-px flex-1 bg-zinc-200" />
      </div>

      <SignUpForm role={role} onSubmit={handlers.signUp} />

      <div className="mt-6 rounded-2xl border border-dashed border-zinc-300 bg-zinc-50/70 p-4">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-violet-100 text-violet-600">
            <PlayCircle className="size-[18px]" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-neutral-950">Try the demo account</p>
            <p className="mt-0.5 text-[13px] text-neutral-500">{r.demo} Sample data only.</p>
          </div>
        </div>
        <Button variant="outline" className="mt-3 w-full" rightIcon={ArrowRight} onClick={handlers.demo}>
          Use the demo {role} account
        </Button>
      </div>

      <p className="mt-6 text-center text-[13px] text-neutral-500">
        {role === 'brand' ? 'Here to make videos?' : 'Hiring creators instead?'}{' '}
        <button type="button" onClick={onSwitch} className="font-semibold text-neutral-900 underline-offset-2 hover:underline">
          {role === 'brand' ? 'Join as a creator' : 'Sign in as a brand'}
        </button>
      </p>
    </div>
  )
}

function SignUpForm({ role, onSubmit }) {
  const [values, setValues] = useState({ name: '', email: '' })
  const [submitted, setSubmitted] = useState(false)
  const errors = {
    name: values.name.trim().length < 2 ? (values.name.trim() ? 'Enter at least 2 characters.' : `Enter your ${role === 'brand' ? 'name' : 'name or creator name'}.`) : null,
    email: !values.email.trim() ? 'Enter your email.' : !EMAIL_RE.test(values.email.trim()) ? 'Enter a valid email, like you@example.com.' : null,
  }
  const show = (k) => (submitted ? errors[k] : null)
  const submit = (e) => {
    e.preventDefault()
    setSubmitted(true)
    if (errors.name || errors.email) return
    onSubmit({ name: values.name.trim(), email: values.email.trim().toLowerCase() })
  }
  const set = (k) => (e) => setValues((v) => ({ ...v, [k]: e.target.value }))
  return (
    <form onSubmit={submit} noValidate className="space-y-3.5">
      <Field label="Full name" error={show('name')} required>
        {(props) => <input {...props} value={values.name} onChange={set('name')} autoComplete="name" placeholder={role === 'brand' ? 'Alex Morgan' : 'Your name'} className={inputClass} />}
      </Field>
      <Field label={role === 'brand' ? 'Work email' : 'Email'} error={show('email')} required>
        {(props) => <input {...props} type="email" value={values.email} onChange={set('email')} autoComplete="email" placeholder={role === 'brand' ? 'you@yourbrand.com' : 'you@example.com'} className={inputClass} />}
      </Field>
      <Button type="submit" variant="primary" size="lg" className="w-full">
        Create {role} account
      </Button>
    </form>
  )
}

function SignedInPanel({ user, destination, onSignOut }) {
  return (
    <div className="mx-auto max-w-[420px] text-center">
      <Avatar name={user.name} size={64} color={user.role === 'brand' ? '#0A0A0A' : '#3B82F6'} className="mx-auto" />
      <h1 className="mt-4 text-[28px] font-extrabold tracking-tight text-neutral-950">You’re already signed in</h1>
      <p className="mt-2 text-[15px] text-neutral-500">
        {user.name} · <span className="capitalize">{user.role}</span> account
        {user.method === 'demo' && ' (demo)'}
      </p>
      <div className="mt-7 flex flex-col gap-2.5">
        <Link to={destination}>
          <Button variant="black" size="lg" className="w-full" rightIcon={ArrowRight}>
            Continue
          </Button>
        </Link>
        <Button variant="ghost" leftIcon={LogOut} onClick={onSignOut}>
          Sign out and switch account
        </Button>
      </div>
    </div>
  )
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px] rounded-full bg-white p-[2px]" aria-hidden>
      <path fill="#4285F4" d="M21.6 12.23c0-.68-.06-1.36-.18-2.02H12v3.83h5.39a4.6 4.6 0 0 1-2 3.02v2.5h3.23c1.9-1.75 2.98-4.32 2.98-7.33Z" />
      <path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.62-2.43l-3.23-2.5c-.9.6-2.04.95-3.39.95-2.6 0-4.81-1.76-5.6-4.12H3.07v2.58A10 10 0 0 0 12 22Z" />
      <path fill="#FBBC05" d="M6.4 13.9a6 6 0 0 1 0-3.8V7.52H3.07a10 10 0 0 0 0 8.96L6.4 13.9Z" />
      <path fill="#EA4335" d="M12 5.98c1.47 0 2.79.5 3.83 1.5l2.87-2.87A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.93 5.52L6.4 10.1C7.19 7.74 9.4 5.98 12 5.98Z" />
    </svg>
  )
}

// ---------- Right panel: social proof (demo data) ----------
const PROOF_COPY = {
  creator: { title: 'Brands are posting new campaigns every day.', body: 'Pick the ones that fit your niche and get paid per video.' },
  brand: { title: 'Creators ready to film for your brand.', body: 'Vetted creators with real audiences and a track record of approved videos.' },
  none: { title: 'One place for brands and creators.', body: 'Brands post campaigns, creators apply, videos get made.' },
}

function ProofPanel({ role }) {
  const campaigns = useQuery({ queryKey: ['campaigns', {}], queryFn: () => api.listCampaigns({}) })
  const creators = useQuery({ queryKey: ['creators', {}], queryFn: () => api.listCreators({}) })
  const copy = PROOF_COPY[role ?? 'none']
  const cs = campaigns.data?.campaigns ?? []
  const cr = (creators.data?.creators ?? []).filter((c) => c.is_verified)

  let tiles = []
  if (role === 'creator') tiles = cs.slice(0, 3).map((c) => ({ kind: 'campaign', item: c }))
  else if (role === 'brand') tiles = cr.slice(0, 3).map((c) => ({ kind: 'creator', item: c }))
  else tiles = [cs[0] && { kind: 'campaign', item: cs[0] }, cr[0] && { kind: 'creator', item: cr[0] }, cs[2] && { kind: 'campaign', item: cs[2] }].filter(Boolean)

  const offsets = ['lg:translate-x-6', 'lg:-translate-x-8', 'lg:translate-x-10']

  return (
    <aside aria-hidden className="relative hidden overflow-hidden border-l border-zinc-100 lg:block">
      <div className="absolute inset-0 bg-[linear-gradient(160deg,#EEF4FF_0%,#F6F0FF_45%,#FFF1F4_100%)]" />
      <div className="absolute -left-20 top-20 size-80 rounded-full bg-blue-300/30 blur-3xl" />
      <div className="absolute -right-16 bottom-10 size-80 rounded-full bg-pink-300/30 blur-3xl" />
      <div className="relative flex h-full flex-col justify-center px-12 py-16 xl:px-20">
        <AnimatePresence mode="wait">
          <motion.div key={role ?? 'none'} {...step}>
            <h2 className="max-w-md text-[28px] font-bold leading-tight tracking-tight text-neutral-950">{copy.title}</h2>
            <p className="mt-2 max-w-md text-[15px] text-neutral-600">{copy.body}</p>
            <div className="mt-10 flex max-w-[400px] flex-col gap-4">
              {tiles.length === 0
                ? [0, 1, 2].map((i) => <div key={i} className={cn('h-28 animate-pulse rounded-2xl bg-white/60', offsets[i])} />)
                : tiles.map((t, i) => (
                    <motion.div
                      key={`${t.kind}-${t.item.id}`}
                      className={offsets[i]}
                      initial={{ opacity: 0, y: 20, rotate: 0 }}
                      animate={{ opacity: 1, y: 0, rotate: i % 2 ? 1 : -1 }}
                      transition={{ delay: 0.1 + i * 0.1, type: 'spring', stiffness: 260, damping: 26 }}
                    >
                      <motion.div animate={{ y: [0, -6, 0] }} transition={{ delay: 0.8 + i * 0.5, duration: 5, repeat: Infinity, ease: 'easeInOut' }}>
                        {t.kind === 'campaign' ? <CampaignTile campaign={t.item} /> : <CreatorTile creator={t.item} />}
                      </motion.div>
                    </motion.div>
                  ))}
            </div>
          </motion.div>
        </AnimatePresence>
        <p className="mt-12 text-xs text-neutral-400">Sample listings and profiles from the demo marketplace.</p>
      </div>
    </aside>
  )
}

function CampaignTile({ campaign }) {
  return (
    <div className="flex overflow-hidden rounded-2xl border border-white/70 bg-white shadow-[0_12px_40px_rgba(30,41,59,0.10)]">
      <CoverImage seed={campaign.cover_seed} className="w-24 shrink-0">
        <div className="absolute bottom-2 left-2 flex -space-x-1">
          {campaign.platforms.slice(0, 3).map((p) => (
            <PlatformIcon key={p} platform={p} size={18} />
          ))}
        </div>
      </CoverImage>
      <div className="min-w-0 flex-1 p-3.5">
        <div className="flex items-start gap-2">
          <p className="line-clamp-2 flex-1 text-sm font-semibold leading-snug text-neutral-950">{campaign.title}</p>
          <span className="shrink-0 rounded-lg bg-zinc-100 px-2 py-1 text-right text-xs font-bold text-neutral-950">
            {rateLabel(campaign.rate)}
            {bonusLabel(campaign.rate) && <span className="block text-[10px] font-semibold text-neutral-500">{bonusLabel(campaign.rate)}</span>}
          </span>
        </div>
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-neutral-500">
          <BrandLogo brand={campaign.brand} size={16} className="rounded" />
          {campaign.brand?.name}
          {campaign.brand?.is_verified && <BadgeCheck className="size-3.5 text-blue-500" />}
          <span>· {CONTENT_TYPE_LABELS[campaign.content_type]}</span>
        </p>
      </div>
    </div>
  )
}

function CreatorTile({ creator }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-white/70 bg-white p-3.5 shadow-[0_12px_40px_rgba(30,41,59,0.10)]">
      <Avatar name={creator.name} color={creator.avatar_color} size={48} platforms={creator.platforms.map((p) => p.platform)} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1 text-sm font-semibold text-neutral-950">
          {creator.name}
          <BadgeCheck className="size-4 text-green-500" />
        </p>
        <p className="text-xs text-neutral-500">
          {creator.location} · {creator.categories.join(', ')}
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-x-3 text-center">
        <div>
          <dt className="text-[10px] text-neutral-500">Views</dt>
          <dd className="text-sm font-bold">{formatCompact(creator.stats.views)}</dd>
        </div>
        <div>
          <dt className="text-[10px] text-neutral-500">Eng.</dt>
          <dd className="text-sm font-bold">{formatPercent(creator.stats.engagement_rate)}</dd>
        </div>
      </dl>
      {creator.rating?.count > 0 && (
        <span className="hidden items-center gap-0.5 text-xs font-semibold xl:flex">
          <Star className="size-3.5 fill-amber-400 text-amber-400" />
          {creator.rating.score.toFixed(1)}
        </span>
      )}
    </div>
  )
}
