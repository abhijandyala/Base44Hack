// Review mode (Phase 6 card 2): full screen, the Ready-to-pick queue on the left, the
// video big in the middle, the checks with their evidence, the creator and the brief on
// the right. Approve needs the usage license (DRAFT v1) once per session; Decline needs
// a reason from the fixed list (there is no "negative answer" reason); approving also needs
// the current terms and brand agreement (Phase 10 card 5: it pays from the brand's wallet,
// so the accept card sits in the license and bulk dialogs); one change per
// video, tied to a brief item; Message creator. Decisions wait 5 seconds with Undo, then
// send, and the next video opens. Keys: Space A D R M J K ?
// UI rules: full width, only main text and visuals, card rule.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { BadgeCheck, Check, CircleHelp, Keyboard, MessageSquare, RotateCcw, ShieldAlert, ThumbsDown, UserRound, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { errorToast } from '@/lib/creatory/error-toast'

import { api } from '@/lib/creatory/api'
import { formatMoney } from '@/lib/creatory/format'
import { cn } from '@/lib/utils'
import { LICENSE_TEXT, LICENSE_VERSION } from '@/legal/license'
import { isTermsOutdated, missingDocs } from '@/legal/legal'
import { LegalAcceptCard } from '../legal/LegalAccept'
import { Button, ErrorState, Modal, Skeleton } from '../ui'
import AnswerActions from './AnswerActions'
import { VideoPreview } from '../VideoPreview'
import { SafetyMenu } from '../ReportBlock'
import { useSession } from '@/lib/creatory/session'
import { canReport } from '@/lib/creatory/report-block'
import { fitLine } from './PostingVideos'

const CARD = 'rounded-card border border-white/80 bg-white/90 p-6 shadow-sm'
const UNDO_MS = 5000
export const DECLINE_REASONS = [
  ['does_not_follow_brief', "It doesn't follow the brief"],
  ['product_not_shown', "The product isn't shown"],
  ['question_not_answered', "The question isn't answered"],
  ['poor_audio_or_video', 'The sound or picture is too poor to use'],
  ['not_the_right_item', "It's not the right item"],
  ['duplicate', 'It repeats a video we already have'],
  ['inappropriate', "It's inappropriate"],
]
const REASON_LABEL = Object.fromEntries(DECLINE_REASONS)
const DONE_LINE = {
  approved: () => 'Approved',
  declined: (d) => `Declined: ${REASON_LABEL[d?.reason_code] ?? 'no reason'}`,
  changes_requested: (d) => `Waiting on their change: ${d?.brief_item ?? ''}`,
  not_picked: () => 'Not picked',
}
const KEYS = [
  ['Space', 'Play or pause'],
  ['A', 'Approve'],
  ['D', 'Decline'],
  ['R', 'Request a change'],
  ['M', 'Message the creator'],
  ['J / K', 'Next / previous video'],
  ['?', 'These shortcuts'],
]
const money = (cents) => formatMoney((cents ?? 0) / 100)
const LICENSE_KEY = `creatory-license-${LICENSE_VERSION}`
const licenseAccepted = () => {
  try {
    return sessionStorage.getItem(LICENSE_KEY) === 'yes'
  } catch {
    return false
  }
}

export default function VideoReview() {
  const { submissionId } = useParams({ strict: false })
  const navigate = useNavigate()
  const { user, refresh: refreshSession } = useSession()
  const qc = useQueryClient()
  const rootRef = useRef(null)
  const [modal, setModal] = useState(null) // license | decline | changes | message | help | bulk
  const [pending, setPending] = useState(null) // { id, action, body, name, timer, toastId }
  const pendingRef = useRef(null)
  const [selected, setSelected] = useState(() => new Set())
  const [afterLicense, setAfterLicense] = useState(null)

  const q = useQuery({
    queryKey: ['submission-review', submissionId],
    queryFn: () => api.getSubmissionPreview({ submission_id: submissionId }),
    refetchInterval: 50 * 60 * 1000, // the signed link lasts an hour
    retry: (n, err) => !['not_found', 'invalid_state'].includes(err?.code) && n < 2,
  })
  const v = q.data
  const postingId = v?.posting?.id
  const queue = useQuery({
    queryKey: ['posting-submissions', postingId, 'ready'],
    queryFn: () => api.listPostingSubmissions({ posting_id: postingId, stage: 'ready' }),
    enabled: !!postingId,
  })
  const items = useMemo(() => (queue.data?.items ?? []).filter((s) => s.id !== pending?.id), [queue.data, pending])
  const index = items.findIndex((s) => s.id === submissionId)

  const open = useCallback((id) => navigate({ to: '/brand/videos/$submissionId', params: { submissionId: id }, replace: true }), [navigate])
  const step = useCallback(
    (dir) => {
      if (!items.length) return
      const next = index < 0 ? items[0] : items[(index + dir + items.length) % items.length]
      if (next && next.id !== submissionId) open(next.id)
    },
    [items, index, submissionId, open],
  )

  const refresh = useCallback(() => {
    qc.invalidateQueries({ queryKey: ['posting-submissions', postingId] })
    qc.invalidateQueries({ queryKey: ['submission-review'] })
    qc.invalidateQueries({ queryKey: ['posting', postingId] })
  }, [qc, postingId])

  // Sends a held decision now.
  const commit = useCallback(
    async (p) => {
      if (!p) return
      clearTimeout(p.timer)
      if (pendingRef.current?.id === p.id) pendingRef.current = null
      setPending((cur) => (cur?.id === p.id ? null : cur))
      try {
        await api.reviewSubmissionV1({ submission_id: p.id, action: p.action, ...p.body })
      } catch (err) {
        // Terms changed since this page loaded: reload them so the accept card shows.
        if (isTermsOutdated(err)) refreshSession(user?.role)
        errorToast(err, `${p.name}: `)
      }
      refresh()
    },
    [refresh, refreshSession, user?.role],
  )
  // Leaving the page sends whatever is still waiting.
  useEffect(() => () => pendingRef.current && commit(pendingRef.current), [commit])

  const decide = useCallback(
    (action, body, verb) => {
      if (!v) return
      if (pendingRef.current) commit(pendingRef.current)
      const name = v.creator.first_name
      const p = { id: v.submission_id, action, body, name }
      p.timer = setTimeout(() => commit(p), UNDO_MS)
      pendingRef.current = p
      setPending(p)
      toast(`${verb} ${name}`, {
        duration: UNDO_MS,
        action: {
          label: 'Undo',
          onClick: () => {
            clearTimeout(p.timer)
            pendingRef.current = null
            setPending(null)
            open(p.id)
          },
        },
      })
      const rest = items.filter((s) => s.id !== v.submission_id)
      const next = rest[Math.min(Math.max(index, 0), rest.length - 1)]
      if (next) open(next.id)
    },
    [v, items, index, commit, open],
  )

  const canDecide = !!v && v.can_decide && v.status === 'ready' && pending?.id !== v.submission_id
  const brandId = v?.posting?.brand_id
  const legalMissing = missingDocs(user, ['terms', 'brand'], { brand_id: brandId }).length > 0
  const approve = useCallback(() => {
    if (!canDecide || !v.can_approve || v.creatory_checking) return
    if (!licenseAccepted() || legalMissing) {
      setAfterLicense(() => () => decide('approve', { license_version: LICENSE_VERSION }, 'Approved'))
      setModal('license')
      return
    }
    decide('approve', { license_version: LICENSE_VERSION }, 'Approved')
  }, [canDecide, v, decide, legalMissing])

  const togglePlay = useCallback(() => {
    const el = rootRef.current?.querySelector('video')
    if (!el) return
    if (el.paused) el.play().catch(() => {})
    else el.pause()
  }, [])

  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
      if (modal) return
      // The ⋯ menu or its Report / Block dialog is open: keys belong to it.
      if (document.querySelector('[role="dialog"], [role="menu"]')) return
      const k = e.key.toLowerCase()
      if (e.key === ' ') {
        e.preventDefault()
        togglePlay()
      } else if (k === 'a') approve()
      else if (k === 'd' && canDecide) setModal('decline')
      else if (k === 'r' && canDecide && !v.revision_used) setModal('changes')
      else if (k === 'm' && v && !v.read_only) setModal('message')
      else if (k === 'j') step(1)
      else if (k === 'k') step(-1)
      else if (e.key === '?' || (e.key === '/' && e.shiftKey)) setModal('help')
      else if (e.key === 'Escape' && postingId) navigate({ to: '/brand/postings/$postingId', params: { postingId } })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [modal, approve, canDecide, v, step, togglePlay, navigate, postingId])

  const close = () => setModal(null)

  return (
    <div ref={rootRef} className="fixed inset-0 z-40 flex flex-col bg-[#f3f5f8]">
      <header className="flex h-16 shrink-0 items-center gap-4 border-b border-neutral-200/70 bg-white/80 px-4 backdrop-blur sm:px-6">
        {postingId ? (
          <Link to="/brand/postings/$postingId" params={{ postingId }} aria-label="Close review" className="grid size-10 place-items-center rounded-full hover:bg-neutral-100">
            <X className="size-5" aria-hidden />
          </Link>
        ) : (
          <Link to="/brand/postings" aria-label="Close review" className="grid size-10 place-items-center rounded-full hover:bg-neutral-100">
            <X className="size-5" aria-hidden />
          </Link>
        )}
        <h1 className="min-w-0 flex-1 truncate text-[19px] font-medium tracking-tight text-neutral-950">{v ? `“${v.posting.question_text}”` : 'Review'}</h1>
        {v && <p className="hidden text-[17px] text-neutral-800 sm:block">{v.posting.approved_count} of {v.posting.answers_wanted} picked</p>}
        {v && !v.read_only && (
          <SafetyMenu
            label="Video options"
            report={canReport(user, { creator_id: v.creator?.id }) ? { kind: 'submission', id: v.submission_id } : null}
            block={v.creator?.id && v.posting?.brand_id && v.creator.id !== user?.creator_id ? { as: 'brand', target: { brand_id: v.posting.brand_id, creator_id: v.creator.id }, name: v.creator.first_name } : null}
          />
        )}
        <button type="button" onClick={() => setModal('help')} aria-label="Keyboard shortcuts" className="grid size-10 place-items-center rounded-full hover:bg-neutral-100">
          <Keyboard className="size-5" aria-hidden />
        </button>
      </header>

      {q.isPending ? (
        <div className="grid flex-1 gap-4 p-4 lg:grid-cols-[360px_minmax(0,1fr)_360px]">
          <Skeleton className="rounded-card bg-white/70" />
          <Skeleton className="rounded-card bg-white/70" />
          <Skeleton className="rounded-card bg-white/70" />
        </div>
      ) : q.isError ? (
        <div className="p-6">
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto p-4 lg:grid-cols-[360px_minmax(0,1fr)_360px] lg:content-stretch lg:overflow-hidden">
          <Queue v={v} items={items} current={submissionId} onOpen={open} selected={selected} setSelected={setSelected} onBulk={() => setModal('bulk')} />
          <Center v={v} pending={pending} canDecide={canDecide} onApprove={approve} onModal={setModal} />
          <SidePanel v={v} />
        </div>
      )}

      <LicenseModal
        open={modal === 'license'}
        onClose={close}
        brandId={brandId}
        legalMissing={legalMissing}
        onAccept={() => {
          try {
            sessionStorage.setItem(LICENSE_KEY, 'yes')
          } catch {
            /* private mode: ask again next time */
          }
          close()
          afterLicense?.()
          setAfterLicense(null)
        }}
      />
      <DeclineModal open={modal === 'decline'} onClose={close} name={v?.creator.first_name} onConfirm={(body) => { close(); decide('decline', body, 'Declined') }} />
      <ChangesModal open={modal === 'changes'} onClose={close} v={v} onConfirm={(body) => { close(); decide('request_changes', body, 'Asked for a change from') }} />
      <MessageModal open={modal === 'message'} onClose={close} v={v} />
      <BulkModal open={modal === 'bulk'} onClose={close} v={v} legalMissing={legalMissing} items={items.filter((s) => selected.has(s.id) && !s.creatory_checking)} onDone={() => { setSelected(new Set()); close(); refresh() }} />
      <Modal open={modal === 'help'} onClose={close} title="Shortcuts">
        <ul className="space-y-3">
          {KEYS.map(([k, label]) => (
            <li key={k} className="flex items-center justify-between gap-4 text-[17px] text-neutral-900">
              {label}
              <kbd className="rounded-thumb border border-neutral-300 bg-neutral-50 px-3 py-1 font-sans text-[16px] font-medium">{k}</kbd>
            </li>
          ))}
        </ul>
      </Modal>
    </div>
  )
}

function Queue({ v, items, current, onOpen, selected, setSelected, onBulk }) {
  const picks = items.filter((s) => selected.has(s.id) && !s.creatory_checking)
  const total = picks.reduce((sum, s) => sum + (s.total_cents ?? 0), 0)
  const toggle = (id) =>
    setSelected((cur) => {
      const next = new Set(cur)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  return (
    <aside className={cn(CARD, 'flex flex-col gap-4 p-4 lg:min-h-0 lg:overflow-hidden')}>
      <h2 className="px-2 text-[19px] font-medium tracking-tight text-neutral-950">Ready to pick · {items.length}</h2>
      {items.length === 0 ? (
        <p className="px-2 text-[17px] text-neutral-700">Nothing else is waiting.</p>
      ) : (
        <ul className="-mx-1 flex gap-2 overflow-x-auto px-1 lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-y-auto">
          {items.map((s) => (
            <li key={s.id} className="shrink-0 lg:shrink">
              <div className={cn('flex items-center gap-3 rounded-inner p-2 transition', s.id === current ? 'bg-neutral-950 text-white' : 'hover:bg-neutral-100')}>
                {v.can_approve && !s.creatory_checking && (
                  <input type="checkbox" aria-label={`Select ${s.creator.first_name}`} checked={selected.has(s.id)} onChange={() => toggle(s.id)} className="size-5 shrink-0 accent-[#1269C1]" />
                )}
                <button type="button" onClick={() => onOpen(s.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  {s.creator.photo_url ? <img src={s.creator.photo_url} alt="" className="size-11 shrink-0 rounded-full object-cover" /> : <span className="grid size-11 shrink-0 place-items-center rounded-full bg-neutral-200 text-neutral-600"><UserRound className="size-5" aria-hidden /></span>}
                  <span className="min-w-0">
                    <span className="block truncate text-[17px] font-medium">{s.creator.first_name}</span>
                    {fitLine(s.creator.fit) && <span className={cn('block truncate text-[15px]', s.id === current ? 'text-white/80' : 'text-neutral-700')}>{fitLine(s.creator.fit)}</span>}
                  </span>
                  {s.creatory_checking && <ShieldAlert className={cn('ml-auto size-5 shrink-0', s.id === current ? 'text-white/80' : 'text-amber-700')} aria-label="Creatory is checking this video" />}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {picks.length > 0 && (
        <Button variant="primary" className="w-full" onClick={onBulk}>
          Approve {picks.length} · {money(total)}
        </Button>
      )}
    </aside>
  )
}

function Center({ v, pending, canDecide, onApprove, onModal }) {
  const done = DONE_LINE[v.status]
  return (
    <section className="flex flex-col items-center gap-4 lg:min-h-0 lg:overflow-y-auto">
      <div className="w-full max-w-[min(100%,calc((100vh-16rem)*9/16))] min-w-[260px]">
        {v.playback ? (
          <VideoPreview playback={v.playback} />
        ) : (
          <div className="grid aspect-[9/16] w-full place-items-center rounded-card bg-neutral-200 text-[19px] font-medium text-neutral-600">No video file</div>
        )}
      </div>
      {v.read_only ? (
        <p className="rounded-inner bg-white px-5 py-3 text-[17px] text-neutral-800">Demo video: you can look, not decide.</p>
      ) : pending?.id === v.submission_id ? (
        <p className="text-[17px] text-neutral-800">Sending in a moment…</p>
      ) : done ? (
        <div className="space-y-4">
          <p className="rounded-inner bg-white px-5 py-3 text-[17px] font-medium text-neutral-900">{done(v.decision)}</p>
          {v.decision?.answer && <AnswerActions answer={v.decision.answer} postingId={v.posting.id} />}
        </div>
      ) : (
        <div className="flex flex-wrap justify-center gap-3">
          {/* Flagged and waiting for a founder: approve is refused until then (can_approve false). */}
          {v.creatory_checking && (
            <p className="flex w-full items-center justify-center gap-2 rounded-inner bg-amber-50 px-5 py-3 text-[17px] font-medium text-amber-800">
              <ShieldAlert className="size-5 shrink-0" aria-hidden /> Creatory is checking this video
            </p>
          )}
          {v.can_approve && !v.creatory_checking && (
            <Button variant="primary" leftIcon={Check} disabled={!canDecide} onClick={onApprove}>
              Approve · {money(v.posting.total_cents)} <Key k="A" dark />
            </Button>
          )}
          <Button variant="outline" leftIcon={ThumbsDown} disabled={!canDecide} onClick={() => onModal('decline')}>
            Decline <Key k="D" />
          </Button>
          <Button variant="outline" leftIcon={RotateCcw} disabled={!canDecide || v.revision_used} onClick={() => onModal('changes')}>
            {v.revision_used ? 'Change already used' : 'Request a change'} <Key k="R" />
          </Button>
          <Button variant="outline" leftIcon={MessageSquare} onClick={() => onModal('message')}>
            Message <Key k="M" />
          </Button>
        </div>
      )}
    </section>
  )
}

const Key = ({ k, dark }) => <kbd className={cn('ml-1 rounded-thumb border px-1.5 font-sans text-[13px]', dark ? 'border-white/30 text-white/80' : 'border-neutral-300 text-neutral-500')}>{k}</kbd>

function SidePanel({ v }) {
  const line = fitLine(v.creator.fit)
  const brief = v.posting.brief ?? {}
  return (
    <aside className="flex flex-col gap-4 lg:min-h-0 lg:overflow-y-auto">
      <section className={cn(CARD, 'space-y-4')}>
        <div className="flex items-center gap-4">
          {v.creator.photo_url ? <img src={v.creator.photo_url} alt="" className="size-14 rounded-full object-cover" /> : <span className="grid size-14 place-items-center rounded-full bg-neutral-100 text-neutral-500"><UserRound className="size-6" aria-hidden /></span>}
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[22px] font-medium tracking-tight text-neutral-950">
              {v.creator.first_name}
              {v.creator.fit?.proof === 'verified' && <BadgeCheck className="size-5 text-[#1269C1]" aria-label="Proof verified" />}
            </p>
            {line && <p className="text-[17px] text-neutral-800">{line}</p>}
          </div>
        </div>
        {(v.creator.fit?.rules ?? []).filter((r) => r.result !== 'unknown').map((r) => (
          <p key={r.attribute} className={cn('text-[17px]', r.result === 'meets' ? 'text-neutral-900' : 'text-amber-800')}>
            {r.result === 'meets' ? '✓' : '✗'} {r.attribute.replace(/_/g, ' ')} {r.op} {String(r.want)}
          </p>
        ))}
      </section>

      <section className={cn(CARD, 'space-y-3')}>
        <h2 className="text-[19px] font-medium tracking-tight text-neutral-950">Checks</h2>
        {v.checklist.length === 0 ? (
          <p className="text-[17px] text-neutral-700">No checks recorded.</p>
        ) : (
          <ul className="space-y-3">
            {v.checklist.map((c) => (
              <li key={c.criterion} className="flex gap-3">
                <span className={cn('mt-0.5 grid size-6 shrink-0 place-items-center rounded-full', c.status === 'pass' ? 'bg-[#1269C1] text-white' : c.status === 'fail' ? 'bg-red-600 text-white' : 'bg-amber-100 text-amber-800')}>
                  {c.status === 'pass' ? <Check className="size-4" aria-hidden /> : c.status === 'fail' ? <X className="size-4" aria-hidden /> : <CircleHelp className="size-4" aria-hidden />}
                </span>
                <span className="min-w-0 text-[17px] text-neutral-900">
                  {c.label}
                  {c.person_checks ? <span className="block text-amber-800">A person checks this</span> : c.evidence?.quote || c.evidence?.t_ms != null ? (
                    <span className="block text-neutral-700">{[c.evidence.t_ms != null ? `at ${Math.round(c.evidence.t_ms / 1000)} s` : null, c.evidence.quote].filter(Boolean).join(' · ')}</span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={cn(CARD, 'space-y-4')}>
        <h2 className="text-[19px] font-medium tracking-tight text-neutral-950">The brief</h2>
        <BriefList title="Must show" list={brief.requirements} />
        <BriefList title="Shot list" list={brief.shot_list} />
        <BriefList title="Avoid" list={brief.avoid} />
      </section>
    </aside>
  )
}

function BriefList({ title, list }) {
  if (!list?.length) return null
  return (
    <div className="space-y-1">
      <p className="text-[17px] font-medium text-neutral-950">{title}</p>
      <ul className="list-disc space-y-1 pl-5 text-[17px] text-neutral-800">
        {list.map((x) => <li key={x}>{x}</li>)}
      </ul>
    </div>
  )
}

// legalMissing: this login hasn't accepted the current terms and brand agreement for this
// brand yet; the accept card comes first and "I accept" waits for it.
function LicenseModal({ open, onClose, onAccept, brandId, legalMissing }) {
  return (
    <Modal open={open} onClose={onClose} title="Usage license" size="lg" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={legalMissing} onClick={onAccept}>I accept</Button></>}>
      <LegalAcceptCard documents={['terms', 'brand']} brand_id={brandId} heading="Accept the terms to approve" nested className="mb-4" />
      <div className="space-y-3 whitespace-pre-wrap text-[16px] leading-relaxed text-neutral-900">{LICENSE_TEXT.replace(/^# /m, '').replace(/\*\*/g, '')}</div>
    </Modal>
  )
}

function DeclineModal({ open, onClose, name, onConfirm }) {
  const [reason, setReason] = useState(null)
  const [note, setNote] = useState('')
  useEffect(() => {
    if (open) {
      setReason(null)
      setNote('')
    }
  }, [open])
  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.target?.tagName === 'TEXTAREA') return
      const i = Number(e.key) - 1
      if (i >= 0 && i < DECLINE_REASONS.length) setReason(DECLINE_REASONS[i][0])
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Decline ${name ?? ''}`}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!reason} onClick={() => onConfirm({ reason_code: reason, ...(note.trim() ? { note: note.trim() } : {}) })}>Decline</Button></>}
    >
      <div role="radiogroup" aria-label="Reason" className="space-y-2">
        {DECLINE_REASONS.map(([code, label], i) => (
          <button key={code} type="button" role="radio" aria-checked={reason === code} onClick={() => setReason(code)} className={cn('flex w-full items-center gap-3 rounded-inner border px-4 py-3 text-left text-[17px] transition', reason === code ? 'border-neutral-950 bg-neutral-950 text-white' : 'border-neutral-200 hover:bg-neutral-50')}>
            <span className={cn('grid size-7 place-items-center rounded-thumb text-[15px]', reason === code ? 'bg-white/20' : 'bg-neutral-100')}>{i + 1}</span>
            {label}
          </button>
        ))}
      </div>
      <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={3} placeholder="Add a note for them (optional)" className="mt-4 w-full rounded-inner border border-neutral-200 p-3 text-[17px] outline-none focus:border-neutral-400" />
    </Modal>
  )
}

function ChangesModal({ open, onClose, v, onConfirm }) {
  const items = useMemo(() => [...(v?.posting.brief?.requirements ?? []), ...(v?.posting.brief?.shot_list ?? [])], [v])
  const [pick, setPick] = useState(null)
  const [note, setNote] = useState('')
  useEffect(() => {
    if (open) {
      setPick(null)
      setNote('')
    }
  }, [open])
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Ask for one change"
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={pick === null || note.trim().length < 3} onClick={() => onConfirm({ brief_item: pick, note: note.trim() })}>Send</Button></>}
    >
      <p className="mb-3 text-[17px] text-neutral-900">You can ask once. Which part of the brief needs fixing?</p>
      <div role="radiogroup" aria-label="Brief item" className="space-y-2">
        {items.map((label, i) => (
          <button key={`${i}-${label}`} type="button" role="radio" aria-checked={pick === i} onClick={() => setPick(i)} className={cn('w-full rounded-inner border px-4 py-3 text-left text-[17px] transition', pick === i ? 'border-neutral-950 bg-neutral-950 text-white' : 'border-neutral-200 hover:bg-neutral-50')}>
            {label}
          </button>
        ))}
      </div>
      <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={3} placeholder="What should they change?" className="mt-4 w-full rounded-inner border border-neutral-200 p-3 text-[17px] outline-none focus:border-neutral-400" />
    </Modal>
  )
}

function MessageModal({ open, onClose, v }) {
  const [body, setBody] = useState('')
  useEffect(() => {
    if (open) setBody('')
  }, [open])
  const send = useMutation({
    mutationFn: () => api.sendMessage({ as: 'brand', brand_id: v.posting.brand_id, creator_id: v.creator.id, body, posting_id: v.posting.id, submission_id: v.submission_id }),
    onSuccess: () => {
      toast.success(`Sent to ${v.creator.first_name}`)
      onClose()
    },
    onError: (err) => errorToast(err),
  })
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Message ${v?.creator.first_name ?? ''}`}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="primary" loading={send.isPending} disabled={!body.trim()} onClick={() => send.mutate()}>Send</Button></>}
    >
      <textarea autoFocus value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} rows={5} placeholder="Write a message" className="w-full rounded-inner border border-neutral-200 p-3 text-[17px] outline-none focus:border-neutral-400" />
    </Modal>
  )
}

function BulkModal({ open, onClose, v, items, onDone, legalMissing }) {
  const { user, refresh: refreshSession } = useSession()
  const total = items.reduce((sum, s) => sum + (s.total_cents ?? 0), 0)
  const [agreed, setAgreed] = useState(licenseAccepted())
  useEffect(() => {
    if (open) setAgreed(licenseAccepted())
  }, [open])
  const run = useMutation({
    mutationFn: () => api.approveSubmissions({ posting_id: v.posting.id, submission_ids: items.map((s) => s.id), license_version: LICENSE_VERSION, expected_total_cents: total }),
    onSuccess: (out) => {
      try {
        sessionStorage.setItem(LICENSE_KEY, 'yes')
      } catch {
        /* ignore */
      }
      toast.success(`Approved ${out.approved.length}${out.failed.length ? ` · ${out.failed.length} not approved` : ''}`)
      if (out.failed.some((f) => f.reason === 'insufficient_funds')) errorToast({ reason: 'insufficient_funds', message: 'Your wallet doesn’t have enough for the rest. Add money first.' })
      onDone()
    },
    onError: (err) => {
      if (isTermsOutdated(err)) refreshSession(user?.role)
      toast.error(err.message)
    },
  })
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Approve ${items.length} videos`}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="primary" loading={run.isPending} disabled={!agreed || !items.length || legalMissing} onClick={() => run.mutate()}>Approve · {money(total)}</Button></>}
    >
      {v?.posting && <LegalAcceptCard documents={['terms', 'brand']} brand_id={v.posting.brand_id} heading="Accept the terms to approve" nested className="mb-4" />}
      <ul className="space-y-2">
        {items.map((s) => (
          <li key={s.id} className="flex items-center justify-between text-[17px] text-neutral-900">
            {s.creator.first_name}
            <span>{money(s.total_cents)}</span>
          </li>
        ))}
        <li className="flex items-center justify-between border-t border-neutral-200 pt-3 text-[19px] font-medium text-neutral-950">
          Total
          <span>{money(total)}</span>
        </li>
      </ul>
      <label className="mt-4 flex items-start gap-3 text-[17px] text-neutral-900">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-1 size-5 accent-[#1269C1]" />
        I accept the usage license for these videos.
      </label>
    </Modal>
  )
}
