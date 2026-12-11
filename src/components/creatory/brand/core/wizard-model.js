// New Campaign wizard: steps, draft shape, validation, summaries and the (local, rule-based)
// Sidekick suggestions. No AI call: suggestions are canned rules that fill fields.
import { CONTENT_TYPES, PLATFORMS } from '@/lib/creatory/fixtures'
import { CONTENT_TYPE_LABELS, formatCompact, formatDate, formatMoney, platformLabel } from '@/lib/creatory/format'

export const draftKey = (brand_id) => `creatory.campaign_draft.v1.${brand_id ?? 'anon'}`

export function readDraft(brand_id) {
  try {
    const raw = localStorage.getItem(draftKey(brand_id))
    return raw ? { ...emptyDraft(), ...JSON.parse(raw) } : null
  } catch {
    return null
  }
}

export const STEPS = [
  { key: 'basics', label: 'Basics', title: 'Start your campaign', sub: 'Name it, choose the campaign type, and set the dates.' },
  { key: 'platforms', label: 'Platforms', title: 'Where creators post', sub: 'Pick the platforms and how many videos each creator delivers.' },
  { key: 'brief', label: 'Brief', title: 'Write the brief', sub: 'Tell creators what the video is about and what to film.' },
  { key: 'creators', label: 'Creators', title: 'Who can join', sub: 'Set the minimums a creator needs to apply.' },
  { key: 'rate', label: 'Rate', title: 'Set the rate', sub: 'Shown on your listing so creators know what the job pays.' },
  { key: 'review', label: 'Review', title: 'Review and publish', sub: 'Check the details, then publish to the marketplace or save a draft.' },
]

export const LOCATIONS = [
  { code: 'US', label: 'United States' },
  { code: 'CA', label: 'Canada' },
  { code: 'GB', label: 'United Kingdom' },
  { code: 'AU', label: 'Australia' },
  { code: 'IE', label: 'Ireland' },
  { code: 'NZ', label: 'New Zealand' },
  { code: 'DE', label: 'Germany' },
  { code: 'FR', label: 'France' },
]

export const FOLLOWER_PRESETS = [0, 1000, 5000, 10000, 50000]
export const AGE_OPTIONS = [16, 18, 21, 25]

export const todayISO = () => new Date().toISOString().slice(0, 10)

export function emptyDraft() {
  return {
    step: 0,
    furthest: 0,
    title: '',
    content_type: '',
    starts_on: todayISO(),
    ongoing: true,
    ends_on: '',
    platforms: [],
    counts: {},
    description: '',
    categories: [],
    shot_list: [''],
    min_followers: 1000,
    locations: ['US'],
    age_min: 18,
    spots: 10,
    rate_unit: '',
    rate_amount: '',
    bonus_on: false,
    bonus: '',
    rate_section: 0,
  }
}

export const isPristine = (d) => !d.title.trim() && !d.content_type && !d.platforms.length && !d.description.trim() && !d.rate_amount

// ---------- validation (returns { fieldId: message }) ----------
export function validateStep(i, d) {
  const e = {}
  if (i === 0) {
    if (!d.title.trim()) e.title = 'Name your campaign to continue.'
    else if (d.title.trim().length < 4) e.title = 'Use at least 4 characters.'
    if (!d.content_type) e.content_type = 'Choose a campaign type to continue.'
    if (!d.starts_on) e.starts_on = 'Pick a start date.'
    if (!d.ongoing) {
      if (!d.ends_on) e.ends_on = 'Pick an end date or turn on Ongoing.'
      else if (d.starts_on && d.ends_on <= d.starts_on) e.ends_on = 'The end date must be after the start date.'
    }
  }
  if (i === 1) {
    if (!d.platforms.length) e.platforms = 'Pick at least one platform.'
    for (const p of d.platforms) if (!(d.counts[p] > 0)) e[`count_${p}`] = 'Enter a video count'
  }
  if (i === 2) {
    if (d.description.trim().length < 30) e.description = d.description.trim() ? 'Add a bit more detail (30 characters or more).' : 'Describe what you want creators to make.'
    if (!d.categories.length) e.categories = 'Pick at least one category.'
  }
  if (i === 3) {
    if (!(Number(d.spots) > 0)) e.spots = 'Accept at least one creator.'
    if (Number(d.min_followers) < 0) e.min_followers = 'Use 0 or more.'
    if (!d.locations.length) e.locations = 'Pick at least one location.'
  }
  if (i === 4) {
    if (!d.rate_unit) e.rate_unit = 'Choose how the rate works.'
    if (!(Number(d.rate_amount) > 0)) e.rate_amount = 'Enter the rate shown on your listing.'
    if (d.bonus_on && !(Number(d.bonus) > 0)) e.bonus = 'Enter the bonus per 1K views, or turn it off.'
  }
  return e
}

export const stepValid = (i, d) => Object.keys(validateStep(i, d)).length === 0
export const firstInvalidStep = (d) => [0, 1, 2, 3, 4].find((i) => !stepValid(i, d))

export function stepState(i, d) {
  if (i === d.step) return 'current'
  if (i < 5 && i <= d.furthest && stepValid(i, d)) return 'done'
  return 'todo'
}

// ---------- summaries (Sidekick sub-lines + review) ----------
export const typeLabel = (v) => CONTENT_TYPE_LABELS[v] ?? ''
export const totalVideos = (d) => d.platforms.reduce((s, p) => s + (Number(d.counts[p]) || 0), 0)

export function stepSummary(i, d) {
  if (i === 0) {
    if (!d.content_type && !d.title.trim()) return 'Nothing set'
    const when = d.ongoing ? 'ongoing' : d.ends_on ? `ends ${formatDate(`${d.ends_on}T00:00:00Z`)}` : 'no end date'
    return [typeLabel(d.content_type), when].filter(Boolean).join(' · ')
  }
  if (i === 1) return d.platforms.length ? d.platforms.map((p) => `${platformLabel(p)} ${d.counts[p] || 0}`).join(' · ') : 'Not started'
  if (i === 2) {
    if (!d.description.trim() && !d.categories.length) return 'Not started'
    const shots = d.shot_list.filter((s) => s.trim()).length
    return [d.categories.slice(0, 2).join(', '), shots ? `${shots} shot${shots === 1 ? '' : 's'}` : null].filter(Boolean).join(' · ') || 'In progress'
  }
  if (i === 3) {
    const def = emptyDraft()
    const touched = d.min_followers !== def.min_followers || d.spots !== def.spots || d.age_min !== def.age_min || d.locations.join() !== def.locations.join()
    const line = `${d.min_followers ? `${formatCompact(d.min_followers)}+ followers` : 'Any size'} · ${d.locations.slice(0, 2).join(', ')} · ${d.spots} spots`
    return touched ? line : `Defaults set · ${line}`
  }
  if (i === 4) {
    if (!d.rate_unit && !d.rate_amount) return 'Not started'
    const rate = d.rate_amount ? `${formatMoney(Number(d.rate_amount))}/${d.rate_unit === 'month' ? 'month' : 'video'}` : d.rate_unit === 'month' ? 'Per month' : 'Per video'
    return [rate, d.bonus_on && d.bonus ? `+${formatMoney(Number(d.bonus))}/1K views` : null].filter(Boolean).join(' · ')
  }
  return 'Confirm the campaign details'
}

// ---------- payload ----------
export function toCampaignFields(d) {
  return {
    title: d.title.trim(),
    content_type: d.content_type,
    platforms: d.platforms,
    deliverables: d.platforms.map((p) => ({ platform: p, count: Number(d.counts[p]) || 1 })),
    description: d.description.trim(),
    shot_list: d.shot_list.map((s) => s.trim()).filter(Boolean),
    categories: d.categories,
    requirements: { min_followers: Number(d.min_followers) || 0, locations: d.locations, age_min: Number(d.age_min) || 18 },
    rate: { amount: Number(d.rate_amount) || 0, unit: d.rate_unit === 'month' ? 'month' : 'video', bonus_per_1k_views: d.bonus_on ? Number(d.bonus) || 0 : 0 },
    starts_at: new Date(`${d.starts_on || todayISO()}T00:00:00Z`).toISOString(),
    ends_at: d.ongoing || !d.ends_on ? null : new Date(`${d.ends_on}T00:00:00Z`).toISOString(),
    spots: Number(d.spots) || 1,
  }
}

// Shape used for the live CampaignCard preview on the Review step.
export function previewCampaign(d, brand) {
  const f = toCampaignFields(d)
  return { id: 'preview', cover_seed: f.title || 'preview', brand, applicants_count: 0, ...f, title: f.title || 'Untitled campaign', content_type: f.content_type || 'ugc_video' }
}

// ---------- Sidekick suggestions (rule-based, run locally) ----------
const BRIEF_TEMPLATES = {
  ugc_video: (b) => `Film a short, natural video showing how you use ${b} in your day. Start with the problem it solves, show it in action within the first 3 seconds, and end with your honest take.`,
  organic_post: (b) => `Post a video on your own account featuring ${b} the way you'd normally share something you love. Keep your usual style and tell your audience why it earned a spot in your routine.`,
  influencer_post: (b) => `Share a sponsored post introducing ${b} to your audience. Show the product up close, talk through one or two favorite details, and tag us so followers can find it.`,
  review: (b) => `Give an honest hands-on review of ${b}. Cover what you liked, what surprised you, and who you'd recommend it to. Real opinions beat scripted praise.`,
  unboxing: (b) => `Unbox ${b} on camera and capture your genuine first impression. Show the packaging, every item inside, and the first moment you try it.`,
  tutorial: (b) => `Show step by step how to get the most out of ${b}. Keep each step short, call out one tip most people miss, and finish with the end result.`,
}

const SHOTS = {
  ugc_video: ['Hook: the problem in the first 3 seconds', 'Close-up of the product in your hand', 'You using it in a real setting', 'Your honest one-line verdict'],
  organic_post: ['Your usual intro or opener', 'The product in your real routine', 'A natural mention of why you like it'],
  influencer_post: ['Product reveal close-up', 'One or two favorite details', 'Call to action with our handle'],
  review: ['First look at the product', 'Testing it for real', 'Pros and cons on camera', 'Who it is for'],
  unboxing: ['Sealed package on a clean surface', 'Opening and revealing each item', 'First try reaction'],
  tutorial: ['What we are making or solving', 'Step-by-step close-ups', 'The final result'],
}

const RATE_HINTS = { ugc_video: 15, organic_post: 20, influencer_post: 35, review: 25, unboxing: 12, tutorial: 20 }

export function pickTypeFor(brand) {
  const n = brand?.niches ?? []
  if (n.includes('Apps') || n.includes('Finance')) return 'tutorial'
  if (n.includes('Beauty') || n.includes('Fashion')) return 'influencer_post'
  if (n.includes('Tech') || n.includes('Outdoors')) return 'review'
  return 'ugc_video'
}

export const SUGGESTIONS = {
  0: [
    {
      id: 'type',
      icon: 'users',
      label: 'Which campaign type fits my brand?',
      run: (d, brand) => {
        const t = pickTypeFor(brand)
        return { patch: { content_type: t }, reply: `For ${brand?.name ?? 'your brand'} (${(brand?.niches ?? []).join(', ') || 'your niche'}), a ${typeLabel(t).toLowerCase()} campaign is a strong start: ${CONTENT_TYPES.find((c) => c.value === t)?.description.toLowerCase()} I picked it for you — change it any time.` }
      },
    },
    {
      id: 'name',
      icon: 'globe',
      label: 'Name this campaign for me',
      run: (d, brand) => {
        const month = new Date().toLocaleDateString('en-US', { month: 'long' })
        const t = typeLabel(d.content_type || pickTypeFor(brand))
        const title = `${brand?.name ?? 'Brand'} ${month} ${t.toLowerCase()} push`
        return { patch: { title }, reply: `How about “${title}”? Short names with the month help you find campaigns later.` }
      },
    },
  ],
  1: [
    {
      id: 'platforms',
      icon: 'users',
      label: 'Which platforms should I target?',
      run: (d) => {
        const platforms = d.platforms.length ? d.platforms : ['tiktok', 'instagram']
        const counts = { ...d.counts }
        platforms.forEach((p) => (counts[p] = counts[p] || (p === 'tiktok' ? 2 : 1)))
        return { patch: { platforms, counts }, reply: 'TikTok and Instagram cover most short-form viewers, so I selected them. Add YouTube if you want Shorts too.' }
      },
    },
    {
      id: 'counts',
      icon: 'film',
      label: 'How many videos per creator is normal?',
      run: (d) => {
        const counts = { ...d.counts }
        d.platforms.forEach((p) => (counts[p] = 2))
        return { patch: { counts }, reply: d.platforms.length ? 'Two videos per platform is a common starting point: enough to test hooks without overloading creators. I set each to 2.' : 'Most brands ask for 1–3 videos per platform. Pick a platform first and I can fill the counts.' }
      },
    },
  ],
  2: [
    {
      id: 'brief',
      icon: 'pen',
      label: 'Write a first draft of the brief',
      run: (d, brand) => ({ patch: { description: BRIEF_TEMPLATES[d.content_type || 'ugc_video'](brand?.name ?? 'our product'), categories: d.categories.length ? d.categories : (brand?.niches ?? []).slice(0, 2) }, reply: 'I drafted a brief from your campaign type. Edit it so it sounds like you — creators respond to specifics.' }),
    },
    {
      id: 'shots',
      icon: 'film',
      label: 'What should creators film?',
      run: (d) => ({ patch: { shot_list: SHOTS[d.content_type || 'ugc_video'] }, reply: 'Here is a simple shot list. Keep it to 3–5 items so creators still have room to be themselves.' }),
    },
  ],
  3: [
    {
      id: 'reach',
      icon: 'users',
      label: 'Who should I let apply?',
      run: () => ({ patch: { min_followers: 1000, locations: ['US', 'CA'], age_min: 18 }, reply: 'A 1K follower minimum keeps applicants active without shutting out rising creators. I added Canada too — it usually shares the same audience.' }),
    },
    {
      id: 'spots',
      icon: 'globe',
      label: 'How many creators should I accept?',
      run: (d) => ({ patch: { spots: d.content_type === 'influencer_post' ? 5 : 10 }, reply: `Start with ${d.content_type === 'influencer_post' ? 5 : 10} spots. You can always open more once the first videos land.` }),
    },
  ],
  4: [
    {
      id: 'rate',
      icon: 'globe',
      label: 'What rate fits this campaign?',
      run: (d) => {
        const amount = RATE_HINTS[d.content_type] ?? 15
        const unit = d.rate_unit || 'video'
        return { patch: { rate_unit: unit, rate_amount: String(unit === 'month' ? amount * 3 : amount), rate_section: Math.max(d.rate_section, 2) }, reply: `Listings like this usually show around ${formatMoney(amount)} per video. I filled it in — it's only displayed on your listing; Creatory doesn't process payments.` }
      },
    },
    {
      id: 'bonus',
      icon: 'trophy',
      label: 'Should I add a views bonus?',
      run: (d) => ({ patch: { bonus_on: true, bonus: d.bonus || '1', rate_section: 2 }, reply: 'A small bonus like +$1 per 1K views tells creators you reward reach. It shows on your listing next to the rate.' }),
    },
  ],
  5: [
    {
      id: 'gaps',
      icon: 'check',
      label: 'Check my campaign for gaps',
      run: (d) => {
        const gaps = []
        if (d.shot_list.filter((s) => s.trim()).length < 2) gaps.push('add a couple of shots creators should film')
        if (!d.bonus_on) gaps.push('consider a small views bonus')
        if (d.ongoing) gaps.push('set an end date if this is a seasonal push')
        return { patch: {}, reply: gaps.length ? `Looks good! Optional polish: ${gaps.join('; ')}.` : 'Everything looks complete. You are ready to publish.' }
      },
    },
    {
      id: 'title',
      icon: 'pen',
      label: 'Make my title catchier',
      run: (d) => {
        const base = d.title.trim() || 'New campaign'
        const title = /[?!]$/.test(base) ? base : `${base.replace(/\s*(push|campaign)$/i, '')}: show us how you use it`
        return { patch: { title: title.slice(0, 80) }, reply: `Try “${title.slice(0, 80)}”. Titles that invite a story get more thoughtful applications.` }
      },
    },
  ],
}

// Canned replies for the composer (local tips, not an AI call).
export function tipFor(text, d) {
  const t = text.toLowerCase()
  if (/rate|pay|price|budget|\$/.test(t)) return 'Rates are shown on your listing as information for creators. Most short-form videos on Creatory list between $10 and $40 each, depending on the brand. Creatory doesn’t handle payments.'
  if (/platform|tiktok|instagram|youtube/.test(t)) return 'Pick the platforms your customers actually scroll. Start with one or two and add more once you see which videos land.'
  if (/brief|film|script|shot/.test(t)) return 'Great briefs name the hook, the must-show moment and the tone, then leave the rest to the creator. Avoid full scripts.'
  if (/follower|creator|who/.test(t)) return 'Small creators (1K–10K) often have the highest engagement. A low minimum gets you more applicants to choose from.'
  if (/name|title/.test(t)) return 'Keep the name short and specific, like “Spring trail pack review”. Creators see it first on the marketplace.'
  return `Tip: you're on “${STEPS[d.step].label}”. ${STEPS[d.step].sub}`
}

export const ALL_PLATFORMS = PLATFORMS
