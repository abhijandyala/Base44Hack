// The posting's clock (Phase 6 card 4): how long it takes videos, or how long is left to
// pick. Ticks every 30 seconds. Picking is the one that matters, so it's blue.
import { CalendarClock, CircleCheck, Hourglass, PauseCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

export function timeLeft(ms) {
  if (ms <= 0) return 'now'
  if (ms < HOUR) return `${Math.max(1, Math.round(ms / MIN))} min`
  if (ms < DAY) return `${Math.floor(ms / HOUR)} h ${Math.floor((ms % HOUR) / MIN)} min`
  const d = Math.floor(ms / DAY)
  const h = Math.floor((ms % DAY) / HOUR)
  return `${d} day${d === 1 ? '' : 's'}${h ? ` ${h} h` : ''}`
}

const when = (iso) => new Date(iso).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

export function countdownFor(p, now) {
  const left = (iso) => Date.parse(iso ?? '') - now
  switch (p.status) {
    case 'open':
      return p.deadline_at && { icon: CalendarClock, text: `Taking videos for ${timeLeft(left(p.deadline_at))}`, at: p.deadline_at }
    case 'full':
      return p.deadline_at && { icon: CalendarClock, text: `Every spot is taken · closes in ${timeLeft(left(p.deadline_at))}`, at: p.deadline_at }
    case 'paused':
      return { icon: PauseCircle, text: 'Paused', at: p.deadline_at }
    case 'picking':
      return p.picking_closes_at && { icon: Hourglass, text: left(p.picking_closes_at) > 0 ? `${timeLeft(left(p.picking_closes_at))} left to pick` : 'Picking is closing', at: p.picking_closes_at, urgent: true }
    case 'completed':
      return { icon: CircleCheck, text: 'All picked' }
    case 'closed':
      return { icon: CircleCheck, text: 'Closed' }
    case 'cancelled':
      return { icon: CircleCheck, text: 'Cancelled' }
    default:
      return null
  }
}

export default function PostingCountdown({ posting, className }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(t)
  }, [])
  const c = countdownFor(posting, now)
  if (!c) return null
  const Icon = c.icon
  return (
    <div
      role="timer"
      aria-live="off"
      className={cn(
        'flex flex-wrap items-center gap-x-6 gap-y-2 rounded-card border p-6',
        c.urgent ? 'border-blue-600 bg-blue-600 text-white' : 'border-white/80 bg-white/90 text-neutral-950 shadow-sm',
        className,
      )}
    >
      <Icon className="size-7 shrink-0" strokeWidth={1.7} aria-hidden />
      <p className="min-w-0 flex-1 text-[22px] font-medium tracking-tight">{c.text}</p>
      {c.at && <p className={cn('text-[17px]', c.urgent ? 'text-white' : 'text-neutral-700')}>{when(c.at)}</p>}
    </div>
  )
}
