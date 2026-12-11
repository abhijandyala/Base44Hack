// Creatory API adapter. Pages call ONLY these functions (via TanStack Query).
// Each function maps to a Base44 backend function of the same snake_case name, with the same
// snake_case input and output, so the backend can match it 1:1 (see docs/frontend.md).
// Fixture mode runs everything locally; flip DEFAULT_MODE to 'live' at handoff.

import { loadDb, nextId, now, resetDb, saveDb } from './db'
import { getVideoUrl, saveVideo } from './media'

const DEFAULT_MODE = 'live' // live backend (Base44 functions); set VITE_CREATORY_API=fixtures for offline fixtures
export const API_MODE = (import.meta.env.VITE_CREATORY_API || DEFAULT_MODE) === 'live' ? 'live' : 'fixtures'

export class ApiError extends Error {
  constructor({ code = 'temporary_failure', message, field_errors } = {}) {
    super(message || 'Something went wrong. Try again.')
    this.code = code
    this.field_errors = Array.isArray(field_errors)
      ? Object.fromEntries(field_errors.map((e) => [e.field, e.message]))
      : field_errors || {}
  }
}

const delay = (ms = 350) => new Promise((r) => setTimeout(r, ms + Math.random() * 200))
const fail = (code, message, field_errors) => {
  throw new ApiError({ code, message, field_errors })
}

async function invokeLive(name, payload) {
  const { base44 } = await import('@/api/base44Client')
  try {
    const res = await base44.functions.invoke(name, payload)
    return res?.data?.data ?? res?.data
  } catch (err) {
    const body = err?.response?.data
    if (body?.code) throw new ApiError(body)
    throw new ApiError({ code: 'temporary_failure', message: 'Network problem. Try again.' })
  }
}

// ---------- joins (fixtures) ----------
const byId = (list, id) => list.find((x) => x.id === id)

function withBrand(db, campaign) {
  const applications = db.applications.filter((a) => a.campaign_id === campaign.id)
  return {
    ...campaign,
    brand: byId(db.brands, campaign.brand_id) ?? null,
    applicants_count: applications.filter((a) => a.status === 'applied').length,
    creators_count: applications.filter((a) => a.status === 'accepted').length,
  }
}

function withPeople(db, record) {
  return {
    ...record,
    creator: byId(db.creators, record.creator_id) ?? null,
    campaign: record.campaign_id ? withBrand(db, byId(db.campaigns, record.campaign_id) ?? {}) : null,
  }
}

function matches(text, search) {
  return !search || String(text).toLowerCase().includes(String(search).toLowerCase())
}

// ---------- fixture handlers (one per backend function) ----------
const handlers = {
  // Marketplace
  list_campaigns({ search, category, platform, content_type, brand_id, status, only_marketplace = true } = {}) {
    const db = loadDb()
    const campaigns = db.campaigns
      .filter((c) => (only_marketplace ? c.is_on_marketplace && c.status === 'active' : true))
      .filter((c) => !brand_id || c.brand_id === brand_id)
      .filter((c) => !status || c.status === status)
      .filter((c) => !category || c.categories.includes(category))
      .filter((c) => !platform || c.platforms.includes(platform))
      .filter((c) => !content_type || c.content_type === content_type)
      .filter((c) => matches(`${c.title} ${c.description} ${byId(db.brands, c.brand_id)?.name}`, search))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((c) => withBrand(db, c))
    return { campaigns }
  },
  get_campaign({ campaign_id, creator_id }) {
    const db = loadDb()
    const campaign = byId(db.campaigns, campaign_id)
    if (!campaign) fail('not_found', 'This campaign is no longer available.')
    const my_application = creator_id ? db.applications.find((a) => a.campaign_id === campaign_id && a.creator_id === creator_id) ?? null : null
    return { campaign: withBrand(db, campaign), my_application }
  },
  list_creators({ search, category, platform, tier } = {}) {
    const db = loadDb()
    const creators = db.creators
      .filter((c) => !category || c.categories.includes(category))
      .filter((c) => !platform || c.platforms.some((p) => p.platform === platform))
      .filter((c) => !tier || c.tier === tier)
      .filter((c) => matches(`${c.name} ${c.handle} ${c.location} ${c.categories.join(' ')} ${c.bio}`, search?.replace(/^@/, '')))
    return { creators }
  },
  get_creator({ creator_id }) {
    const db = loadDb()
    const creator = byId(db.creators, creator_id)
    if (!creator) fail('not_found', 'This creator profile is not available.')
    const history = db.applications
      .filter((a) => a.creator_id === creator_id && a.status === 'accepted')
      .map((a) => withPeople(db, a).campaign)
    return { creator, history }
  },
  get_brand({ brand_id }) {
    const db = loadDb()
    const brand = byId(db.brands, brand_id)
    if (!brand) fail('not_found', 'Brand not found.')
    return { brand }
  },

  // Brand
  research_brand({ domain }) {
    const clean = String(domain || '').trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '')
    if (!/\.[a-z]{2,}$/i.test(clean)) fail('invalid_input', 'Enter a website like yourbrand.com.', [{ field: 'domain', message: 'Enter a website like yourbrand.com.' }])
    const word = clean.split('.')[0]
    const name = word.charAt(0).toUpperCase() + word.slice(1)
    return {
      brand_profile: {
        name,
        domain: clean,
        description: `${name} sells products people love to show off. Short, honest creator videos that demo the product in real life will convert best.`,
        niches: ['Apps', 'Home'],
        logo_color: '#3B82F6',
      },
    }
  },
  save_brand({ brand_id, ...fields }) {
    const db = loadDb()
    let brand = brand_id && byId(db.brands, brand_id)
    if (brand) Object.assign(brand, fields)
    else {
      brand = { id: nextId('brand'), is_verified: false, niches: [], logo_color: '#3B82F6', created_at: now(), ...fields }
      db.brands.push(brand)
    }
    saveDb()
    return { brand }
  },
  create_campaign(fields) {
    const db = loadDb()
    if (!String(fields.title || '').trim()) fail('invalid_input', 'Give the campaign a name.', [{ field: 'title', message: 'Give the campaign a name.' }])
    const campaign = {
      id: nextId('campaign'),
      status: 'active',
      is_on_marketplace: true,
      categories: [],
      platforms: [],
      deliverables: [],
      rate: { amount: 0, unit: 'video', bonus_per_1k_views: 0 },
      requirements: { min_followers: 0, locations: [], age_min: 18 },
      starts_at: now(),
      ends_at: null,
      spots: 10,
      created_at: now(),
      ...fields,
    }
    campaign.cover_seed = campaign.cover_seed || campaign.id
    // Demo: a new campaign borrows a stock photo from one in the same category until the brand uploads its own.
    if (!campaign.cover_url) {
      const match = db.campaigns.find((c) => c.cover_url && c.categories.some((x) => campaign.categories.includes(x))) ?? db.campaigns.find((c) => c.cover_url)
      campaign.cover_url = match?.cover_url ?? null
    }
    db.campaigns.push(campaign)
    saveDb()
    return { campaign: withBrand(db, campaign) }
  },
  update_campaign({ campaign_id, ...patch }) {
    const db = loadDb()
    const campaign = byId(db.campaigns, campaign_id)
    if (!campaign) fail('not_found', 'Campaign not found.')
    Object.assign(campaign, patch)
    saveDb()
    return { campaign: withBrand(db, campaign) }
  },
  list_applications({ brand_id, campaign_id, creator_id, status, fit } = {}) {
    const db = loadDb()
    const brandCampaigns = brand_id ? new Set(db.campaigns.filter((c) => c.brand_id === brand_id).map((c) => c.id)) : null
    const applications = db.applications
      .filter((a) => !brandCampaigns || brandCampaigns.has(a.campaign_id))
      .filter((a) => !campaign_id || a.campaign_id === campaign_id)
      .filter((a) => !creator_id || a.creator_id === creator_id)
      .filter((a) => !status || a.status === status)
      .filter((a) => !fit || a.fit === fit)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((a) => withPeople(db, a))
    return { applications }
  },
  review_application({ application_id, action }) {
    const db = loadDb()
    const application = byId(db.applications, application_id)
    if (!application) fail('not_found', 'Application not found.')
    if (!['accept', 'reject'].includes(action)) fail('invalid_input', 'Unknown action.')
    application.status = action === 'accept' ? 'accepted' : 'rejected'
    saveDb()
    return { application: withPeople(db, application) }
  },
  invite_creator({ campaign_id, creator_id }) {
    const db = loadDb()
    let application = db.applications.find((a) => a.campaign_id === campaign_id && a.creator_id === creator_id)
    if (!application) {
      application = { id: nextId('app'), campaign_id, creator_id, status: 'invited', fit: 'great', pitch: '', created_at: now() }
      db.applications.push(application)
      saveDb()
    }
    return { application: withPeople(db, application) }
  },
  async list_submissions({ brand_id, creator_id, campaign_id, status } = {}) {
    const db = loadDb()
    const brandCampaigns = brand_id ? new Set(db.campaigns.filter((c) => c.brand_id === brand_id).map((c) => c.id)) : null
    const list = db.submissions
      .filter((s) => !brandCampaigns || brandCampaigns.has(s.campaign_id))
      .filter((s) => !creator_id || s.creator_id === creator_id)
      .filter((s) => !campaign_id || s.campaign_id === campaign_id)
      .filter((s) => !status || s.status === status)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
    const submissions = await Promise.all(list.map(async (s) => ({ ...withPeople(db, s), video_url: await getVideoUrl(s.video_ref) })))
    return { submissions }
  },
  review_submission({ submission_id, action, feedback }) {
    const db = loadDb()
    const submission = byId(db.submissions, submission_id)
    if (!submission) fail('not_found', 'Submission not found.')
    if (action === 'request_changes' && !String(feedback || '').trim()) {
      fail('invalid_input', 'Tell the creator what to change.', [{ field: 'feedback', message: 'Tell the creator what to change.' }])
    }
    submission.status = action === 'approve' ? 'approved' : 'changes_requested'
    submission.feedback = feedback || submission.feedback
    saveDb()
    return { submission: withPeople(db, submission) }
  },
  get_brand_dashboard({ brand_id }) {
    const db = loadDb()
    const campaigns = db.campaigns.filter((c) => c.brand_id === brand_id)
    const ids = new Set(campaigns.map((c) => c.id))
    const apps = db.applications.filter((a) => ids.has(a.campaign_id))
    const subs = db.submissions.filter((s) => ids.has(s.campaign_id))
    const approved = subs.filter((s) => s.status === 'approved')
    const checklist = [
      { key: 'campaign', title: 'Create your first campaign', description: 'Set the brief and who can join.', done: campaigns.length > 0, href: '/brand/campaigns/new' },
      { key: 'message', title: 'Message your applicants', description: 'Reach out to the creators who applied.', done: db.conversations.some((c) => c.brand_id === brand_id), href: '/brand/messages' },
      { key: 'accept', title: 'Accept a creator', description: 'Pick who films for you.', done: apps.some((a) => a.status === 'accepted'), href: '/brand/applicants' },
      { key: 'review', title: 'Review your first video', description: 'Approve it or ask for changes.', done: subs.some((s) => s.status !== 'in_review'), href: '/brand/submissions' },
      { key: 'results', title: 'Track your results', description: 'See views and top posts as they land.', done: approved.length > 0, href: '/brand/analytics' },
    ]
    const series = Array.from({ length: 30 }, (_, i) => ({
      date: new Date(Date.now() - (29 - i) * 86400000).toISOString().slice(0, 10),
      views: approved.length ? Math.round(800 + i * 420 + Math.sin(i) * 300) : 0,
      engagement: approved.length ? Math.round(60 + i * 22 + Math.cos(i) * 20) : 0,
    }))
    return {
      checklist,
      totals: {
        views: series.reduce((s, d) => s + d.views, 0),
        engagement: series.reduce((s, d) => s + d.engagement, 0),
        active_campaigns: campaigns.filter((c) => c.status === 'active').length,
        creators: apps.filter((a) => a.status === 'accepted').length,
        approved_videos: approved.length,
      },
      series,
      needs_attention: [
        ...apps.filter((a) => a.status === 'applied').slice(0, 3).map((a) => ({ kind: 'application', id: a.id, title: `${byId(db.creators, a.creator_id)?.name} applied`, subtitle: byId(db.campaigns, a.campaign_id)?.title, href: '/brand/applicants' })),
        ...subs.filter((s) => s.status === 'in_review').map((s) => ({ kind: 'submission', id: s.id, title: `New video from ${byId(db.creators, s.creator_id)?.name}`, subtitle: byId(db.campaigns, s.campaign_id)?.title, href: '/brand/submissions' })),
      ],
      recent_activity: [...apps.map((a) => ({ id: a.id, at: a.created_at, text: `${byId(db.creators, a.creator_id)?.name} ${a.status === 'invited' ? 'was invited to' : 'applied to'} ${byId(db.campaigns, a.campaign_id)?.title}` })), ...subs.map((s) => ({ id: s.id, at: s.created_at, text: `${byId(db.creators, s.creator_id)?.name} submitted a video` }))]
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, 6),
    }
  },

  // Creator
  save_creator({ creator_id, ...fields }) {
    const db = loadDb()
    let creator = creator_id && byId(db.creators, creator_id)
    if (creator) Object.assign(creator, fields)
    else {
      creator = {
        id: nextId('creator'),
        avatar_color: '#3B82F6',
        categories: [],
        platforms: [],
        stats: { views: 0, engagement_rate: 0, posts: 0, approved: 0, rejected: 0 },
        rating: { score: 0, count: 0 },
        tier: 'new',
        is_verified: false,
        videos: [],
        audience: { female: 50, male: 50, countries: [] },
        joined_at: now(),
        last_active_at: now(),
        ...fields,
      }
      db.creators.push(creator)
    }
    saveDb()
    return { creator }
  },
  apply_to_campaign({ campaign_id, creator_id, pitch }) {
    const db = loadDb()
    if (!byId(db.campaigns, campaign_id)) fail('not_found', 'This campaign is no longer available.')
    let application = db.applications.find((a) => a.campaign_id === campaign_id && a.creator_id === creator_id)
    if (application?.status === 'invited') application.status = 'accepted'
    if (!application) {
      application = { id: nextId('app'), campaign_id, creator_id, status: 'applied', fit: 'good', pitch: pitch || '', created_at: now() }
      db.applications.push(application)
    }
    saveDb()
    return { application: withPeople(db, application) }
  },
  async upload_video({ file, onProgress }) {
    if (!file || !String(file.type).startsWith('video/')) fail('invalid_input', 'Choose a video file.', [{ field: 'file', message: 'Choose a video file.' }])
    for (let p = 0; p <= 100; p += 20) {
      onProgress?.(p)
      await delay(120)
    }
    const video_ref = `video_${Date.now().toString(36)}`
    await saveVideo(video_ref, file)
    return { video_ref }
  },
  submit_content({ campaign_id, creator_id, video_ref, caption, platform }) {
    const db = loadDb()
    const application = db.applications.find((a) => a.campaign_id === campaign_id && a.creator_id === creator_id && a.status === 'accepted')
    if (!application) fail('invalid_state', 'You can submit once the brand accepts you.')
    if (!video_ref) fail('invalid_input', 'Upload your video first.', [{ field: 'file', message: 'Upload your video first.' }])
    const revision = db.submissions.filter((s) => s.campaign_id === campaign_id && s.creator_id === creator_id).length + 1
    const submission = { id: nextId('sub'), campaign_id, creator_id, application_id: application.id, video_ref, caption: caption || '', platform: platform || null, status: 'in_review', feedback: '', revision, created_at: now() }
    db.submissions.push(submission)
    saveDb()
    return { submission: withPeople(db, submission) }
  },
  get_creator_dashboard({ creator_id }) {
    const db = loadDb()
    const apps = db.applications.filter((a) => a.creator_id === creator_id).map((a) => withPeople(db, a))
    const creator = byId(db.creators, creator_id)
    const recommended = db.campaigns
      .filter((c) => c.is_on_marketplace && c.status === 'active' && !apps.some((a) => a.campaign_id === c.id))
      .sort((a, b) => (creator?.categories.some((x) => b.categories.includes(x)) ? 1 : 0) - (creator?.categories.some((x) => a.categories.includes(x)) ? 1 : 0))
      .slice(0, 6)
      .map((c) => withBrand(db, c))
    const subs = db.submissions.filter((s) => s.creator_id === creator_id)
    return {
      creator,
      applications: apps,
      active_jobs: apps.filter((a) => a.status === 'accepted'),
      invitations: apps.filter((a) => a.status === 'invited'),
      submissions: subs,
      recommended,
      totals: { applied: apps.length, active: apps.filter((a) => a.status === 'accepted').length, approved_videos: subs.filter((s) => s.status === 'approved').length },
    }
  },

  // Messages (both roles)
  list_conversations({ role, brand_id, creator_id }) {
    const db = loadDb()
    const conversations = db.conversations
      .filter((c) => (role === 'brand' ? c.brand_id === brand_id : c.creator_id === creator_id))
      .map((c) => {
        const thread = db.messages.filter((m) => m.conversation_id === c.id).sort((a, b) => a.created_at.localeCompare(b.created_at))
        return {
          ...c,
          brand: byId(db.brands, c.brand_id),
          creator: byId(db.creators, c.creator_id),
          campaign: byId(db.campaigns, c.campaign_id) ?? null,
          last_message: thread.at(-1) ?? null,
          unread_count: thread.filter((m) => !m.read_by.includes(role)).length,
        }
      })
      .sort((a, b) => (b.last_message?.created_at ?? b.updated_at).localeCompare(a.last_message?.created_at ?? a.updated_at))
    return { conversations }
  },
  list_messages({ conversation_id, role }) {
    const db = loadDb()
    const thread = db.messages.filter((m) => m.conversation_id === conversation_id).sort((a, b) => a.created_at.localeCompare(b.created_at))
    thread.forEach((m) => {
      if (role && !m.read_by.includes(role)) m.read_by.push(role)
    })
    saveDb()
    return { messages: thread }
  },
  send_message({ conversation_id, brand_id, creator_id, campaign_id, sender_role, body }) {
    const db = loadDb()
    if (!String(body || '').trim()) fail('invalid_input', 'Write a message first.', [{ field: 'body', message: 'Write a message first.' }])
    let conversation = conversation_id
      ? byId(db.conversations, conversation_id)
      : db.conversations.find((c) => c.brand_id === brand_id && c.creator_id === creator_id)
    if (!conversation) {
      conversation = { id: nextId('conv'), brand_id, creator_id, campaign_id: campaign_id ?? null, updated_at: now() }
      db.conversations.push(conversation)
    }
    const message = { id: nextId('msg'), conversation_id: conversation.id, sender_role, body: body.trim(), created_at: now(), read_by: [sender_role] }
    db.messages.push(message)
    conversation.updated_at = message.created_at
    saveDb()
    return { message, conversation }
  },
}

async function call(name, payload = {}) {
  if (API_MODE === 'live') {
    if (name === 'upload_video') {
      // Live upload has no byte progress: show progress around the request.
      const { onProgress, ...rest } = payload
      onProgress?.(15)
      const out = await invokeLive(name, rest)
      onProgress?.(100)
      return out
    }
    return invokeLive(name, payload)
  }
  await delay()
  const handler = handlers[name]
  if (!handler) throw new ApiError({ code: 'not_found', message: `Unknown function ${name}` })
  return handler(payload)
}

// Public surface. camelCase wrappers around the snake_case backend functions.
export const api = {
  listCampaigns: (p) => call('list_campaigns', p),
  getCampaign: (p) => call('get_campaign', p),
  listCreators: (p) => call('list_creators', p),
  getCreator: (p) => call('get_creator', p),
  getBrand: (p) => call('get_brand', p),
  researchBrand: (p) => call('research_brand', p),
  saveBrand: (p) => call('save_brand', p),
  createCampaign: (p) => call('create_campaign', p),
  updateCampaign: (p) => call('update_campaign', p),
  listApplications: (p) => call('list_applications', p),
  reviewApplication: (p) => call('review_application', p),
  inviteCreator: (p) => call('invite_creator', p),
  listSubmissions: (p) => call('list_submissions', p),
  reviewSubmission: (p) => call('review_submission', p),
  getBrandDashboard: (p) => call('get_brand_dashboard', p),
  saveCreator: (p) => call('save_creator', p),
  applyToCampaign: (p) => call('apply_to_campaign', p),
  uploadVideo: (p) => call('upload_video', p),
  submitContent: (p) => call('submit_content', p),
  getCreatorDashboard: (p) => call('get_creator_dashboard', p),
  listConversations: (p) => call('list_conversations', p),
  listMessages: (p) => call('list_messages', p),
  sendMessage: (p) => call('send_message', p),
}

export function resetDemoData() {
  resetDb()
}
