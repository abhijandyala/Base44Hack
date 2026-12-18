// Seed data for the marketplace, copied from the frontend's src/lib/creatory/fixtures.js.
// Loaded once into MarketRecord when the marketplace is empty (or by seed_marketplace).
// Seed data for Creatory. Everything here is fictional demo data.
// Field names are deliberately general (snake_case) so the backend can match them 1:1.

const DAY = 24 * 60 * 60 * 1000
const ago = (days) => new Date(Date.UTC(2026, 11, 11) - days * DAY).toISOString()
const ahead = (days) => new Date(Date.UTC(2026, 11, 11) + days * DAY).toISOString()

export const CATEGORIES = [
  'Beauty', 'Fashion', 'Fitness', 'Food & Drink', 'Tech', 'Gaming', 'Travel', 'Home', 'Pets', 'Finance', 'Apps', 'Outdoors',
]

export const PLATFORMS = ['tiktok', 'instagram', 'youtube', 'facebook', 'x', 'linkedin']

export const CONTENT_TYPES = [
  { value: 'ugc_video', label: 'UGC video', description: 'Creators film videos you run as ads.' },
  { value: 'organic_post', label: 'Organic post', description: 'Creators post on their own accounts.' },
  { value: 'influencer_post', label: 'Influencer post', description: 'Sponsored posts to an engaged audience.' },
  { value: 'review', label: 'Product review', description: 'Honest hands-on product reviews.' },
  { value: 'unboxing', label: 'Unboxing', description: 'First-impression unboxing videos.' },
  { value: 'tutorial', label: 'Tutorial', description: 'How-to videos that show the product in use.' },
]

export const brands = [
  { id: 'brand_northwind', name: 'Northwind Coffee', domain: 'northwindcoffee.co', logo_color: '#7C4A2D', description: 'Small-batch coffee roaster shipping fresh beans every week.', niches: ['Food & Drink', 'Home'], is_verified: true, created_at: ago(220) },
  { id: 'brand_lumen', name: 'Lumen Skin', domain: 'lumenskin.com', logo_color: '#E58FB0', description: 'Clean skincare for sensitive skin.', niches: ['Beauty'], is_verified: true, created_at: ago(180) },
  { id: 'brand_trailhead', name: 'Trailhead Gear', domain: 'trailheadgear.com', logo_color: '#2F6B4F', description: 'Camera bags and outdoor packs built for creators.', niches: ['Outdoors', 'Tech', 'Travel'], is_verified: true, created_at: ago(140) },
  { id: 'brand_pixelpaws', name: 'Pixel Paws', domain: 'pixelpaws.app', logo_color: '#F59E0B', description: 'Smart pet feeders and an app to track your pet’s day.', niches: ['Pets', 'Apps'], is_verified: false, created_at: ago(60) },
  { id: 'brand_fable', name: 'Fable Fitness', domain: 'fablefit.com', logo_color: '#6366F1', description: 'At-home workout programs with coaches who keep you honest.', niches: ['Fitness', 'Apps'], is_verified: true, created_at: ago(95) },
  { id: 'brand_coinlane', name: 'Coinlane', domain: 'coinlane.io', logo_color: '#0EA5E9', description: 'Budgeting app that makes saving automatic.', niches: ['Finance', 'Apps'], is_verified: false, created_at: ago(20) },
]

const C = (id, name, handle, location, age, color, categories, platforms, stats, extra = {}) => ({
  id, name, handle, location, age, avatar_color: color, categories, platforms,
  bio: extra.bio ?? `${categories[0]} creator making honest, fast-paced videos.`,
  stats,
  rating: extra.rating ?? { score: 4.8, count: 6 },
  tier: extra.tier ?? 'pro',
  is_verified: extra.is_verified ?? true,
  last_active_at: ago(extra.active ?? 0.5),
  joined_at: ago(extra.joined ?? 300),
  audience: extra.audience ?? { female: 64, male: 36, countries: [{ code: 'US', share: 71 }, { code: 'CA', share: 9 }, { code: 'GB', share: 7 }] },
  videos: [0, 1, 2].map((i) => ({ id: `${id}_v${i}`, title: extra.titles?.[i] ?? ['Day in my life', 'Honest review', 'Get ready with me'][i], views: Math.round(stats.views / (3 + i * 2)) })),
})

export const creators = [
  C('creator_maya', 'Maya Torres', 'mayamakes', 'Austin, TX', 24, '#F472B6', ['Beauty', 'Fashion'], [{ platform: 'tiktok', handle: '@mayamakes', followers: 182000 }, { platform: 'instagram', handle: '@mayamakes', followers: 64000 }], { views: 7900000, engagement_rate: 6.4, posts: 1800, approved: 33, rejected: 0 }, { tier: 'top', rating: { score: 5, count: 12 } }),
  C('creator_jordan', 'Jordan Blake', 'jordanbuilds', 'Denver, CO', 29, '#60A5FA', ['Tech', 'Apps'], [{ platform: 'youtube', handle: '@jordanbuilds', followers: 94000 }, { platform: 'tiktok', handle: '@jordanbuilds', followers: 51000 }], { views: 3800000, engagement_rate: 4.2, posts: 689, approved: 14, rejected: 1 }),
  C('creator_priya', 'Priya Nair', 'priyaeats', 'Chicago, IL', 27, '#FBBF24', ['Food & Drink', 'Home'], [{ platform: 'instagram', handle: '@priyaeats', followers: 120000 }, { platform: 'tiktok', handle: '@priyaeats', followers: 77000 }], { views: 18900000, engagement_rate: 5.4, posts: 3200, approved: 21, rejected: 0 }, { tier: 'top', rating: { score: 4.9, count: 9 } }),
  C('creator_leo', 'Leo Park', 'leoontrail', 'Portland, OR', 31, '#34D399', ['Outdoors', 'Travel'], [{ platform: 'youtube', handle: '@leoontrail', followers: 210000 }, { platform: 'instagram', handle: '@leoontrail', followers: 88000 }], { views: 22700000, engagement_rate: 7.9, posts: 756, approved: 18, rejected: 0 }, { tier: 'top' }),
  C('creator_ava', 'Ava Collins', 'avalifts', 'Miami, FL', 23, '#A78BFA', ['Fitness'], [{ platform: 'tiktok', handle: '@avalifts', followers: 340000 }], { views: 623000, engagement_rate: 22.7, posts: 410, approved: 6, rejected: 0 }, { tier: 'rising', rating: { score: 5, count: 1 } }),
  C('creator_sam', 'Sam Okafor', 'samsaves', 'Atlanta, GA', 26, '#22D3EE', ['Finance', 'Apps'], [{ platform: 'tiktok', handle: '@samsaves', followers: 58000 }, { platform: 'youtube', handle: '@samsaves', followers: 22000 }], { views: 264000, engagement_rate: 4.5, posts: 190, approved: 3, rejected: 0 }, { tier: 'rising', rating: { score: 4.5, count: 1 } }),
  C('creator_nina', 'Nina Alvarez', 'ninaandbiscuit', 'San Diego, CA', 25, '#FB923C', ['Pets', 'Home'], [{ platform: 'instagram', handle: '@ninaandbiscuit', followers: 143000 }, { platform: 'tiktok', handle: '@ninaandbiscuit', followers: 96000 }], { views: 5200000, engagement_rate: 8.1, posts: 920, approved: 11, rejected: 1 }),
  C('creator_eli', 'Eli Brooks', 'eliplays', 'Seattle, WA', 22, '#4ADE80', ['Gaming', 'Tech'], [{ platform: 'youtube', handle: '@eliplays', followers: 410000 }, { platform: 'tiktok', handle: '@eliplays', followers: 128000 }], { views: 31000000, engagement_rate: 9.3, posts: 1300, approved: 9, rejected: 0 }, { tier: 'top', rating: { score: 4.7, count: 5 } }),
  C('creator_zoe', 'Zoe Kim', 'zoeglow', 'New York, NY', 21, '#F87171', ['Beauty'], [{ platform: 'tiktok', handle: '@zoeglow', followers: 3700 }], { views: 170000, engagement_rate: 20.9, posts: 88, approved: 0, rejected: 0 }, { tier: 'new', is_verified: false, rating: { score: 0, count: 0 }, joined: 40 }),
  C('creator_marco', 'Marco Rossi', 'marcobrews', 'Boston, MA', 33, '#C084FC', ['Food & Drink'], [{ platform: 'instagram', handle: '@marcobrews', followers: 47000 }], { views: 1200000, engagement_rate: 5.9, posts: 540, approved: 7, rejected: 0 }),
  C('creator_hana', 'Hana Sato', 'hanahomes', 'Los Angeles, CA', 28, '#2DD4BF', ['Home', 'Fashion'], [{ platform: 'instagram', handle: '@hanahomes', followers: 230000 }, { platform: 'youtube', handle: '@hanahomes', followers: 61000 }], { views: 9400000, engagement_rate: 6.8, posts: 1100, approved: 15, rejected: 1 }, { tier: 'top' }),
  C('creator_omar', 'Omar Haddad', 'omarmoves', 'Houston, TX', 30, '#FACC15', ['Fitness', 'Outdoors'], [{ platform: 'tiktok', handle: '@omarmoves', followers: 75000 }, { platform: 'instagram', handle: '@omarmoves', followers: 39000 }], { views: 2100000, engagement_rate: 7.2, posts: 610, approved: 4, rejected: 0 }, { tier: 'rising' }),
]

const K = (id, brand_id, title, content_type, platforms, deliverables, rate, categories, description, extra = {}) => ({
  id, brand_id, title, content_type, platforms, deliverables, rate, categories, description,
  requirements: extra.requirements ?? { min_followers: 1000, locations: ['US'], age_min: 18 },
  status: extra.status ?? 'active',
  is_on_marketplace: extra.is_on_marketplace ?? true,
  cover_seed: extra.cover_seed ?? id,
  starts_at: ago(extra.started ?? 10),
  ends_at: extra.ongoing ? null : ahead(extra.ends ?? 30),
  created_at: ago(extra.started ?? 10),
  spots: extra.spots ?? 10,
})

export const campaigns = [
  K('campaign_northwind_morning', 'brand_northwind', 'Morning ritual coffee reels', 'ugc_video', ['tiktok', 'instagram'], [{ platform: 'tiktok', count: 2 }, { platform: 'instagram', count: 1 }], { amount: 150, unit: 'video', bonus_per_1k_views: 1 }, ['Food & Drink', 'Home'], 'Show your morning routine with a fresh bag of Northwind beans: grind, brew, first sip. Natural light, no voiceover script needed.'),
  K('campaign_lumen_routine', 'brand_lumen', 'Sensitive-skin night routine', 'ugc_video', ['tiktok'], [{ platform: 'tiktok', count: 3 }], { amount: 300, unit: 'month', bonus_per_1k_views: 1 }, ['Beauty'], 'Film your real night routine with the Lumen calm serum. We want honest texture shots and a before/after after 14 days.', { started: 4 }),
  K('campaign_trailhead_fit', 'brand_trailhead', 'Does it fit? Camera bag test', 'review', ['youtube', 'tiktok'], [{ platform: 'youtube', count: 1 }, { platform: 'tiktok', count: 1 }], { amount: 250, unit: 'video', bonus_per_1k_views: 0 }, ['Outdoors', 'Tech'], 'Pack your real kit into the Trailhead 20L and show what fits with the dividers adjusted. Shoppers keep asking, so answer it on camera.', { started: 2 }),
  K('campaign_pixelpaws_feeder', 'brand_pixelpaws', 'Smart feeder unboxing with your pet', 'unboxing', ['instagram', 'tiktok'], [{ platform: 'instagram', count: 1 }, { platform: 'tiktok', count: 1 }], { amount: 120, unit: 'video', bonus_per_1k_views: 2 }, ['Pets'], 'Unbox the Pixel Paws feeder, set it up in under a minute, and capture your pet’s reaction to the first scheduled meal.', { ongoing: true, started: 15 }),
  K('campaign_fable_30day', 'brand_fable', '30-day home workout challenge', 'organic_post', ['tiktok', 'instagram', 'youtube'], [{ platform: 'tiktok', count: 4 }, { platform: 'instagram', count: 2 }], { amount: 500, unit: 'month', bonus_per_1k_views: 1 }, ['Fitness'], 'Document a 30-day challenge with the Fable app. Weekly check-ins, real progress, no fake transformations.', { started: 7 }),
  K('campaign_coinlane_save', 'brand_coinlane', 'How I saved my first $1,000', 'tutorial', ['tiktok', 'youtube'], [{ platform: 'tiktok', count: 2 }], { amount: 200, unit: 'video', bonus_per_1k_views: 1 }, ['Finance', 'Apps'], 'Walk through how you set up automatic saving in Coinlane. Screen recording plus face cam works great.', { started: 1 }),
  K('campaign_northwind_gift', 'brand_northwind', 'Holiday gift box unboxing', 'unboxing', ['instagram'], [{ platform: 'instagram', count: 2 }], { amount: 100, unit: 'video', bonus_per_1k_views: 0 }, ['Food & Drink'], 'Unbox the holiday sampler and pick your favorite roast. Cozy setting encouraged.', { ends: 12, started: 3 }),
  K('campaign_lumen_spf', 'brand_lumen', 'Daily SPF that doesn’t pill', 'influencer_post', ['instagram', 'tiktok'], [{ platform: 'instagram', count: 1 }, { platform: 'tiktok', count: 2 }], { amount: 400, unit: 'month', bonus_per_1k_views: 1 }, ['Beauty', 'Fashion'], 'Show the SPF under your everyday makeup, mid-day check-in included.', { started: 12 }),
  K('campaign_trailhead_trip', 'brand_trailhead', 'Weekend trip packing list', 'ugc_video', ['instagram', 'youtube'], [{ platform: 'instagram', count: 2 }, { platform: 'youtube', count: 1 }], { amount: 180, unit: 'video', bonus_per_1k_views: 1 }, ['Travel', 'Outdoors'], 'Pack for a two-day trip with the Trailhead pack and narrate every pocket you use.', { started: 20 }),
  K('campaign_eli_gaming', 'brand_pixelpaws', 'Pet cam moments compilation', 'organic_post', ['tiktok'], [{ platform: 'tiktok', count: 3 }], { amount: 90, unit: 'video', bonus_per_1k_views: 2 }, ['Pets', 'Apps'], 'Clip the funniest moments your pet cam caught this week.', { started: 6 }),
]

export const applications = [
  { id: 'app_1', campaign_id: 'campaign_trailhead_fit', creator_id: 'creator_leo', status: 'applied', fit: 'great', pitch: 'I carry a full-frame kit every weekend. Happy to show the divider setup.', created_at: ago(1) },
  { id: 'app_2', campaign_id: 'campaign_trailhead_fit', creator_id: 'creator_jordan', status: 'applied', fit: 'good', pitch: 'Tech reviewer, can do a clean desk-style fit test.', created_at: ago(1.5) },
  { id: 'app_3', campaign_id: 'campaign_trailhead_fit', creator_id: 'creator_omar', status: 'applied', fit: 'fair', pitch: 'Outdoor fitness creator, can show it on a trail run.', created_at: ago(2) },
  { id: 'app_4', campaign_id: 'campaign_lumen_routine', creator_id: 'creator_maya', status: 'accepted', fit: 'great', pitch: 'Sensitive skin here too, this is my real routine.', created_at: ago(3) },
  { id: 'app_5', campaign_id: 'campaign_lumen_routine', creator_id: 'creator_zoe', status: 'applied', fit: 'good', pitch: 'New creator but my GRWMs do really well.', created_at: ago(0.5) },
  { id: 'app_6', campaign_id: 'campaign_northwind_morning', creator_id: 'creator_priya', status: 'accepted', fit: 'great', pitch: 'Coffee is half my content already.', created_at: ago(6) },
  { id: 'app_7', campaign_id: 'campaign_northwind_morning', creator_id: 'creator_marco', status: 'applied', fit: 'great', pitch: 'Home barista, I can do latte art too.', created_at: ago(2) },
  { id: 'app_8', campaign_id: 'campaign_pixelpaws_feeder', creator_id: 'creator_nina', status: 'accepted', fit: 'great', pitch: 'Biscuit is ready for his close-up.', created_at: ago(8) },
  { id: 'app_9', campaign_id: 'campaign_trailhead_trip', creator_id: 'creator_hana', status: 'accepted', fit: 'great', pitch: 'Weekend trips are my whole feed. I pack light and film everything.', created_at: ago(18) },
  { id: 'app_10', campaign_id: 'campaign_trailhead_trip', creator_id: 'creator_omar', status: 'accepted', fit: 'good', pitch: 'I can pack it for a trail-run weekend.', created_at: ago(16) },
  { id: 'app_11', campaign_id: 'campaign_trailhead_trip', creator_id: 'creator_ava', status: 'applied', fit: 'fair', pitch: 'Gym-to-weekend packing could be fun.', created_at: ago(0.8) },
]

export const submissions = [
  { id: 'sub_1', campaign_id: 'campaign_lumen_routine', creator_id: 'creator_maya', application_id: 'app_4', caption: 'Night routine with the calm serum, day 1.', video_ref: null, status: 'in_review', feedback: '', revision: 1, created_at: ago(0.4) },
  { id: 'sub_2', campaign_id: 'campaign_northwind_morning', creator_id: 'creator_priya', application_id: 'app_6', caption: 'Slow morning pour-over with Northwind Ethiopia.', video_ref: null, status: 'approved', feedback: 'Love the lighting.', revision: 1, created_at: ago(4) },
  { id: 'sub_4', campaign_id: 'campaign_trailhead_trip', creator_id: 'creator_hana', application_id: 'app_9', platform: 'instagram', caption: 'Everything I packed for two days in Big Sur.', video_ref: null, status: 'approved', feedback: 'Perfect pocket-by-pocket walkthrough.', revision: 1, created_at: ago(9) },
  { id: 'sub_5', campaign_id: 'campaign_trailhead_trip', creator_id: 'creator_hana', application_id: 'app_9', platform: 'youtube', caption: 'Long version: weekend pack, every pocket.', video_ref: null, status: 'approved', feedback: '', revision: 1, created_at: ago(5) },
  { id: 'sub_6', campaign_id: 'campaign_trailhead_trip', creator_id: 'creator_omar', application_id: 'app_10', platform: 'instagram', caption: 'Trail-run weekend, packed in 3 minutes.', video_ref: null, status: 'in_review', feedback: '', revision: 1, created_at: ago(0.2) },
  { id: 'sub_3', campaign_id: 'campaign_pixelpaws_feeder', creator_id: 'creator_nina', application_id: 'app_8', caption: 'Biscuit vs the robot feeder.', video_ref: null, status: 'changes_requested', feedback: 'Can you show the app scheduling screen for 2 seconds?', revision: 1, created_at: ago(5) },
]

export const conversations = [
  { id: 'conv_1', brand_id: 'brand_lumen', creator_id: 'creator_maya', campaign_id: 'campaign_lumen_routine', updated_at: ago(0.3) },
  { id: 'conv_2', brand_id: 'brand_northwind', creator_id: 'creator_priya', campaign_id: 'campaign_northwind_morning', updated_at: ago(2) },
  { id: 'conv_3', brand_id: 'brand_trailhead', creator_id: 'creator_leo', campaign_id: 'campaign_trailhead_fit', updated_at: ago(1) },
  { id: 'conv_4', brand_id: 'brand_trailhead', creator_id: 'creator_hana', campaign_id: 'campaign_trailhead_trip', updated_at: ago(5) },
]

export const messages = [
  { id: 'msg_1', conversation_id: 'conv_1', sender_role: 'brand', body: 'Hi Maya! Excited to have you on the routine campaign.', created_at: ago(2), read_by: ['brand', 'creator'] },
  { id: 'msg_2', conversation_id: 'conv_1', sender_role: 'creator', body: 'Thank you! First video is uploaded for review.', created_at: ago(0.3), read_by: ['creator'] },
  { id: 'msg_3', conversation_id: 'conv_2', sender_role: 'creator', body: 'Shot it this morning, the light was perfect.', created_at: ago(4), read_by: ['brand', 'creator'] },
  { id: 'msg_4', conversation_id: 'conv_2', sender_role: 'brand', body: 'Approved, it looks great. Thank you!', created_at: ago(2), read_by: ['brand', 'creator'] },
  { id: 'msg_6', conversation_id: 'conv_4', sender_role: 'brand', body: 'Both videos approved. The Big Sur one is already our best performer!', created_at: ago(5), read_by: ['brand', 'creator'] },
  { id: 'msg_5', conversation_id: 'conv_3', sender_role: 'creator', body: 'I can show the 24-70 fitting with the dividers moved. Want both lens options?', created_at: ago(1), read_by: ['creator'] },
]

// Product photos and UGC stills (generated for the demo, hosted in the Base44 media library).
const CAMPAIGN_COVERS = {
  campaign_northwind_morning: 'https://media.base44.com/images/public/6b1c17f2a584f8128e13c656/91f24279741e9da94d687871fc8b55f5_campaign-cover-0.jpg',
  campaign_lumen_routine: 'https://media.base44.com/images/public/6b1c17f2a584f8128e13c656/257235952e9c4c33047790b00c734fc9_campaign-cover-1.jpg',
  campaign_trailhead_fit: 'https://media.base44.com/images/public/6b1c17f2a584f8128e13c656/27a34f05ae385115eaf1283c6571efcf_campaign-cover-2.jpg',
  campaign_pixelpaws_feeder: 'https://media.base44.com/images/public/6b1c17f2a584f8128e13c656/f653c9bb99a53e125ae22eae386910fa_campaign-cover-3.jpg',
  campaign_fable_30day: 'https://media.base44.com/images/public/6b1c17f2a584f8128e13c656/3df7a444098847dd8125b0a6f69546f7_campaign-cover-4.jpg',
  campaign_coinlane_save: 'https://media.base44.com/images/public/6b1c17f2a584f8128e13c656/096fe00c862912f6de779406770360e2_campaign-cover-5.jpg',
  campaign_northwind_gift: 'https://media.base44.com/images/public/6b1c17f2a584f8128e13c656/ea10bb37668b2944fbb64f6830e4271e_campaign-cover-6.jpg',
  campaign_lumen_spf: 'https://media.base44.com/images/public/6b1c17f2a584f8128e13c656/d2e3153bc0e30d90833581ec9fcc52f6_campaign-cover-7.jpg',
  campaign_trailhead_trip: 'https://media.base44.com/images/public/6b1c17f2a584f8128e13c656/a6a1e5931b2b7e73fb76923a4aecbb8a_campaign-cover-8.jpg',
  campaign_eli_gaming: 'https://media.base44.com/images/public/6b1c17f2a584f8128e13c656/4c3f821c38bf33546bfdffef92067e2a_campaign-cover-9.jpg',
}
const CREATOR_STILLS = {
  creator_maya: 'https://media.base44.com/images/public/6b1c17f2a584f8128e13c656/6b300d3a8aed0d626845a508711f4b78_creator-still-10.jpg',
  creator_jordan: 'https://media.base44.com/images/public/6b1c17f2a584f8128e13c656/14ee54c90b572ace9f5d923b7b0b1882_creator-still-11.jpg',
  creator_priya: 'https://media.base44.com/images/public/6b1c17f2a584f8128e13c656/b70e0b986eac748156c01ef6cf4d73c3_creator-still-12.jpg',
  creator_leo: 'https://media.base44.com/images/public/6b1c17f2a584f8128e13c656/e4a1a7435a496bfa56aa67630ab8dd9b_creator-still-13.jpg',
  creator_ava: 'https://media.base44.com/images/public/6b1c17f2a584f8128e13c656/d0c5d2f0764945b103b420d563fac7ba_creator-still-14.jpg',
  creator_sam: 'https://media.base44.com/images/public/6b1c17f2a584f8128e13c656/7d17628ca1797125eb3d5c5d97cbe420_creator-still-15.jpg',
  creator_nina: 'https://media.base44.com/images/public/6b1c17f2a584f8128e13c656/2c559a8b72a70dbd4909eff4de2e5c8f_creator-still-16.jpg',
  creator_eli: 'https://media.base44.com/images/public/6b1c17f2a584f8128e13c656/11e978e86b9ae12c41b5136cb3bd569e_creator-still-17.jpg',
  creator_zoe: 'https://media.base44.com/images/public/6b1c17f2a584f8128e13c656/1630426d5906db01acfd9f1e89e6bfb2_creator-still-18.jpg',
  creator_marco: 'https://media.base44.com/images/public/6b1c17f2a584f8128e13c656/e19620d1558ccd90148eafc702d55044_creator-still-19.jpg',
  creator_hana: 'https://media.base44.com/images/public/6b1c17f2a584f8128e13c656/65ca5d2110d6404e95e1efbe5d15de6f_creator-still-20.jpg',
  creator_omar: 'https://media.base44.com/images/public/6b1c17f2a584f8128e13c656/329856cf27e95043738f75b04c1ba5d9_creator-still-21.jpg',
}
for (const c of campaigns) c.cover_url = CAMPAIGN_COVERS[c.id] ?? null
for (const c of creators) {
  c.cover_url = CREATOR_STILLS[c.id] ?? null
  c.videos = c.videos.map((v) => ({ ...v, thumbnail_url: c.cover_url }))
}
