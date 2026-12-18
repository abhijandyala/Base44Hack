// Applying with a video on the job page (Phase 5 card 1). The phone checks the length
// (10-60 s) before anything uploads, then uploads with a progress bar while the
// creator keeps the screen open. When the file is in, the video shows as Pending.
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { api } from '@/lib/creatory/api'
import { useSession } from '@/lib/creatory/session'
import { blockedText } from '@/lib/creatory/report-block'
import { readVideoMeta, uploadVideo } from '@/lib/creatory/video-upload'
import { cn } from '@/lib/utils'
import { Button } from '../ui'
import { LegalAcceptCard } from '../legal/LegalAccept'
import { isTermsOutdated, missingDocs } from '@/legal/legal'

const MIN = 10
const MAX = 60
const NOTE = 'rounded-inner px-4 py-3 text-center text-[17px] font-medium'

const STATUS = {
  processing: 'Pending',
  checking: 'Pending',
  ready: 'With the brand',
  approved: 'Approved',
  declined: 'Not picked this time',
  not_picked: 'Not picked this time',
}

// viewer: get_public_posting's viewer (ownership_id, my_submission). Shown only when
// the creator owns the product and may apply.
export function ApplyWithVideo({ viewer, posting }) {
  const { user, refresh: refreshSession } = useSession()
  const qc = useQueryClient()
  const input = useRef(null)
  const [progress, setProgress] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const mine = viewer.my_submission
  const demo = user?.method === 'demo'

  // Leaving the page mid-upload loses it; ask first.
  useEffect(() => {
    if (!busy) return
    const stop = (e) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', stop)
    return () => window.removeEventListener('beforeunload', stop)
  }, [busy])

  // While the check runs (usually seconds), look again every 5 seconds.
  const waiting = mine?.status === 'processing' || mine?.status === 'checking'
  useEffect(() => {
    if (!waiting || demo) return
    const t = setInterval(() => Promise.all([qc.invalidateQueries({ queryKey: ['public-posting', posting.id] }), qc.invalidateQueries({ queryKey: ['job-workspace', posting.id] })]), 5000)
    return () => clearInterval(t)
  }, [waiting, demo, qc, posting.id])

  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['public-posting', posting.id] }), qc.invalidateQueries({ queryKey: ['marketplace'] }), qc.invalidateQueries({ queryKey: ['creator-home'] }), qc.invalidateQueries({ queryKey: ['job-workspace', posting.id] })])

  async function send(file) {
    setError(null)
    setBusy(true)
    setProgress(0)
    try {
      const meta = await readVideoMeta(file)
      if (!meta || !Number.isFinite(meta.duration)) throw new Error("We couldn't read that video. Try another one.")
      if (meta.duration < MIN - 0.5 || meta.duration > MAX + 0.5) throw new Error(`Keep it between ${MIN} and ${MAX} seconds. That one is ${Math.round(meta.duration)}.`)
      const duration_s = Math.round(meta.duration * 10) / 10
      const retry = mine && (mine.status === 'failed_check' || mine.status === 'changes_requested')
      const up = retry
        ? await api.retrySubmission({ submission_id: mine.id, duration_s })
        : await api.createVideoUpload({ purpose: 'submission', posting_id: posting.id, ownership_id: viewer.ownership_id, duration_s })
      const file_url = await uploadVideo(up, file, setProgress)
      if (up.mode !== 'mux') await api.completeVideoUpload({ submission_id: up.submission_id, upload_id: up.upload_id, file_url })
      setProgress(1)
      await refresh()
    } catch (err) {
      // Terms changed since this page loaded: reload them so the accept card shows.
      if (isTermsOutdated(err)) refreshSession(user?.role)
      setError(err?.field_errors?.duration_s ?? blockedText(err) ?? err?.message ?? "That video didn't upload. Try again.")
    } finally {
      setBusy(false)
      setProgress(null)
      if (input.current) input.current.value = ''
    }
  }

  async function withdraw() {
    setError(null)
    setBusy(true)
    try {
      await api.withdrawSubmission({ submission_id: mine.id })
      await refresh()
    } catch (err) {
      setError(err?.message ?? "That didn't work. Try again.")
    } finally {
      setBusy(false)
    }
  }

  const picker = (
    <input
      ref={input}
      type="file"
      accept="video/*"
      className="hidden"
      onChange={(e) => {
        const file = e.target.files?.[0]
        if (file) send(file)
      }}
    />
  )
  const pick = () => input.current?.click()

  if (busy && progress !== null) {
    return (
      <div className="space-y-3" aria-live="polite">
        <p className="text-center text-[17px] font-medium text-neutral-950">Keep this screen open</p>
        <div className="h-3 overflow-hidden rounded-full bg-neutral-900/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
          <div className="h-full rounded-full bg-[#1269C1] transition-[width] duration-300" style={{ width: `${Math.max(4, Math.round(progress * 100))}%` }} />
        </div>
        <p className="text-center text-[17px] text-neutral-800">Uploading {Math.round(progress * 100)}%</p>
      </div>
    )
  }

  const errorNote = error && <p className={cn(NOTE, 'bg-red-50 text-red-700')}>{error}</p>
  const withdrawButton = (
    <Button variant="outline" size="lg" className="w-full" disabled={busy} onClick={withdraw}>
      Withdraw
    </Button>
  )

  // The localhost demo creator can look but not upload: show where its video stands.
  if (demo && mine) return <p className={cn(NOTE, 'bg-[#1269C1]/10 text-[#1269C1]')}>{mine.status === 'uploading' ? 'Upload not finished' : mine.status === 'failed_check' ? "Didn't pass the check" : mine.status === 'changes_requested' ? 'Change requested' : (STATUS[mine.status] ?? 'You sent a video')}</p>
  if (demo) {
    return (
      <Button variant="primary" size="lg" className="w-full" disabled>
        Sign in to apply
      </Button>
    )
  }

  // A new upload, or a new attempt after a failed check or a change request, needs the current
  // terms and creator agreement (Phase 10 card 5; create_video_upload and retry_submission).
  const needsAccept = missingDocs(user, ['terms', 'creator']).length > 0
  if (needsAccept && (!mine || mine.status === 'uploading')) return <LegalAcceptCard documents={['terms', 'creator']} heading="Accept the terms to apply" nested />

  if (!mine) {
    return (
      <div className="space-y-3">
        {picker}
        {errorNote}
        <Button variant="primary" size="lg" className="w-full" disabled={busy} onClick={pick}>
          Apply with a video
        </Button>
      </div>
    )
  }

  if (mine.status === 'uploading') {
    return (
      <div className="space-y-3">
        {picker}
        {errorNote}
        <Button variant="primary" size="lg" className="w-full" disabled={busy} onClick={pick}>
          Finish your upload
        </Button>
        {withdrawButton}
      </div>
    )
  }

  if (mine.status === 'failed_check' || mine.status === 'changes_requested') {
    const failed = mine.status === 'failed_check'
    const problems = failed ? (mine.problems ?? []) : []
    return (
      <div className="space-y-3">
        {picker}
        <div className={cn(NOTE, 'space-y-2 bg-amber-50 text-amber-800')}>
          <p className="font-semibold">{failed ? "Your video didn't pass the check" : 'The brand asked for a change'}</p>
          {problems.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
        {errorNote}
        {needsAccept ? (
          <LegalAcceptCard documents={['terms', 'creator']} heading="Accept the terms to send a new video" nested />
        ) : (
          <Button variant="primary" size="lg" className="w-full" disabled={busy} onClick={pick}>
            {failed ? 'Try again' : 'Send a new video'}
          </Button>
        )}
        {withdrawButton}
      </div>
    )
  }

  const holds = mine.status === 'processing' || mine.status === 'checking' || mine.status === 'ready'
  return (
    <div className="space-y-3">
      <p className={cn(NOTE, 'bg-[#1269C1]/10 text-[#1269C1]')}>{STATUS[mine.status] ?? 'You sent a video'}</p>
      {errorNote}
      {holds && withdrawButton}
    </div>
  )
}
