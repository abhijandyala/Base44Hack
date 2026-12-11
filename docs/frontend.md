# Product Proof frontend notes

Frontend owner's notes for the shared Base44 app. Backend files (`base44/`, `docs/backend.md`) are owned by the backend teammate.

## Where things are

| Path | What |
|---|---|
| `src/routes/index.jsx` | `/` redirects to `/questions` |
| `src/routes/_app.jsx` | Layout for retailer and contributor screens (`ssr: false`): header, nav, **Demo role** switch, sign-in status |
| `src/routes/_app/questions.jsx` | `/questions` |
| `src/routes/_app/groups.index.jsx`, `groups.$groupId.jsx` | `/groups`, `/groups/$groupId` |
| `src/routes/_app/tasks.index.jsx`, `tasks.$taskId.jsx` | `/tasks`, `/tasks/$taskId` |
| `src/routes/_app/answers.jsx` | `/answers` |
| `src/routes/_app/contribute.index.jsx`, `contribute.$taskId.jsx` | `/contribute`, `/contribute/$taskId` |
| `src/routes/a.$slug.jsx` | `/a/$slug`, the public signed-out answer page (no app chrome) |
| `src/components/product-proof/` | Page components, shared UI, app shell |
| `src/lib/productProofApi.js` | The only file that talks to the backend |
| `src/lib/product-proof/` | Fixtures, fixture backend, hooks, CSV parser |

## Fixtures vs live

`src/lib/productProofApi.js` has `DEFAULT_MODE = 'fixtures'`. Fixtures run the whole contract in the browser
(localStorage plus IndexedDB for clips), so every screen works before the backend functions exist.
At handoff, set `DEFAULT_MODE = 'live'`. Pages don't change.

The header shows a **Fixture data** badge and a fixture-controls footer only in fixture mode.

## How the adapter matches docs/backend.md

- Calls `base44.functions.invoke(name, payload)`. On success it returns `res.data.data`. On error it reads `err.response.data`.
- `field_errors` arrive as `[{ field, message }]` and become `{ [field]: message }` for the forms. `row_errors` (`{ row, field?, message }`) are shown as they arrive.
- `temporary_failure` and transport errors are retried automatically with the **same payload**, so the same `operation_id` is reused. A manual "Try again" also keeps the id until the action succeeds or fails for a non-retryable reason. A new Oasis attempt after a failure gets a new id plus `retry_of_request_id`.
- `unauthorized` shows a **Sign in** button (`useAuth().navigateToLogin()`).

## Fields the frontend guessed (please confirm or rename)

- `get_workspace` also reads an optional `answers`: `[{ id, slug, task_id, status, display_name, observed_result, published_at }]`, for the Published answers page.
- `get_task` also reads an optional `answer: { slug, status }`, so the publish state survives a reload.
- Evidence playback URL: `evidence.video_url`. Evidence also keeps `video_ref`.
- `brief` and `setup` are plain strings (multi-line allowed).
- `confirmed_setup` is a boolean (a checkbox: "I filmed exactly this setup").
- `upload_evidence` is called as `invoke('upload_evidence', { task_id, file })`. The SDK sends that as multipart form data, so the function needs `handle(fn, { parseJson: false })`.

## Fixture IDs

Products `product_trailhead_20l_gen2` and `product_trailhead_20l_gen1` (`product_key` `trailhead-20l`, variants `gen-2` and `gen-1`).
The sample batch follows the handoff gate: 5 compatible questions, 1 duplicate source record, 1 unknown model, and 1 other variant.
See `src/lib/product-proof/fixtures.js`. If the backend seeds a different product, change that file to match.
