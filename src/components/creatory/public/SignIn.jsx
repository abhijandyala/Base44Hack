// /sign-in?role=creator|brand&redirect=/path — role picker merged with sign-in.
// Left: role cards, then the sign-in panel for the chosen role. Right: social-proof tiles.
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Building2, Clapperboard, LogOut, PlayCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { CONTENT_TYPE_LABELS, formatCompact, formatPercent, rateLabel } from '@/lib/creatory/format'
import { useDemoMode } from '@/lib/creatory/demo'
import { DEMO_ALLOWED } from '@/lib/creatory/live'
import { DEMO_ACCOUNTS, homeFor, useSession } from '@/lib/creatory/session'
import { Logo } from '../shell'
import { Avatar, BrandLogo, Button, Card, CoverImage, PlatformIcon, Spinner } from '../ui'
import { photoPill, safeRedirect } from './parts'

// Remembers where to go when the visitor comes back from the hosted Base44 sign-in.
const RETURN_KEY = 'creatory.signin_return'

const ROLES = {
  creator: {
    icon: Clapperboard,
    tag: 'For creators',
    title: 'I’m a creator',
    subtitle: 'Earn on the side filming short videos for small brands.',
    heading: 'Earn on the side with short videos',
    lead: 'Pick up video jobs from small brands, chat with them and submit your clips from your phone.',
    demo: `Explore as ${DEMO_ACCOUNTS.creator.name}, a creator with active jobs.`,
  },
  brand: {
    icon: Building2,
    tag: 'For brands',
    title: 'I’m a brand',
    subtitle: 'Get creator videos without a big-agency budget.',
    heading: 'Get creator videos for your brand',
    lead: 'Post a campaign, pick creators you like and approve their videos.',
    demo: 'Explore as Trailhead Gear, a small brand with live campaigns and applicants.',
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
    demo: () => {
      if (!DEMO_ALLOWED) return
      session.signInDemo(role)
      go(DEMO_ACCOUNTS[role], `Signed in to the demo ${role} account`)
    },
  }

  return (
    <div className="creatory-bg grid min-h-screen text-neutral-900 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
      <div className="flex min-h-screen flex-col">
        <header className="flex h-[72px] items-center justify-between px-5 sm:px-8">
          <Logo />
          <Link to="/">
            <Button variant="outline" size="sm" rightIcon={ArrowRight}>
              Browse the marketplace
            </Button>
          </Link>
        </header>
        <main id="main" className="relative flex flex-1 items-center justify-center px-5 py-10 sm:px-8">
          <div className="relative w-full max-w-[600px]">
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
  // Real photos from the demo marketplace (cached queries shared with the proof panel).
  // Not on the live build, which never reads the hackathon marketplace: generated covers there.
  const campaigns = useQuery({ queryKey: ['campaigns', {}], queryFn: () => api.listCampaigns({}), enabled: DEMO_ALLOWED })
  const creators = useQuery({ queryKey: ['creators', {}], queryFn: () => api.listCreators({}), enabled: DEMO_ALLOWED })
  const images = {
    creator: (creators.data?.creators ?? []).find((c) => c.cover_url)?.cover_url,
    brand: (campaigns.data?.campaigns ?? []).find((c) => c.cover_url)?.cover_url,
  }
  return (
    <div className="text-center">
      <span className="inline-flex rounded-full border border-white/80 bg-white/70 px-3.5 py-1.5 text-[13px] font-medium text-neutral-700 shadow-sm backdrop-blur">Welcome to Creatory</span>
      <h1 className="mt-5 text-balance text-[36px] font-medium leading-[1.08] tracking-tight text-neutral-950 sm:text-[46px]">Short videos for small brands. Side income for creators.</h1>
      <p className="mx-auto mt-4 max-w-md text-[15px] leading-relaxed text-neutral-500">Tell us how you’ll use Creatory and we’ll get you set up.</p>
      <div className="mt-9 grid gap-3 text-left sm:grid-cols-2">
        {['creator', 'brand'].map((r, i) => (
          <motion.div key={r} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 + i * 0.06 }}>
            <RoleCard role={r} image={images[r]} onClick={() => onPick(r)} />
          </motion.div>
        ))}
      </div>
      <p className="mt-6 text-[13px] text-neutral-500">
        Just looking?{' '}
        <Link to="/" className="font-medium text-neutral-900 underline-offset-2 hover:underline">
          Browse open campaigns
        </Link>
      </p>
    </div>
  )
}

// Photo card: role tag, white headline, one line, round arrow button.
function RoleCard({ role, image, onClick }) {
  const r = ROLES[role]
  return (
    <button
      type="button"
      onClick={onClick}
      className="group block w-full overflow-hidden rounded-[28px] text-left shadow-[0_18px_40px_-18px_rgba(40,30,80,0.35)] outline-none transition hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:ring-neutral-950/20"
    >
      <CoverImage seed={`role-${role}`} image={image} className="h-72">
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/5" />
        <span className={cn(photoPill, 'absolute left-4 top-4 bg-black/20')}>{r.tag}</span>
        <div className="absolute inset-x-5 bottom-5 flex items-end gap-3">
          <span className="min-w-0 flex-1">
            <span className="block text-[26px] font-medium leading-tight tracking-tight text-white">{r.title}</span>
            <span className="mt-1 block text-[13px] leading-snug text-white/80">{r.subtitle}</span>
          </span>
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white text-neutral-950 transition group-hover:translate-x-0.5">
            <ArrowRight className="size-[18px]" aria-hidden />
          </span>
        </div>
      </CoverImage>
    </button>
  )
}

// ---------- Sign-in panel ----------
function RolePanel({ role, onBack, onSwitch, handlers }) {
  const demoMode = useDemoMode()
  const r = ROLES[role]
  const [base44Loading, setBase44Loading] = useState(false)
  return (
    <div className="mx-auto max-w-[460px]">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-neutral-500 transition hover:bg-white/70 hover:text-neutral-950">
        <ArrowLeft className="size-4" aria-hidden /> Change role
      </button>
      <div className="mt-5 flex items-center gap-2">
        <r.icon className="size-6 text-neutral-900" strokeWidth={1.7} aria-hidden />
        <span className="text-[13px] font-medium text-neutral-500">{role === 'brand' ? 'Brand account' : 'Creator account'}</span>
      </div>
      <h1 className="mt-3 text-[32px] font-medium leading-tight tracking-tight text-neutral-950">{r.heading}</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-neutral-500">{r.lead}</p>

      <Card className="mt-7 divide-y divide-neutral-900/5 px-6 sm:px-7">
        <div className="py-6">
          <Button
            variant="outline"
            size="lg"
            className="w-full"
            loading={base44Loading}
            onClick={() => {
              setBase44Loading(true)
              handlers.base44()
            }}
          >
            {!base44Loading && <GoogleMark />}
            Continue with Google or email
          </Button>

        </div>

        {DEMO_ALLOWED && demoMode.on && (
        <div className="py-6">
          <div className="flex items-start gap-3">
            <PlayCircle className="mt-0.5 size-6 shrink-0 text-neutral-900" strokeWidth={1.7} aria-hidden />
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-medium tracking-tight text-neutral-950">Try the demo account</h2>
              <p className="mt-0.5 text-[13px] text-neutral-500">{r.demo} Sample data only.</p>
            </div>
          </div>
          <Button variant="outline" className="mt-4 w-full" rightIcon={ArrowRight} onClick={handlers.demo}>
            Use the demo {role} account
          </Button>
        </div>
        )}
      </Card>

      <p className="mt-6 text-center text-[13px] text-neutral-500">
        {role === 'brand' ? 'Here to make videos?' : 'Hiring creators instead?'}{' '}
        <button type="button" onClick={onSwitch} className="font-medium text-neutral-900 underline-offset-2 hover:underline">
          {role === 'brand' ? 'Join as a creator' : 'Sign in as a brand'}
        </button>
      </p>
    </div>
  )
}

function SignedInPanel({ user, destination, onSignOut }) {
  return (
    <div className="mx-auto max-w-[420px] text-center">
      <Avatar name={user.name} size={64} color={user.role === 'brand' ? '#0A0A0A' : '#3B82F6'} className="mx-auto" />
      <h1 className="mt-4 text-[32px] font-medium tracking-tight text-neutral-950">You’re already signed in</h1>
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
        <Button variant="outline" leftIcon={LogOut} onClick={onSignOut}>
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
  creator: { title: 'Small brands post short video jobs.', body: 'Pick the ones that fit your niche and film on your phone.' },
  brand: { title: 'Creators ready to film on a small budget.', body: 'Pick the creators you like and approve every video.' },
  none: { title: 'Affordable videos for brands, side income for creators.', body: 'Brands post simple video jobs, creators apply, short videos get made.' },
}

function ProofPanel({ role }) {
  const demoMode = useDemoMode()
  // Demo marketplace tiles: staging and the dev server only. Live shows the copy alone.
  const campaigns = useQuery({ queryKey: ['campaigns', {}], queryFn: () => api.listCampaigns({}), enabled: DEMO_ALLOWED })
  const creators = useQuery({ queryKey: ['creators', {}], queryFn: () => api.listCreators({}), enabled: DEMO_ALLOWED })
  const copy = PROOF_COPY[role ?? 'none']
  const cs = campaigns.data?.campaigns ?? []
  const cr = creators.data?.creators ?? []
  const loading = DEMO_ALLOWED && (campaigns.isPending || creators.isPending)

  let tiles = []
  if (role === 'creator') tiles = cs.slice(0, 3).map((c) => ({ kind: 'campaign', item: c }))
  else if (role === 'brand') tiles = cr.slice(0, 3).map((c) => ({ kind: 'creator', item: c }))
  else tiles = [cs[0] && { kind: 'campaign', item: cs[0] }, cr[0] && { kind: 'creator', item: cr[0] }, cs[2] && { kind: 'campaign', item: cs[2] }].filter(Boolean)

  const offsets = ['lg:translate-x-6', 'lg:-translate-x-8', 'lg:translate-x-10']

  return (
    <aside aria-hidden className="relative hidden overflow-hidden lg:block">
      <div className="relative flex h-full flex-col justify-center px-10 py-16 xl:px-16">
        <AnimatePresence mode="wait">
          <motion.div key={role ?? 'none'} {...step}>
            <h2 className="max-w-md text-[28px] font-medium leading-tight tracking-tight text-neutral-950">{copy.title}</h2>
            <p className="mt-2 max-w-md text-[15px] text-neutral-600">{copy.body}</p>
            <div className="mt-10 flex max-w-[420px] flex-col gap-3">
              {tiles.length === 0 && loading
                ? [0, 1, 2].map((i) => <div key={i} className={cn('h-28 animate-pulse rounded-[28px] bg-white/60', offsets[i])} />)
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
        {DEMO_ALLOWED && demoMode.on && <p className="mt-12 text-xs text-neutral-400">Sample listings and profiles from the demo marketplace.</p>}
      </div>
    </aside>
  )
}

const tileClass = 'rounded-[28px] border border-white/80 bg-white/70 shadow-[0_18px_40px_-18px_rgba(40,30,80,0.25)] backdrop-blur-xl'

function CampaignTile({ campaign }) {
  return (
    <div className={cn('flex gap-3 p-2', tileClass)}>
      <CoverImage seed={campaign.cover_seed} image={campaign.cover_url} className="h-24 w-24 shrink-0 rounded-[22px]">
        <div className="absolute bottom-1.5 left-1.5 flex -space-x-1">
          {campaign.platforms.slice(0, 3).map((p) => (
            <PlatformIcon key={p} platform={p} size={20} interactive={false} />
          ))}
        </div>
      </CoverImage>
      <div className="min-w-0 flex-1 py-1.5 pr-2">
        <div className="flex items-start gap-2">
          <p className="line-clamp-2 flex-1 text-[15px] font-medium leading-snug text-neutral-950">{campaign.title}</p>
          <span className="shrink-0 rounded-full bg-neutral-950 px-2.5 py-1 text-xs font-medium text-white">{rateLabel(campaign.rate)}</span>
        </div>
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-neutral-500">
          <BrandLogo brand={campaign.brand} size={16} />
          {campaign.brand?.name}
        </p>
        <p className="mt-1 text-xs text-neutral-400">{CONTENT_TYPE_LABELS[campaign.content_type]}</p>
      </div>
    </div>
  )
}

function CreatorTile({ creator }) {
  // Unrecorded stats show only when the record has a real (nonzero) value.
  const views = creator.stats?.views ?? 0
  const eng = creator.stats?.engagement_rate ?? 0
  const meta = [creator.location, (creator.categories ?? []).join(', ')].filter(Boolean).join(' · ')
  return (
    <div className={cn('flex items-center gap-3 p-2 pr-4', tileClass)}>
      <CoverImage seed={creator.id} image={creator.cover_url} className="h-20 w-16 shrink-0 rounded-[20px]" />
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-medium text-neutral-950">{creator.name}</p>
        {meta && <p className="truncate text-xs text-neutral-500">{meta}</p>}
      </div>
      {(views > 0 || eng > 0) && (
        <dl className="grid grid-flow-col gap-x-4 text-right">
          {views > 0 && (
            <div>
              <dt className="text-[11px] text-neutral-500">Views</dt>
              <dd className="text-lg font-medium leading-tight">{formatCompact(views)}</dd>
            </div>
          )}
          {eng > 0 && (
            <div>
              <dt className="text-[11px] text-neutral-500">Eng.</dt>
              <dd className="text-lg font-medium leading-tight">{formatPercent(eng)}</dd>
            </div>
          )}
        </dl>
      )}
    </div>
  )
}
