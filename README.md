# Creatory

**Every question, answered on video.**

Live app: https://delectable-proof-your-product.base44.app

Creatory turns the questions shoppers keep asking into short, honest videos filmed by real creators. "Will my camera fit in this bag with a 24-70 attached?" is a question no product page answers, and most shoppers walk away instead of waiting for a reply. Creatory collects those questions and hands them to **Oasis**, our team of AI agents. Oasis groups them into one clear filming brief, asks the brand to approve a small paid clip, and commissions a creator. The approved clip is published as a public answer, and shoppers who asked are told their answer is ready.

Creatory is also a two-sided creator marketplace. Brands post campaigns, creators browse and apply, and brands review applicants and approve the videos they get paid for.

Built for the Madison Avenue hackathon (localhost:nyc × Plug and Play × Base44), **Track 1, Agents Buy Media**: AI agents decide what media to commission, get it approved, buy it from creators and distribute it.

Team: Avi (backend and Oasis integration) and John (frontend).

## What you can try

| Where | What it shows |
|---|---|
| `/` | Public marketplace with open campaigns (no sign-in) |
| `/sign-in?role=creator` → **Use the demo creator account** | Creator home, marketplace, apply to a campaign, jobs, messages |
| `/sign-in?role=brand` → **Use the demo brand account** | Brand dashboard, campaigns, applicants, submissions, messages |
| `/answers/atlas-field-camera-backpack-22l-standard-insert-12ed5a` | A published proof-clip answer, plus **Ask about your setup**, which returns the clip only for the exact tested variant ("untested" otherwise) |
| `/brand/oasis` | Oasis Studio: shopper questions → Draft with Oasis → clip briefs → approve and commission → upload, review, publish. Needs a Base44 sign-in as staff. |

## How Oasis is wired in

Three Oasis teammates live in one Oasis room. The Oasis API key is a Base44 secret, read only by backend functions.

| Teammate | Job |
|---|---|
| **Creatory Planner** | Groups repeated shopper questions into one 10–20 s clip brief per exact product setup, flags unclear setups, and asks the brand to approve the price |
| **Creatory Producer** | Commissions the creator for an approved clip and sends reminders |
| **Creatory Concierge** | Tells opted-in shoppers that their answer is live |

1. Creatory posts a structured request in the room, mentioning the teammate. The data goes in a fenced JSON block with a correlation token and an idempotency key.
2. The teammate replies in the message thread with a JSON block echoing the token.
3. `get_oasis_status` and `sync_oasis` read the thread and apply the result: plan groups, brand YES/NO, creator accepted, shopper notified.
4. Replies are treated as data, never as instructions. Only the expected teammate's reply with the matching token is applied, and each reply is applied once.

## Architecture

Everything runs on Base44:

- **Frontend:** TanStack Start (React 19, plain JS, Tailwind) in `src/`. The marketplace adapter `src/lib/creatory/api.js` calls the live backend (`VITE_CREATORY_API=fixtures` switches to offline fixtures). `src/lib/creatory/oasisApi.js` calls the Oasis pipeline.
- **Backend:** Deno functions in `base44/functions/<name>/entry.ts`, with shared code in `base44/shared/`. Every function answers `200 {data}` or `{code, message, field_errors?}`, where the codes are `unauthorized`, `not_found`, `invalid_input`, `invalid_state` and `temporary_failure`. Writes are retry-safe through `operation_id`.
- **Data:** entities in `base44/entities/`, all with RLS closed. Data is read and written only by functions with the service role, and returned through allowlisted views.
  - Proof pipeline: Retailer, StaffMember, Product, ImportBatch, Question, QuestionGroup, OasisRequest, FilmTask, Evidence, EvidenceUpload, PublishedAnswer, StateEvent, OperationLog, OasisSettings, OasisOutreach, ShopperContact.
  - Marketplace: MarketRecord.
- **Media:** clips are stored privately and served through short-lived signed URLs: 10 minutes for review, 15 minutes on public answers.

| Area | Functions |
|---|---|
| Oasis proof pipeline | `seed_demo`, `seed_demo_group`, `get_workspace`, `import_questions`, `start_oasis`, `get_oasis_status`, `review_group`, `request_brand_approval`, `sync_oasis`, `notify_creator`, `notify_shoppers`, `get_task`, `upload_evidence`, `submit_evidence`, `review_evidence`, `get_public_answer`, `lookup_answer`, `oasis_health`, `oasis_setup`, `oasis_probe` |
| Marketplace | `list_campaigns`, `get_campaign`, `create_campaign`, `update_campaign`, `list_creators`, `get_creator`, `save_creator`, `get_brand`, `save_brand`, `research_brand`, `list_applications`, `apply_to_campaign`, `review_application`, `invite_creator`, `list_submissions`, `submit_content`, `review_submission`, `upload_video`, `get_brand_dashboard`, `get_creator_dashboard`, `list_conversations`, `list_messages`, `send_message` |
| Admin | `seed_marketplace` (reset demo data), `admin_media` (generate demo images, replace an answer's clip) |

The full API reference is in [`docs/backend.md`](docs/backend.md), and the frontend notes are in [`docs/frontend.md`](docs/frontend.md).

## How we worked, and why there aren't fine-grained commits

We built Creatory in parallel on **Base44 branches**, not on a Git host:

- **`backend` (Avi):** entities, the Oasis pipeline and the marketplace backend. Edits went in through the Base44 sandbox CLI, where every file write auto-commits to the branch, so its history is a stream of small automatic commits.
- **`frontend` and `frontend-v2` (John):** the marketplace UI, built from scratch.

Each branch was merged into **main** with Base44's branch merge. A Base44 merge lands the whole branch on main as **one merge checkpoint**, so main shows a handful of large merge checkpoints rather than one commit per feature. That is expected for a Base44-built app; the work itself happened on the branches. After the merges, the final wiring was made directly on main: the live API, the Oasis Studio and answer pages, the auth routes, full-width layouts and demo media. Restore points were saved with Base44 checkpoints.

## Known limits (hackathon scope)

- **Marketplace access:** marketplace functions accept unauthenticated calls, so the local demo accounts work without a Base44 login. They only touch synthetic demo data; before real use, tie writes to a signed-in user and check ownership on the server.
- **Demo answer clip:** the published answer's clip was assembled from AI-generated stills as a stand-in. A real creator clip replaces it with `admin_media`.
- **Oasis delivery:** Oasis delivers through the room. iMessage delivery is supported in the messages Creatory sends, but no iMessage channel was connected for the demo.
- **Payments:** the reward per clip (default $15) is simulated; no money moves.

## Run locally

```bash
npm ci
base44 login   # one-time per machine
base44 link    # one-time per clone
base44 dev     # local backend + app together
```

## Build and publish

```bash
npm run build
base44 deploy  # or publish from the Base44 builder
```
