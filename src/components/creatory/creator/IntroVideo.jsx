// Intro video (Phase 4 card 4): a 10-20 s upright hello that plays inline on the
// profile. The recorder checks length and orientation on the phone, then uploads:
// straight to Mux (PUT to a one-time URL) or, in dev video mode, to Base44 storage
// followed by complete_video_upload. The current intro stays until the new one is ready.
import { Camera, RotateCcw, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api } from '@/lib/creatory/api'
import { cn } from '@/lib/utils'
import { Button, Spinner } from '../ui'

export const INTRO_MIN = 10
export const INTRO_MAX = 20

// Plays HLS natively on Safari/iOS and through hls.js elsewhere; a plain file as is.
export function IntroPlayer({ playback, className }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!el || !playback) return
    if (playback.kind !== 'hls' || el.canPlayType('application/vnd.apple.mpegurl')) {
      el.src = playback.url
      return
    }
    let hls
    let cancelled = false
    import('hls.js').then(({ default: Hls }) => {
      if (cancelled) return
      if (!Hls.isSupported()) {
        el.src = playback.url
        return
      }
      hls = new Hls()
      hls.loadSource(playback.url)
      hls.attachMedia(el)
    })
    return () => {
      cancelled = true
      hls?.destroy()
    }
  }, [playback])
  if (!playback) return null
  return (
    <video
      ref={ref}
      poster={playback.poster ?? undefined}
      controls
      playsInline
      preload="metadata"
      className={cn('aspect-[9/16] w-full rounded-inner bg-neutral-900 object-cover', className)}
    />
  )
}

// Length and size of a picked video, read on the phone before anything uploads.
function readMeta(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const v = document.createElement('video')
    v.preload = 'metadata'
    v.muted = true
    const done = (meta) => {
      URL.revokeObjectURL(url)
      resolve(meta)
    }
    v.onloadedmetadata = () => done({ duration: v.duration, width: v.videoWidth, height: v.videoHeight })
    v.onerror = () => done(null)
    setTimeout(() => done(null), 10_000)
    v.src = url
  })
}

function putWithProgress(url, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total)
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error('upload failed')))
    xhr.onerror = () => reject(new Error('upload failed'))
    xhr.send(file)
  })
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

// `intro` is { status, playback, processing, error } from get_me. `reload` returns
// the latest intro (it's polled while Mux processes); `onChange` gets the new one.
export function IntroRecorder({ intro, reload, onChange, className }) {
  const [phase, setPhase] = useState('idle') // idle | checking | uploading | processing
  const [progress, setProgress] = useState(null)
  const [error, setError] = useState(null)
  const [removing, setRemoving] = useState(false)
  const ready = intro?.status === 'ready' && intro.playback
  const busy = phase !== 'idle'

  const pick = async (file) => {
    if (!file) return
    setError(null)
    setPhase('checking')
    try {
      const meta = await readMeta(file)
      if (!meta || !Number.isFinite(meta.duration)) throw new Error("We couldn't read that video. Try recording it again.")
      if (meta.duration < INTRO_MIN - 0.5 || meta.duration > INTRO_MAX + 0.5) throw new Error(`Keep it between ${INTRO_MIN} and ${INTRO_MAX} seconds. That one is ${Math.round(meta.duration)}.`)
      if (meta.width && meta.height && meta.width > meta.height) throw new Error('Record it upright, in portrait.')
      const up = await api.createVideoUpload({
        purpose: 'intro',
        duration_s: Math.round(meta.duration * 10) / 10,
        ...(meta.width && meta.height ? { width: meta.width, height: meta.height } : {}),
      })
      setPhase('uploading')
      if (up.mode === 'mux') {
        setProgress(0)
        await putWithProgress(up.upload_url, file, setProgress)
        setPhase('processing')
        for (let i = 0; i < 60; i++) {
          await wait(3000)
          const next = await reload()
          if (next?.error) throw new Error("That video didn't process. Try again.")
          if (next?.status === 'ready' && !next.processing) {
            onChange(next)
            break
          }
        }
      } else {
        if (up.max_bytes && file.size > up.max_bytes) throw new Error('Videos can be up to 100 MB. Record a shorter one.')
        const { base44 } = await import('@/api/base44Client')
        const { file_url } = await base44.integrations.Core.UploadFile({ file })
        const { intro: next } = await api.completeVideoUpload({ upload_id: up.upload_id, file_url })
        onChange(next)
      }
    } catch (err) {
      setError(err?.field_errors?.duration_s ?? err?.field_errors?.height ?? err?.field_errors?.file_url ?? err?.message ?? "That video didn't upload. Try again.")
    } finally {
      setPhase('idle')
      setProgress(null)
    }
  }

  const remove = async () => {
    setRemoving(true)
    try {
      const { intro: next } = await api.removeIntroVideo()
      onChange(next)
    } catch (err) {
      setError(err?.message)
    } finally {
      setRemoving(false)
    }
  }

  const label = phase === 'checking' ? 'Checking' : phase === 'processing' ? 'Getting it ready' : progress !== null ? `Uploading ${Math.round(progress * 100)}%` : 'Uploading'
  const input = <input type="file" accept="video/*" capture="user" className="sr-only" disabled={busy} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />

  return (
    <div className={cn('space-y-4', className)}>
      {ready ? (
        <div className="mx-auto max-w-[280px]">
          <IntroPlayer playback={intro.playback} />
        </div>
      ) : (
        <label className={cn('mx-auto grid aspect-[9/16] w-full max-w-[280px] cursor-pointer place-items-center rounded-inner border-2 border-dashed border-neutral-300 bg-neutral-50 hover:border-[#1269C1]/50', busy && 'pointer-events-none')}>
          <span className="flex flex-col items-center gap-3 px-6 text-center">
            {busy ? <Spinner className="size-8" /> : <Camera className="size-10 text-[#1269C1]" aria-hidden />}
            <span className="text-[18px] font-medium text-neutral-950">{busy ? label : `Record ${INTRO_MIN}–${INTRO_MAX} seconds`}</span>
          </span>
          {input}
        </label>
      )}
      {error && <p className="text-center text-[16px] text-red-600" role="alert">{error}</p>}
      {ready && (
        <div className="flex flex-wrap justify-center gap-3">
          <label className={cn('inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-neutral-300 bg-white px-5 text-[16px] font-medium text-neutral-900 hover:border-[#1269C1]/50', busy && 'pointer-events-none opacity-60')}>
            {busy ? <Spinner className="size-4" /> : <RotateCcw className="size-4" aria-hidden />}
            {busy ? label : 'Record again'}
            {input}
          </label>
          <Button variant="outline" onClick={remove} loading={removing} disabled={busy} leftIcon={Trash2}>
            Remove
          </Button>
        </div>
      )}
    </div>
  )
}
