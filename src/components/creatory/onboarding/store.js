// Brand onboarding: option lists, plan maths and the localStorage-backed progress record shared by
// the wizard (/brand/onboarding), the creator deck (/brand/onboarding/creators) and the launch screen.
import { Building2, Megaphone, Repeat, Sparkles, Target, TrendingUp, Video } from 'lucide-react'
import { formatCompact } from '@/lib/creatory/format'
import { CATEGORIES } from '@/lib/creatory/fixtures'

export const STORAGE_KEY = 'creatory.brand_onboarding'

export const STEPS = ['Goal', 'Experience', 'Target', 'Website', 'Research', 'Plan', 'Build']

export const GOALS = [
  {
    value: 'paid_ads',
    icon: Target,
    title: 'Paid ad creatives',
    description: 'Videos built to run as ads.',
    content_type: 'ugc_video',
  },
  {
    value: 'organic',
    icon: TrendingUp,
    title: 'Organic content',
    description: 'Posts that grow your reach on TikTok and Instagram.',
    content_type: 'organic_post',
  },
  {
    value: 'influencer',
    icon: Megaphone,
    title: 'Influencer posts',
    description: 'Sponsored posts to an audience that already trusts them.',
    content_type: 'influencer_post',
  },
]

export const EXPERIENCES = [
  {
    value: 'new',
    icon: Sparkles,
    title: 'Just getting started',
    description: 'No creator content running yet',
  },
  {
    value: 'in_house',
    icon: Video,
    title: 'We make it in-house',
    description: 'Your own team films the content',
  },
  {
    value: 'agency',
    icon: Building2,
    title: 'We work with an agency',
    description: 'Someone else runs your creator content',
  },
  {
    value: 'other_platform',
    icon: Repeat,
    title: 'We use another platform',
    description: 'Ready to switch over',
  },
]

// Monthly target tiers per metric. `views` is the reach needed to get there (for projections).
export const METRICS = {
  views: {
    label: 'Views',
    unit: 'views',
    rate: 1,
    tiers: [100e3, 500e3, 1e6, 5e6, 10e6, 25e6],
  },
  installs: {
    label: 'Installs',
    unit: 'installs',
    rate: 0.01,
    tiers: [1e3, 5e3, 10e3, 50e3, 100e3, 250e3],
  },
  customers: {
    label: 'Customers',
    unit: 'customers',
    rate: 0.002,
    tiers: [200, 1e3, 2e3, 10e3, 20e3, 50e3],
  },
}

export const targetLabel = (metric, value) => {
  const m = METRICS[metric] ?? METRICS.views
  const last = value === m.tiers[m.tiers.length - 1]
  return `${formatCompact(value)}${last ? '+' : ''} ${m.unit}`
}

// ---------- plan maths (display only: no money) ----------
// Average views a single post earns at a given monthly reach goal (bigger goals = bigger creators).
function viewsPerPost(targetViews) {
  if (targetViews <= 100e3) return 4970
  if (targetViews <= 500e3) return 9800
  if (targetViews <= 1e6) return 14900
  if (targetViews <= 5e6) return 41000
  if (targetViews <= 10e6) return 70000
  return 150000
}

export const POSTS_MIN = 4
export const POSTS_MAX = 300

export function planFor({ metric = 'views', target = 100e3, posts }) {
  const m = METRICS[metric] ?? METRICS.views
  const targetViews = target / m.rate
  const vpp = viewsPerPost(targetViews)
  const presetPosts = Math.min(POSTS_MAX, Math.max(POSTS_MIN, Math.ceil((targetViews * 1.49) / vpp)))
  const p = posts ?? presetPosts
  const projectedViews = p * vpp
  const creators = Math.max(1, Math.ceil(p / 30))
  return {
    presetPosts,
    posts: p,
    creators,
    projectedViews,
    projected: Math.round(projectedViews * m.rate),
    hits: projectedViews * m.rate >= target,
    unit: m.unit,
  }
}

export function deliverablesFor(plan) {
  const perCreator = Math.max(2, Math.round(plan.posts / plan.creators))
  const tiktok = Math.ceil(perCreator / 2)
  return [
    { platform: 'tiktok', count: tiktok },
    { platform: 'instagram', count: Math.max(1, perCreator - tiktok) },
  ]
}

// ---------- website parsing ----------
// Returns a bare domain ("brand.com") or null. App-store links become "<app>.app".
export function parseSource(raw, type = 'website') {
  const value = String(raw || '').trim()
  if (!value) return null
  if (type === 'app') {
    const apple = value.match(/apps\.apple\.com\/(?:[a-z]{2}\/)?app\/([a-z0-9-]+)/i)
    if (apple) return `${apple[1]}.app`
    const play = value.match(/play\.google\.com\/store\/apps\/details\?id=([a-z0-9_.]+)/i)
    if (play) return `${play[1].split('.').pop()}.app`
  }
  const clean = value
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/[/?#].*$/, '')
    .toLowerCase()
  return /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(clean) ? clean : null
}

// Rough niche guess from free text (manual path).
const NICHE_WORDS = {
  Beauty: /skin|beauty|makeup|cosmetic|hair|nail/i,
  Fashion: /fashion|cloth|apparel|shoe|wear|jewel/i,
  Fitness: /fitness|gym|workout|sport|yoga|protein/i,
  'Food & Drink': /food|drink|coffee|tea|snack|restaurant|bev|meal|kitchen/i,
  Tech: /tech|gadget|device|hardware|software|ai\b/i,
  Gaming: /game|gaming|esport/i,
  Travel: /travel|trip|hotel|luggage/i,
  Home: /home|decor|furniture|clean|garden/i,
  Pets: /pet|dog|cat\b|animal/i,
  Finance: /financ|money|bank|budget|invest|insur/i,
  Apps: /app\b|apps|platform|saas/i,
  Outdoors: /outdoor|camp|hike|bike|surf/i,
}
export function guessNiches(text) {
  const hits = CATEGORIES.filter((c) => NICHE_WORDS[c]?.test(text || ''))
  return hits.slice(0, 3)
}

export const LOGO_COLORS = ['#0A0A0A', '#3B82F6', '#6366F1', '#EC4899', '#EF4444', '#F59E0B', '#22C55E', '#0EA5E9', '#7C4A2D']

export const firstName = (name = '') => (name.includes('@') ? '' : name.trim().split(/\s+/)[0] || '')

// Pick the 8 creators that best fit the brand's niches (ties broken by reach).
export function pickShortlist(creators, niches = []) {
  return [...creators]
    .map((c) => ({
      c,
      score: c.categories.filter((x) => niches.includes(x)).length * 10 + Math.log10(1 + c.stats.views),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((x) => x.c.id)
}

// ---------- persisted progress ----------
export function initialState(userId) {
  return {
    user_id: userId,
    step: 0,
    goal: null,
    experience: null,
    metric: 'views',
    target: null,
    source_type: 'website',
    source: '',
    manual: false,
    manual_name: '',
    manual_what: '',
    research: 'idle', // idle | loading | review
    profile: null, // { name, domain, description, niches, logo_color, source }
    posts: null,
    brand_id: null,
    campaign_id: null,
    shortlist: [],
    decisions: {}, // creator_id -> 'invited' | 'skipped'
    launched: false,
  }
}

export function loadProgress(userId) {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY))
    if (raw && raw.user_id === userId) return { ...initialState(userId), ...raw }
  } catch {
    // ignore corrupt storage
  }
  return initialState(userId)
}

export function saveProgress(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // storage full or blocked: progress just won't survive a reload
  }
}

export function patchProgress(userId, patch) {
  const next = { ...loadProgress(userId), ...patch }
  saveProgress(next)
  return next
}

export function clearProgress() {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}
