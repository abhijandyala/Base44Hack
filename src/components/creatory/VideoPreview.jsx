import { Loader2 } from 'lucide-react'

import { IntroPlayer } from '@/components/creatory/creator/IntroVideo'
import { cn } from '@/lib/utils'

// A submitted video. playback comes from get_submission_preview (brands) or
// get_job_workspace (a creator's own attempts): { kind, url, poster, label?, note? }
// or { pending: true } while Mux makes the watermarked copy. In dev mode a brand's
// preview carries label "Preview" and a note that it isn't real protection.
export function VideoPreview({ playback, className }) {
  if (!playback) return null
  if (playback.pending) {
    return (
      <div className={cn('grid aspect-[9/16] w-full place-items-center rounded-inner bg-neutral-900 text-white', className)}>
        <span className="flex items-center gap-3 text-[17px] font-medium">
          <Loader2 className="size-5 animate-spin" aria-hidden /> Making the preview
        </span>
      </div>
    )
  }
  return (
    <div className={cn('space-y-3', className)}>
      <div className="relative">
        <IntroPlayer playback={playback} className="object-contain" />
        {playback.label && (
          <span className="pointer-events-none absolute inset-x-0 top-1/3 text-center text-[44px] font-semibold uppercase tracking-[0.2em] text-white/70 drop-shadow-[0_2px_6px_rgba(0,0,0,0.6)]">
            {playback.label}
          </span>
        )}
      </div>
      {playback.note && <p className="rounded-inner bg-amber-50 px-4 py-3 text-[17px] text-amber-800">{playback.note}</p>}
    </div>
  )
}
