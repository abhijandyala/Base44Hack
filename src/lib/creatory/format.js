// Display helpers shared by every Creatory screen. Explicit locale so output is stable.
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })

export const formatCompact = (n) => (n == null ? '—' : compact.format(n))
export const formatMoney = (n) => (n == null ? '—' : money.format(n))
export const formatPercent = (n, digits = 1) => (n == null ? '—' : `${Number(n).toFixed(digits)}%`)

// "$150/video" and "+$1/1K views". Display only: Creatory does not move money.
export function rateLabel(rate) {
  if (!rate) return ''
  return `${formatMoney(rate.amount)}/${rate.unit === 'month' ? 'month' : 'video'}`
}
export function bonusLabel(rate) {
  return rate?.bonus_per_1k_views ? `+${formatMoney(rate.bonus_per_1k_views)}/1K views` : ''
}

export function timeAgo(iso) {
  if (!iso) return ''
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'just now'
  const units = [
    ['y', 31536000],
    ['mo', 2592000],
    ['d', 86400],
    ['h', 3600],
    ['m', 60],
  ]
  for (const [label, size] of units) if (s >= size) return `${Math.floor(s / size)}${label} ago`
  return 'just now'
}

export function formatDate(iso) {
  if (!iso) return 'Ongoing'
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

export const PLATFORM_LABELS = { tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube', facebook: 'Facebook', x: 'X', linkedin: 'LinkedIn' }
export const platformLabel = (p) => PLATFORM_LABELS[p] ?? p

export const CONTENT_TYPE_LABELS = {
  ugc_video: 'UGC video',
  organic_post: 'Organic post',
  influencer_post: 'Influencer post',
  review: 'Product review',
  unboxing: 'Unboxing',
  tutorial: 'Tutorial',
}

export const initials = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')

// Stable pseudo-random from a string, for gradients and placeholder media.
export function hashSeed(seed = '') {
  let h = 2166136261
  for (let i = 0; i < seed.length; i += 1) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return Math.abs(h)
}

const GRADIENTS = [
  ['#FDE68A', '#F472B6'],
  ['#A5F3FC', '#6366F1'],
  ['#BBF7D0', '#0EA5E9'],
  ['#FBCFE8', '#A78BFA'],
  ['#FED7AA', '#EF4444'],
  ['#DDD6FE', '#3B82F6'],
  ['#99F6E4', '#22C55E'],
  ['#FECACA', '#F59E0B'],
]
export const gradientFor = (seed) => {
  const [a, b] = GRADIENTS[hashSeed(seed) % GRADIENTS.length]
  return `linear-gradient(135deg, ${a}, ${b})`
}
