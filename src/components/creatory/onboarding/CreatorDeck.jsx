// /brand/onboarding/creators?draft=<campaignId> — swipe through the 8 shortlisted creators.
// Invite (→) flies the card right and calls api.inviteCreator; skip (←) flies it left.
// Decisions persist in the onboarding progress record; after 8 we go to the launch screen.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { Check } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { api } from '@/lib/creatory/api'
import { useSession } from '@/lib/creatory/session'
import { Avatar, Button, ErrorState, Spinner } from '../ui'
import { CloseButton, useLeaveSetup } from './common'
import { ShortlistCard, ShortlistCardSkeleton } from './ShortlistCard'
import { loadProgress, patchProgress, pickShortlist } from './store'

const cardVariants = {
  enter: { opacity: 0, scale: 0.97, y: 14 },
  center: {
    opacity: 1,
    scale: 1,
    y: 0,
    x: 0,
    rotate: 0,
    transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] },
  },
  exit: (dir) => ({
    opacity: 0,
    x: dir > 0 ? '75%' : '-75%',
    rotate: dir > 0 ? 9 : -7,
    transition: { duration: 0.34, ease: 'easeIn' },
  }),
}

function Bench({ shortlist, byId, decisions, current }) {
  const invited = shortlist.filter((id) => decisions[id] === 'invited').length
  return (
    <div className="mt-7">
      <ul className="flex flex-wrap justify-center gap-2.5 sm:gap-4" aria-label="Your bench">
        {shortlist.map((id, i) => {
          const c = byId[id]
          const d = decisions[id]
          const isCurrent = id === current
          return (
            <motion.li
              key={id}
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{
                delay: i * 0.06,
                type: 'spring',
                stiffness: 420,
                damping: 22,
              }}
              className="relative"
              aria-label={`${c?.name ?? 'Creator'}: ${d === 'invited' ? 'invited' : d === 'skipped' ? 'skipped' : isCurrent ? 'now showing' : 'up next'}`}
            >
              <span
                className={cn(
                  'flex rounded-full p-[3px] transition-all duration-300',
                  isCurrent && 'bg-neutral-950 shadow-[0_0_0_4px_rgba(255,255,255,0.85)]',
                  d === 'invited' && 'bg-white',
                  !d && !isCurrent && 'border-2 border-dashed border-neutral-900/15 p-px',
                  d === 'skipped' && 'opacity-45 grayscale',
                )}
              >
                {c ? <Avatar name={c.name} color={c.avatar_color} src={c.cover_url ?? undefined} size={46} className="rounded-full ring-2 ring-white" /> : <span className="block size-[46px] rounded-full bg-white/60" />}
              </span>
              <AnimatePresence>
                {d === 'invited' && (
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 20 }}
                    className="absolute -bottom-0.5 -right-0.5 grid size-5 place-items-center rounded-md bg-neutral-950 text-white ring-2 ring-white"
                  >
                    <Check className="size-3" strokeWidth={3} aria-hidden />
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.li>
          )
        })}
      </ul>
      <p className="mt-3 text-center text-sm text-neutral-500" aria-live="polite">
        {invited ? `${invited} of ${shortlist.length} on your bench` : 'Your bench fills as you pick'}
      </p>
    </div>
  )
}

export default function CreatorDeck() {
  const { user } = useSession()
  const search = useSearch({ strict: false })
  const navigate = useNavigate()
  const qc = useQueryClient()
  const leave = useLeaveSetup()
  const progress = useMemo(() => loadProgress(user.id), [user.id])
  const draft = search.draft || progress.campaign_id
  const [decisions, setDecisions] = useState(() => (progress.campaign_id === draft ? (progress.decisions ?? {}) : {}))
  const [dir, setDir] = useState(1)
  const busy = useRef(false)

  useEffect(() => {
    if (!draft) navigate({ to: '/brand/onboarding', replace: true })
  }, [draft, navigate])

  const campaignQ = useQuery({
    queryKey: ['campaign', draft],
    queryFn: () => api.getCampaign({ campaign_id: draft }),
    enabled: !!draft,
  })
  const creatorsQ = useQuery({
    queryKey: ['creators', 'onboarding'],
    queryFn: () => api.listCreators(),
  })

  const byId = useMemo(() => Object.fromEntries((creatorsQ.data?.creators ?? []).map((c) => [c.id, c])), [creatorsQ.data])
  const shortlist = useMemo(() => {
    const stored = progress.campaign_id === draft ? progress.shortlist : null
    if (stored?.length) return stored.filter((id) => byId[id] || !creatorsQ.data)
    if (!creatorsQ.data || !campaignQ.data) return []
    return pickShortlist(creatorsQ.data.creators, campaignQ.data.campaign.categories)
  }, [progress, draft, byId, creatorsQ.data, campaignQ.data])

  const currentId = shortlist.find((id) => !decisions[id])
  const current = currentId ? byId[currentId] : null
  const remaining = shortlist.filter((id) => !decisions[id]).length
  const finished = shortlist.length > 0 && remaining === 0

  const record = useCallback(
    (id, decision) => {
      setDecisions((d) => {
        const next = { ...d, [id]: decision }
        patchProgress(user.id, {
          campaign_id: draft,
          shortlist,
          decisions: next,
        })
        return next
      })
    },
    [user.id, draft, shortlist],
  )

  const invite = useMutation({
    mutationFn: (creator) => api.inviteCreator({ campaign_id: draft, creator_id: creator.id }),
    onSuccess: (_r, creator) => {
      setDir(1)
      record(creator.id, 'invited')
      qc.invalidateQueries({ queryKey: ['applications'] })
    },
    onError: (err) => toast.error(err?.message ?? 'Could not send that invite. Try again.'),
    onSettled: () => {
      busy.current = false
    },
  })

  const doInvite = useCallback(() => {
    if (!current || busy.current) return
    busy.current = true
    invite.mutate(current)
  }, [current, invite])
  const doSkip = useCallback(() => {
    if (!current || busy.current) return
    setDir(-1)
    record(current.id, 'skipped')
  }, [current, record])

  useEffect(() => {
    const onKey = (e) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || e.target?.isContentEditable) return
      if (document.querySelector('[role="dialog"]')) return
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        doInvite()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        doSkip()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [doInvite, doSkip])

  useEffect(() => {
    if (!finished) return
    const t = setTimeout(() => navigate({ to: '/brand/onboarding/launch', search: { draft } }), 700)
    return () => clearTimeout(t)
  }, [finished, draft, navigate])

  const loading = creatorsQ.isLoading || campaignQ.isLoading
  const error = creatorsQ.error || campaignQ.error

  return (
    <div className="creatory-bg min-h-screen overflow-x-clip pb-20">
      <div className="fixed left-3 top-3 z-20 sm:left-5 sm:top-5">
        <CloseButton onClick={leave.ask} />
      </div>
      <header className="mx-auto max-w-[760px] px-5 pt-16 text-center sm:pt-20">
        <motion.h1 initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="text-[28px] font-medium leading-tight tracking-[-0.025em] text-neutral-950 sm:text-[38px]">
          {shortlist.length ? `Almost done. We picked ${shortlist.length} ${shortlist.length === 1 ? 'creator' : 'creators'} that match your niches.` : 'Almost done.'}
        </motion.h1>
        <motion.p initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className="mt-3 text-[15px] text-neutral-500">
          Invite the ones you like and skip the rest. Everyone you invite hears from you the moment you launch.
        </motion.p>
        {loading ? (
          <div className="mt-7 flex justify-center gap-4" aria-hidden>
            {Array.from({ length: 8 }, (_, i) => (
              <span key={i} className="size-[52px] animate-pulse rounded-full bg-white/60" />
            ))}
          </div>
        ) : (
          shortlist.length > 0 && <Bench shortlist={shortlist} byId={byId} decisions={decisions} current={currentId} />
        )}
      </header>

      <main className="relative mx-auto mt-10 max-w-[1180px] px-3 sm:px-6">
        {error ? (
          <ErrorState
            error={error}
            onRetry={() => {
              creatorsQ.refetch()
              campaignQ.refetch()
            }}
          />
        ) : loading ? (
          <ShortlistCardSkeleton />
        ) : shortlist.length === 0 ? (
          <div className="flex flex-col items-center gap-4 py-24 text-center">
            <p className="text-lg font-medium tracking-tight text-neutral-950">No creators match your niches yet</p>
            <Button variant="black" size="lg" onClick={() => navigate({ to: '/brand/onboarding/launch', search: { draft } })}>
              Continue to launch
            </Button>
          </div>
        ) : finished ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center gap-3 py-24 text-sm text-neutral-500" role="status">
            <Spinner className="size-5" />
            Getting your launch ready…
          </motion.div>
        ) : (
          <div className="relative">
            {/* Remaining cards peeking out behind the top one */}
            {remaining > 2 && <div className="absolute inset-x-10 -top-5 h-24 origin-bottom-left -rotate-[1.6deg] rounded-[32px] border border-white/70 bg-white/40 shadow-sm backdrop-blur" aria-hidden />}
            {remaining > 1 && <div className="absolute inset-x-5 -top-2.5 h-24 origin-bottom-left -rotate-[0.8deg] rounded-[32px] border border-white/80 bg-white/60 shadow-sm backdrop-blur" aria-hidden />}
            <AnimatePresence mode="popLayout" custom={dir}>
              {current && (
                <motion.div key={current.id} custom={dir} variants={cardVariants} initial="enter" animate="center" exit="exit" className="relative">
                  <ShortlistCard creator={current} onInvite={doInvite} onSkip={doSkip} inviting={invite.isPending} />
                </motion.div>
              )}
            </AnimatePresence>
            <p className="mt-4 hidden text-center text-xs text-neutral-400 lg:block">
              Tip: press <kbd className="rounded-md border border-neutral-900/10 bg-white/80 px-2 py-0.5 font-sans text-neutral-600">→</kbd> to invite,{' '}
              <kbd className="rounded-md border border-neutral-900/10 bg-white/80 px-2 py-0.5 font-sans text-neutral-600">←</kbd> to skip
            </p>
          </div>
        )}
      </main>
      {leave.modal}
    </div>
  )
}
