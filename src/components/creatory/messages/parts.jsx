// Messaging helpers shared by the inbox list and the thread (both roles).
import { cn } from '@/lib/utils'
import { timeAgo } from '@/lib/creatory/format'
import { Avatar, BrandLogo } from '@/components/creatory/ui'

// The person on the other side of a conversation, normalised for either role.
export function partyOf(role, conv) {
  if (!conv) return null
  return role === 'brand' ? fromCreator(conv.creator, conv.creator_id) : fromBrand(conv.brand, conv.brand_id)
}

export function fromCreator(c, id) {
  return {
    kind: 'creator',
    id: c?.id ?? id,
    name: c?.name ?? 'Creator',
    first: (c?.name ?? 'Creator').split(' ')[0],
    sub: c ? `@${c.handle} · ${c.location}` : '',
    tag: 'Creator',
    color: c?.avatar_color,
    lastActive: c?.last_active_at,
    record: c,
  }
}

export function fromBrand(b, id) {
  return {
    kind: 'brand',
    id: b?.id ?? id,
    name: b?.name ?? 'Brand',
    first: b?.name ?? 'Brand',
    sub: b?.domain ?? '',
    tag: 'Company',
    record: b,
  }
}

// online (green) / away (orange) / offline (grey). Creators: last activity. Anyone: a recent message.
export function presenceOf(party, lastOtherMessageAt) {
  const now = Date.now()
  const recent = lastOtherMessageAt && now - new Date(lastOtherMessageAt).getTime() < 15 * 60 * 1000
  if (recent) return 'online'
  if (party?.lastActive) {
    const age = now - new Date(party.lastActive).getTime()
    if (age < 60 * 60 * 1000) return 'online'
    if (age < 24 * 60 * 60 * 1000) return 'away'
  }
  return 'offline'
}

const DOT = { online: 'bg-green-500', away: 'bg-orange-400', offline: 'bg-zinc-300' }
const DOT_LABEL = { online: 'Online', away: 'Away', offline: 'Offline' }

export function PartyAvatar({ party, size = 32, presence, className }) {
  if (!party) return null
  return (
    <span className={cn('relative inline-block shrink-0', className)} style={{ width: size, height: size }}>
      {party.kind === 'brand' ? <BrandLogo brand={party.record ?? { name: party.name }} size={size} className="rounded-full" /> : <Avatar name={party.name} color={party.color} size={size} />}
      {presence && (
        <span
          role="img"
          aria-label={DOT_LABEL[presence]}
          className={cn('absolute -bottom-0.5 -right-0.5 rounded-full ring-2 ring-white', DOT[presence])}
          style={{ width: Math.max(8, size * 0.3), height: Math.max(8, size * 0.3) }}
        />
      )}
    </span>
  )
}

export function shortTime(iso) {
  const t = timeAgo(iso)
  return t === 'just now' ? 'Just now' : t.replace(' ago', '')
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

// Consecutive messages from the same sender within 10 minutes form one group; day changes split groups.
export function groupMessages(messages) {
  const out = []
  for (const m of messages) {
    const last = out.at(-1)
    const day = new Date(m.created_at).toDateString()
    const prev = last?.messages.at(-1)
    if (last && last.sender_role === m.sender_role && last.day === day && new Date(m.created_at) - new Date(prev.created_at) < 10 * 60 * 1000) {
      last.messages.push(m)
    } else {
      out.push({ key: m.id, sender_role: m.sender_role, day, newDay: !last || last.day !== day, messages: [m] })
    }
  }
  return out
}
