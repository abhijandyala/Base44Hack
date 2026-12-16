// Messaging helpers shared by the inbox list and the thread (both sides).
import { cn } from '@/lib/utils'
import { timeAgo } from '@/lib/creatory/format'
import { Avatar } from '@/components/creatory/ui'

// `other` from the v1 functions: { id, name, photo_url }.
export function PartyAvatar({ party, size = 40, className }) {
  if (!party) return null
  return <Avatar name={party.name} src={party.photo_url ?? undefined} size={size} className={cn('shrink-0', className)} />
}

export function shortTime(iso) {
  if (!iso) return ''
  const t = timeAgo(iso)
  return t === 'just now' ? 'Now' : t.replace(' ago', '')
}

export function clockTime(iso) {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

export function dayLabel(iso) {
  const d = new Date(iso)
  const today = new Date()
  const y = new Date()
  y.setDate(today.getDate() - 1)
  if (d.toDateString() === today.toDateString()) return 'Today'
  if (d.toDateString() === y.toDateString()) return 'Yesterday'
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

// Messages from the same side within 10 minutes form one group; a new day starts a group.
export function groupMessages(messages) {
  const out = []
  for (const m of messages) {
    const last = out.at(-1)
    const at = m.created_at ?? new Date().toISOString()
    const day = new Date(at).toDateString()
    const prev = last?.messages.at(-1)
    if (last && last.mine === m.mine && last.day === day && new Date(at) - new Date(prev.created_at ?? at) < 10 * 60 * 1000) last.messages.push(m)
    else out.push({ key: m.id, mine: m.mine, day, at, newDay: !last || last.day !== day, messages: [m] })
  }
  return out
}

export const postingLink = (role, posting) =>
  posting ? (role === 'brand' ? { to: '/brand/postings/$postingId', params: { postingId: posting.id } } : { to: '/creator/marketplace/$postingId', params: { postingId: posting.id } }) : null
