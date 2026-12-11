# Base44Hack · Product Proof (frontend)

Retailer, contributor and shopper screens for Product Proof. Built to drop into the shared Base44 app
(Vite + React + Tailwind, pages in `src/pages`, API adapter in `src/lib/productProofApi.js`).

## Run

```bash
npm install
npm run dev
```

Runs on fixture data by default. To call the real Base44 functions, copy `.env.example` to `.env`:

```
VITE_PRODUCT_PROOF_API=live
VITE_BASE44_APP_ID=<app id>
```

## Routes

| Route | Who | Screen |
|---|---|---|
| `/questions` | Retailer | Product variant, batches, sample load, CSV import, Draft with Oasis |
| `/groups/:groupId?` | Retailer | Group review: sources, editable brief and setup, approve task |
| `/tasks/:taskId?` | Retailer | Task list, evidence review, publish, copy public URL |
| `/answers` | Retailer | Published answers |
| `/contribute/:taskId` | Contributor | Filming task and clip submission |
| `/a/:slug` | Shopper (signed out) | Public answer and setup lookup |

The **Demo role** switch in the header only changes what is shown. The backend enforces access.

## Notes for the backend teammate

Pages only call `productProofApi.*`. Every function name and field matches the PRD contract verbatim.
These are the places where the frontend had to guess. Please confirm or rename:

- **`get_workspace` also reads `answers`** (optional): `[{ id, slug, task_id, status, display_name, observed_result, published_at }]` for the Published Answers page.
- **`get_task` also reads `answer`** (optional): `{ slug, status }`, so publish or withdraw state survives a reload.
- **Evidence playback URL** is read from `evidence.video_url`. Evidence also keeps `video_ref`.
- **`brief` and `setup`** are plain strings (multi-line allowed).
- **`confirmed_setup`** is a boolean (the contributor ticks "I filmed exactly this setup").
- **`row_errors`** items are `{ row, field, message }`, with `row` numbered from 1 in the data rows (header not counted).
- **Error body**: `{ code, message, field_errors?: { [field]: message }, row_errors? }`, either at the top level or under `error`.
- **`upload_evidence`** is called as `base44.functions.invoke('upload_evidence', { task_id, file })`, which the SDK sends as multipart form data.
- **Sample fixture IDs**: products `product_trailhead_20l_gen2` / `product_trailhead_20l_gen1`, `product_key` `trailhead-20l`, variants `gen-2` / `gen-1`.
  The sample batch matches the handoff gate (5 compatible, 1 duplicate, 1 unknown model, 1 other variant). See `src/lib/fixtures.js`.
