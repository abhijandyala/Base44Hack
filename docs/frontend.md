# Creatory frontend notes

Frontend owner's notes for the shared Base44 app. Backend files (`base44/`, `docs/backend.md`) belong to the backend teammate.

Creatory is a two-sided marketplace. **Brands** post short-form video campaigns. **Creators** browse the marketplace, apply, film and submit. Brands then review and approve. The UX follows the reference recordings (brand side) and mirrors them for the creator side. **There is no payment UI.** A campaign's rate is listing information only.

## Entry points

| Who | Path |
|---|---|
| Everyone (signed out) | `/` marketplace, `/campaigns/$campaignId`, `/creators/$creatorId` |
| Sign in | `/sign-in?role=creator` ("Earn as a creator") or `/sign-in?role=brand` ("Hire creators") |
| New brand | `/brand/onboarding` → `/brand/onboarding/creators` → `/brand/onboarding/launch` → `/brand` |
| Brand app | `/brand`, `/brand/discover`, `/brand/campaigns`, `/brand/campaigns/new`, `/brand/campaigns/$campaignId`, `/brand/applicants`, `/brand/submissions`, `/brand/messages`, `/brand/analytics`, `/brand/settings` |
| New creator | `/creator/onboarding` → `/creator` |
| Creator app | `/creator`, `/creator/marketplace`, `/creator/marketplace/$campaignId`, `/creator/jobs`, `/creator/jobs/$campaignId`, `/creator/messages`, `/creator/profile` |

Sign-in has three options:
- **Base44 hosted login** (`signInWithBase44`): the chosen role is remembered and applied when the user comes back.
- **Local account** for the demo.
- **Demo account** per role: brand = Trailhead Gear, creator = Maya Torres. Both are seeded with data.

## Code layout

| Path | What |
|---|---|
| `src/lib/creatory/api.js` | **The only data access.** One function per backend function. Fixture mode by default. |
| `src/lib/creatory/fixtures.js` | Seed data. Defines every field name the frontend reads. |
| `src/lib/creatory/session.jsx` | Who is signed in and as which role (presentation only; the backend enforces access). |
| `src/components/creatory/ui.jsx`, `cards.jsx`, `shell.jsx` | Shared UI kit, cards, layouts |
| `src/components/creatory/{public,onboarding,brand,creator,messages}/` | Screens |

## Switching to the live backend

In `src/lib/creatory/api.js`, set `DEFAULT_MODE = 'live'` (or set `VITE_CREATORY_API=live`). Each call then becomes `base44.functions.invoke('<name>', payload)` and reads `res.data.data`. Errors are read from `err.response.data` (`{ code, message, field_errors: [{field, message}] }`), matching `docs/backend.md`.

## Backend functions the frontend calls (names and fields are proposals; rename together)

| Function | Input | `data` |
|---|---|---|
| `list_campaigns` | `{ search?, category?, platform?, content_type?, brand_id?, status?, only_marketplace? }` | `{ campaigns: Campaign+brand+applicants_count+creators_count[] }` |
| `get_campaign` | `{ campaign_id, creator_id? }` | `{ campaign, my_application }` |
| `list_creators` | `{ search?, category?, platform?, tier? }` | `{ creators }` |
| `get_creator` | `{ creator_id }` | `{ creator, history: Campaign[] }` |
| `get_brand` / `save_brand` | `{ brand_id }` / `{ brand_id?, name, domain, description, niches, logo_color, goal?, experience?, target? }` | `{ brand }` |
| `research_brand` | `{ domain }` | `{ brand_profile: { name, domain, description, niches, logo_color } }` (AI, e.g. Oasis) |
| `create_campaign` / `update_campaign` | Campaign fields / `{ campaign_id, ...patch }` | `{ campaign }` |
| `list_applications` | `{ brand_id?, campaign_id?, creator_id?, status?, fit? }` | `{ applications: Application+creator+campaign[] }` |
| `review_application` | `{ application_id, action: 'accept'\|'reject' }` | `{ application }` |
| `invite_creator` | `{ campaign_id, creator_id }` | `{ application }` (status `invited`) |
| `apply_to_campaign` | `{ campaign_id, creator_id, pitch? }` | `{ application }` (accepts an invite) |
| `upload_video` | multipart `{ file }` | `{ video_ref }` |
| `submit_content` | `{ campaign_id, creator_id, video_ref, caption, platform? }` | `{ submission }` |
| `list_submissions` | `{ brand_id?, creator_id?, campaign_id?, status? }` | `{ submissions: Submission+creator+campaign+video_url[] }` |
| `review_submission` | `{ submission_id, action: 'approve'\|'request_changes', feedback? }` | `{ submission }` |
| `get_brand_dashboard` | `{ brand_id }` | `{ checklist, totals, series, needs_attention, recent_activity }` |
| `save_creator` | `{ creator_id?, name, handle, location, age, bio, categories, content_types, platforms, avatar_color }` | `{ creator }` |
| `get_creator_dashboard` | `{ creator_id }` | `{ creator, applications, active_jobs, invitations, submissions, recommended, totals }` |
| `list_conversations` | `{ role, brand_id?, creator_id? }` | `{ conversations: +brand+creator+campaign+last_message+unread_count }` |
| `list_messages` | `{ conversation_id, role }` | `{ messages }` (marks read for `role`) |
| `send_message` | `{ conversation_id? , brand_id?, creator_id?, campaign_id?, sender_role, body }` | `{ message, conversation }` |

### Entities (field names)

- **Brand:** `id, name, domain, logo_color, description, niches[], is_verified, created_at`
- **Campaign:**
  - Core: `id, brand_id, title, description, content_type, platforms[], deliverables[{platform,count}], categories[]`
  - Listing: `rate{amount,unit:'video'|'month',bonus_per_1k_views}`, `requirements{min_followers,locations[],age_min}`, `status:'active'|'draft'|'archived'`, `is_on_marketplace`, `cover_seed`
  - Dates and limits: `starts_at, ends_at|null, spots, created_at`
- **Creator:**
  - Profile: `id, name, handle, location, age, bio, avatar_color, categories[], platforms[{platform,handle,followers}]`
  - Stats: `stats{views,engagement_rate,posts,approved,rejected}`, `rating{score,count}`, `tier:'new'|'rising'|'pro'|'top'`, `is_verified`
  - Activity and audience: `last_active_at, joined_at, audience{female,male,countries[{code,share}]}, videos[{id,title,views}]`
- **Application:** `id, campaign_id, creator_id, status:'applied'|'invited'|'accepted'|'rejected', fit:'great'|'good'|'fair', pitch, created_at`
- **Submission:** `id, campaign_id, creator_id, application_id, video_ref, caption, platform, status:'in_review'|'approved'|'changes_requested', feedback, revision, created_at`
- **Conversation:** `id, brand_id, creator_id, campaign_id, updated_at`
- **Message:** `id, conversation_id, sender_role:'brand'|'creator', body, created_at, read_by[]`

The earlier Product Proof screens were removed in favour of this direction; they remain in git history (commit `00a2ff3`).
