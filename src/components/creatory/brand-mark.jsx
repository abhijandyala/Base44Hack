// The Creatory mark: a C with a play button inside, three blue layers.
// Master files (1600x1600 SVG/PNG, app icon) live in /brand at the project root.
import { cn } from '@/lib/utils'

export function CreatoryMark({ className, title }) {
  return (
    <svg viewBox="175 175 1250 1250" className={cn('size-8 shrink-0', className)} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <path d="M 1244.1 513.5 A 470 470 0 1 0 1244.1 1166.5" fill="none" stroke="#126BBE" strokeWidth="230" strokeLinecap="round"/>
      <polygon points="808.8,680.0 1096.8,840.0 808.8,1000.0" fill="#126BBE" stroke="#126BBE" strokeWidth="90" strokeLinejoin="round"/>
      <path d="M 1204.1 473.5 A 470 470 0 1 0 1204.1 1126.5" fill="none" stroke="#2B86D0" strokeWidth="230" strokeLinecap="round"/>
      <polygon points="768.8,640.0 1056.8,800.0 768.8,960.0" fill="#2B86D0" stroke="#2B86D0" strokeWidth="90" strokeLinejoin="round"/>
      <path d="M 1164.1 433.5 A 470 470 0 1 0 1164.1 1086.5" fill="none" stroke="#4FAEE1" strokeWidth="230" strokeLinecap="round"/>
      <polygon points="728.8,600.0 1016.8,760.0 728.8,920.0" fill="#4FAEE1" stroke="#4FAEE1" strokeWidth="90" strokeLinejoin="round"/>
    </svg>
  )
}

/** Mark + "Creatory" wordmark. */
export function CreatoryLockup({ className, markClassName, textClassName }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <CreatoryMark className={markClassName} />
      <span className={cn('text-[19px] font-semibold tracking-[-0.03em] text-[#1d1d1d]', textClassName)}>Creatory</span>
    </span>
  )
}

// Same mark as a data URI, for the favicon.
export const CREATORY_FAVICON = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="175 175 1250 1250"><path d="M 1244.1 513.5 A 470 470 0 1 0 1244.1 1166.5" fill="none" stroke="#126BBE" stroke-width="230" stroke-linecap="round"/><polygon points="808.8,680.0 1096.8,840.0 808.8,1000.0" fill="#126BBE" stroke="#126BBE" stroke-width="90" stroke-linejoin="round"/><path d="M 1204.1 473.5 A 470 470 0 1 0 1204.1 1126.5" fill="none" stroke="#2B86D0" stroke-width="230" stroke-linecap="round"/><polygon points="768.8,640.0 1056.8,800.0 768.8,960.0" fill="#2B86D0" stroke="#2B86D0" stroke-width="90" stroke-linejoin="round"/><path d="M 1164.1 433.5 A 470 470 0 1 0 1164.1 1086.5" fill="none" stroke="#4FAEE1" stroke-width="230" stroke-linecap="round"/><polygon points="728.8,600.0 1016.8,760.0 728.8,920.0" fill="#4FAEE1" stroke="#4FAEE1" stroke-width="90" stroke-linejoin="round"/></svg>',
)
