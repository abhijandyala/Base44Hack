# Creatory backend notes

Backend owner's notes for the shared Base44 app. Frontend files are owned by the frontend teammate.


## For the frontend: calling the backend

**Call a function.**

```js
import { base44 } from "@/api/base44Client";

export async function callBackend(name, payload) {
  try {
    const res = await base44.functions.invoke(name, payload); // raw axios response
    return { ok: true, data: res.data.data };                  // the function's JSON is res.data; contract data is res.data.data
  } catch (err) {
    const body = err?.response?.data;                          // non-2xx throws; the function's JSON body is here
    if (body?.code) return { ok: false, error: body };         // { code, message, field_errors?, row_errors? }
    return { ok: false, error: { code: "temporary_failure", message: "Network problem. Try again." } }; // no response: transport failure
  }
}
```

**Error format.** Success is always `200 { data }`. Errors are `{ code, message, field_errors?, row_errors? }`:

| `code` | HTTP | Meaning for the UI |
|---|---|---|
| `unauthorized` | 401 | Signed out, or this account may not touch the record. Offer sign-in or show "no access". |
| `not_found` | 404 | The record does not exist (or is hidden from this caller). |
| `invalid_input` | 400 | Show `field_errors: [{ field, message }]` beside fields, and `row_errors: [{ row, field?, message }]` (1-based rows) for CSV imports. Keep the user's values. |
| `invalid_state` | 409 | The action is not allowed in the record's current status. Refresh the record. |
| `temporary_failure` | 503 | Safe to retry with the same `operation_id`. Also returned while the same operation is still running. |

`message` is always safe to show as-is.

**Roles.** The backend enforces all access; a demo role switch in the UI is presentation only.
- **Brand staff**: a signed-in account linked to a retailer. The demo retailer is Demo Gear Co, with the app owner as staff. Staff functions are scoped to that retailer.
- **Contributor**: no global role. A contributor can open only the task assigned to their email.
- **Public / shopper**: signed out. Only `get_public_answer` and `lookup_answer`, which return allowlisted fields.

**`operation_id` rule.** Every mutating call (`import_questions`, `start_oasis`, `review_group`, `submit_evidence`, `review_evidence`) takes an `operation_id`:
- Generate one per user action (for example `crypto.randomUUID()` when the button is pressed).
- Keep it, and send the same one on every retry of that action, including after a lost response or a `temporary_failure`.
- Use a new one for a new action, or for an intentional new attempt after a failure.

The same id always returns the same result, and the work runs once.

**Before publishing, signed-out calls fail.** Until the app is published, every signed-out request gets 403 "This app is not yet available".


## Working on the `backend` branch

Backend work happens on the Base44 branch **`backend`** (id `6b1c2b00a9b53832b01d8f83`), created 2026-12-11 from the "Phase 0: foundations" checkpoint. Main stays untouched until the branch is merged (Base44 "Merge branch", which applies the branch's code, entities and functions to main and saves a checkpoint).

- **Edit:** pass `--branch backend` to every `base44 sandbox` command, checkpoint included. `functions list`, `functions delete` and `exec` take no `--branch`.
- **Deploys:** a function written on the branch deploys to the branch only; main keeps its own version. Verified: `ping` changed on the branch answered differently from main's.
- **Testing on the backend branch:** the default `base44 exec` client calls **main's** functions. To call the branch's, build a client inside `base44 exec`:

```js
const { createClient } = await import("npm:@base44/sdk");
const base = Deno.env.get("BASE44_APP_BASE_URL");
const branch = createClient({
  appId: Deno.env.get("BASE44_APP_ID"),
  token: Deno.env.get("BASE44_ACCESS_TOKEN"),   // never print it
  serverUrl: base,
  appBaseUrl: base,
  functionsVersion: "branch:6b1c2b00a9b53832b01d8f83",
});
const res = await branch.functions.invoke("ping", {});
```

  For a signed-out test, leave out `token`. The value comes from the branch sandbox's `VITE_BASE44_FUNCTIONS_VERSION`; the SDK sends it as the `Base44-Functions-Version` header. In the browser, the branch preview passes it as `?functions_version=`.
- **Preview:** `npx base44 api fetch GET "/api/apps/{app_id}/sandbox/preview-url?branch_id=6b1c2b00a9b53832b01d8f83"`.
- **Function list on the branch:** `npx base44 api fetch GET "/api/apps/{app_id}/backend-functions?branch_id=6b1c2b00a9b53832b01d8f83"`.
- **What a branch isolates (verified in Card 1):**
  - **Function code: per branch.** `seed_demo` exists on the branch and returns 404 "not found or not deployed" from main.
  - **Entity schemas and all data: app-wide, shared with main.** The branch's new entities were usable from branch functions straight away. Main (read with admin privileges) saw the 2 `Product` rows the branch seeded. Branch functions also read main's existing Demo Gear Co retailer and staff row. Writing an entity file on the branch changes the live schema for everyone. Keep schema changes additive (new fields, new entities); never rename or remove a field John may already use.
  - **Signed-out calls always reach main.** The branch version header is honoured only for signed-in calls: a signed-out call to a branch-only function gets 404 from main. Signed-out behaviour of branch functions can only be tested after the merge. Signed-in edge cases (bad JSON and the like) can be sent as raw HTTP with the header: `POST {BASE44_APP_BASE_URL}/api/apps/{app_id}/functions/{name}` with `Authorization: Bearer <token>` and `Base44-Functions-Version: branch:6b1c2b00a9b53832b01d8f83`. `base44.functions.fetch()` does not send the header.
  - **Deleting a function on a branch:** removing its folder takes it out of the code, but the branch keeps serving it. The delete API works on main only. So `seed_identity` stays deployed until the merge; after merging, run `npx base44 functions delete seed_identity --app-id 6b1c17f2a584f8128e13c656` on main.
- **Publishing:** Publish ships main, so the backend must be merged before the published app has it.


## Data model (Card 1)

Every entity sets `create`, `read`, `update` and `delete` to `false`. The browser SDK gets `[]` from `list()` and 403 from `create`; verified for all nine new entities. Functions read and write them with `asServiceRole` after their own access checks. Every record carries `retailer_id`, and every staff query filters on it. Built-in fields `id`, `created_date` and `updated_date` exist on every record.

| Entity | Key fields | Statuses / notes |
|---|---|---|
| `Retailer` | `name`, `slug`, `is_demo` | Phase 0.3 |
| `StaffMember` | `user_email`, `retailer_id` | Phase 0.3 |
| `OperationLog` | `actor_email`, `function_name`, `operation_id`, `status`, `result_json` | Phase 0.4 |
| `Product` | `product_key`, `variant_key`, `display_name`, `setup_notes`, `is_active`, `is_demo` | Unique per (`retailer_id`, `product_key`, `variant_key`) |
| `ImportBatch` | `product_id`, `source_name`, `mode` (`sample`/`csv`), `is_demo`, `accepted_count`, `duplicate_count`, `rejected_count`, `operation_id` | |
| `Question` | `batch_id`, `product_id`, `source`, `source_record_id`, `shopper_ref`, `question_text`, `asked_at`, `source_url`, `is_demo` | `shopper_ref` is a SHA-256 hash, never raw contact details. Deduplicated only on (`retailer_id`, `source`, `source_record_id`) |
| `QuestionGroup` | `product_id`, `batch_id`, `origin` (`oasis`/`fixture`), `representative_question`, `member_question_ids`, `question_count`, `known_shopper_count`, `unknown_identity_count`, `brief`, `shot_outline`, `setup`, `review_reason`, `review_note`, `oasis_request_id` | `suggested` → `reviewed` → `task_approved`, or `rejected` / `resolved_existing` |
| `OasisRequest` | `product_id`, `batch_id`, `operation_id`, `correlation_token`, `source_question_ids`, `attempts`, `last_error`, `last_valid_group_ids`, `retry_of_request_id`, `oasis_message_id` | `pending` → `succeeded` / `failed` |
| `FilmTask` | `group_id`, `product_id`, `brief`, `shot_outline`, `setup`, `contributor_email`, `reward_cents` (1500), `reward_is_simulated` (true), `latest_evidence_id`, `approved_at` | `approved` → `submitted` → `evidence_approved`; `submitted` → `revision_requested` → `submitted` |
| `Evidence` | `task_id`, `revision`, `video_ref` (private, never returned), `uploaded_by_email`, `observed_result` (`fit`/`does_not_fit`/`inconclusive`), `summary`, `conditions`, `confirmed_setup`, `consent_to_publish`, `reviewer_note`, `operation_id` | `submitted` → `approved`, or `revision_requested`. Earlier revisions are kept |
| `PublishedAnswer` | `slug`, `task_id`, `evidence_id`, `group_id`, `product_id`, plus a public snapshot: `product_key`, `variant_key`, `display_name`, `question`, `observed_result`, `summary`, `conditions`, `video_url`, `video_description`, `public_video_ref`, `published_at`, `withdrawn_at` | `published` ↔ `withdrawn`; the slug is stable across republishing |
| `StateEvent` | `entity`, `entity_id`, `from_status`, `to_status`, `actor_email`, `at`, `note` | Written by `recordEvent()`; best effort |

Names that differ from the PRD: the group gains `origin`, `shot_outline` and `review_note`. The task uses `reward_cents` plus `reward_is_simulated` (the PRD said `demo_reward_cents`). Evidence never returns `video_ref`: callers get a short-lived `playback_url` instead. The public answer is a snapshot taken at publish time, so the public view never joins private records.

**Shared helpers:**
- `base44/shared/views.ts`: one allowlisted projection per view model. `productView`, `batchView`, `questionView` (shows `has_shopper_ref`, never the hash or `source_record_id`), `groupView`, `oasisRequestView`, `taskStaffView` / `taskContributorView` (the contributor view has no `contributor_email` or `product_id`), `evidenceStaffView` / `evidenceContributorView` (no `video_ref`), `answerStaffView`, `publicAnswerView` (11 public fields only) and `stateEventView`. A field missing on a record comes back as `null`. 11 local unit checks pass.
- `base44/shared/events.ts`: `recordEvent(caller, { retailer_id, entity, entity_id, from_status, to_status, note })`. It writes a `StateEvent` with the caller's email and a timestamp, and a failed write is logged without failing the action.

## API reference

Every function: `POST`, JSON body, success `200 { data }`, errors `{ code, message, field_errors?, row_errors? }` (see **For the frontend**). "Staff" means brand staff of the caller's retailer; "admin" means the app owner.

**All functions** (on the `backend` branch until merged):

| Function | Who | Purpose | Mutates (needs `operation_id`) |
|---|---|---|---|
| `get_workspace` | staff | Products, batches, questions, groups, tasks, Oasis outreach | no |
| `import_questions` | staff | Sample or CSV import | yes |
| `review_group` | staff | Edit, reject, mark answered, approve a film task | yes |
| `get_task` | staff or assigned contributor | One task, its revisions with playback links | no |
| `upload_evidence` | assigned contributor | Upload the MP4 (**multipart**) | optional |
| `submit_evidence` | assigned contributor | Submit a revision for review | yes |
| `review_evidence` | staff | Request revision, approve, publish, withdraw | yes |
| `get_public_answer` | **public** | The answer page for a slug | no |
| `lookup_answer` | **public** | matched / needs_details / untested for a product question | no |
| `start_oasis` | staff | Ask the Oasis Planner to group a batch's questions | yes |
| `get_oasis_status` | staff | Poll a planning request; stores the Planner's groups | no |
| `notify_creator` | staff | Oasis Producer commissions (or reminds) the task's creator; automatic on approval | yes |
| `notify_shoppers` | staff | Oasis Concierge tells opted-in shoppers the answer is live; automatic on publish | yes |
| `sync_oasis` | staff | Apply the teammates' reports (including the brand's YES/NO); returns all outreach | no (idempotent) |
| `request_brand_approval` | staff | Oasis Planner asks the brand lead to approve filming; automatic for new Oasis groups | yes |
| `oasis_setup` | admin | Create or reuse the Oasis room and the three Creatory teammates | idempotent |
| `oasis_probe` | admin | Diagnostic: post to or read the Creatory room | no |
| `seed_demo`, `seed_demo_group` | admin | Demo setup only | idempotent |
| `oasis_health` | staff | Oasis connection check (diagnostic; kept for card 6) | no |

**Example: approve a task from the review screen**

```js
const operation_id = crypto.randomUUID();           // once per click; reuse on retry
const { data } = (await base44.functions.invoke("review_group", {
  group_id: "6b1c39b537e031ba26e6b313", action: "approve_task", operation_id,
})).data;
// data = { group: { id, status: "task_approved", question_count: 5, ... }, task: { id, status: "approved", reward_cents: 1500, reward_is_simulated: true, ... } }
```

**Example: an error**

```js
try { await base44.functions.invoke("review_group", { group_id, action: "approve_task", operation_id }); }
catch (err) {
  err.response.status;  // 409
  err.response.data;    // { code: "invalid_state", message: "This group is rejected, so it can't be approved." }
}
```

### `seed_demo` (admin; setup only, not for the frontend)

Input: none (`{}`). Idempotent: safe to run any number of times.

Output: `{ retailer: { id, name, slug, is_demo }, staff_member: { id, user_email, retailer_id }, products: [Product view], changes: { retailer, staff_member, products: ["created" | "updated" | "unchanged", ...] } }`

It ensures the retailer Demo Gear Co (`demo-gear-co`), makes the calling admin its staff, and upserts two demo products, matched on `product_key` + `variant_key`:

| `product_key` | `variant_key` | Role in the demo |
|---|---|---|
| `atlas-field-camera-backpack` | `22l-standard-insert` | The exact configuration that gets filmed (mirrorless body + 24-70mm f/2.8 attached, lens down in the centre bay, top divider folded up) |
| `atlas-field-camera-backpack` | `18l-compact-insert` | A different variant with no clip: the honest "untested" result |

These product details are placeholders. Edit `DEMO_PRODUCTS` in `base44/functions/seed_demo/entry.ts` to match the real bag that gets filmed, then run `seed_demo` again: changed fields are updated in place, and ids stay the same.

Errors: `unauthorized` (not signed in, or not an app admin), `invalid_input` (body not a JSON object).

Verified 2026-12-11 on the branch: first run created both products and reused main's existing retailer and staff row; repeat runs report everything `unchanged`; bad JSON and an array body return 400. Signed out cannot be tested on a branch.

Seeded ids: retailer `6b1c1e7c6923e7998d6c17cc`; products `6b1c2e7cfb0494c2af747352` (22L, filmed) and `6b1c2e7efcf87ad663f091db` (18L, untested).


### `import_questions` (staff)

Imports shopper questions for the caller's retailer. It needs an `operation_id`: a retry with the same id returns the same batch and imports nothing.

Input:

| Field | Type | Notes |
|---|---|---|
| `mode` | `"sample"` \| `"csv"` | Required. `sample` loads the server-owned synthetic fixtures; `rows` is ignored |
| `rows` | array of objects, at most 500 | Required for `csv`: one object per CSV line, keyed by column name |
| `source_name` | text, at most 100 | Optional label for the batch (default "CSV import") |
| `operation_id` | text, at most 100 | Required |

CSV columns (each row): `product_key` and `question_text` required; `variant_key`, `source` (default `csv`), `source_record_id`, `shopper_ref`, `asked_at` (any date `Date.parse` accepts), `source_url` (http/https) optional. Numbers are accepted for id columns. `variant_key` may be left out only when the product has a single variant.

Output (`data`):

```json
{ "batch": { "id", "product_id": null, "source_name", "mode", "is_demo", "accepted_count", "duplicate_count", "rejected_count", "created_date" },
  "accepted_count": 6, "duplicate_count": 1, "rejected_count": 1,
  "row_errors": [ { "row": 7, "field": "product_key", "message": "Unknown product \"atlas-field-camera-backpack-30l\" for this retailer." } ],
  "duplicate_rows": [ { "row": 6, "source": "demo_fixture", "source_record_id": "demo-q-001" } ],
  "accepted_per_product": { "<product_id>": 5, "<product_id>": 1 },
  "redactions": 0 }
```

Rules:
- `row` numbers are 1-based in the order sent. A row can carry several `row_errors`; `rejected_count` counts rows.
- Valid rows are always kept, even when other rows fail (partial success is still `200`).
- **Duplicates** are matched only on (`retailer`, `source`, `source_record_id`), against stored questions and earlier rows in the same file, never on wording. Rows without `source_record_id` are always accepted, so a re-upload of such rows with a *new* `operation_id` imports them again; resend the same `operation_id` to retry safely.
- **Privacy:** emails, phone numbers (7+ digits) and order numbers are replaced in `question_text` (`[email removed]`, `[phone removed]`, `[order number removed]`; `redactions` counts them). `shopper_ref` is stored only as a SHA-256 hash salted with the retailer id, and is never returned.
- Counts come from distinct accepted rows; groups later count distinct hashed shoppers.

Errors: `unauthorized` (signed out, or not staff of any retailer), `invalid_input` (bad `mode`, missing or empty `rows` for csv, more than 500 rows, missing `operation_id`, body not a JSON object), `temporary_failure` (same `operation_id` still running).

**Sample fixtures** (`mode: "sample"`, source `demo_fixture`, all `is_demo: true`, synthetic):

| Row | Outcome | What |
|---|---|---|
| 1–5 | accepted → 22L (filmed setup) | Five differently worded versions of "does the body fit with the 24-70 attached?"; four known shoppers, one without a shopper ref |
| 6 | duplicate | Same source record as row 1 (`demo-q-001`), reworded |
| 7 | rejected | Unknown model (a 30L bag the retailer doesn't carry) |
| 8 | accepted → 18L | Same question for the other variant: it has no clip, so it shows the "untested" lookup later |

First import: **6 accepted, 1 duplicate, 1 rejected.** Any rerun (new `operation_id`): 0 accepted, 7 duplicate, 1 rejected.

Verified 2026-12-11 on the branch:
- The sample gives 6/1/1; a retry returns the same batch; a rerun gives 0/7/1.
- A 10-row CSV gave 4/1/5. It rejected: a missing variant on a two-variant product, an unknown variant, blank text, a bad date plus a `javascript:` link (two errors on one row), and a non-object row. The same text under a different record id was accepted. 4 redactions; the hashes were confirmed in storage.
- Invalid input returns 400. A non-staff account gets 401 (tested by removing the staff row, then restoring it with `seed_demo`).
- Signed out can't be tested on a branch.

### `get_workspace` (staff, read-only)

Input: `{ product_id?, batch_id? }`, both optional ids (text). They narrow `questions`, `groups` and `tasks`; `products` and `batches` are always the retailer's full lists, so selectors stay filled.

Output (`data`):

```json
{ "retailer": { "id", "name", "is_demo" },
  "products": [ { "id", "product_key", "variant_key", "display_name", "setup_notes", "is_active", "is_demo" } ],
  "batches":  [ batch view, as above ],
  "questions": [ { "id", "product_id", "batch_id", "question_text", "source", "source_url", "asked_at", "is_demo", "has_shopper_ref" } ],
  "groups": [ group view: see Data model ],
  "tasks":  [ staff task view: see Data model ],
  "limits": { "per_list": 500, "truncated": false } }
```

Lists are newest first, at most 500 each (`truncated` says if one hit the cap). Questions never include the shopper hash or `source_record_id`.

Errors: `unauthorized`; `not_found` when `product_id` or `batch_id` isn't the retailer's (another retailer's id looks the same as a missing one); `invalid_input` for non-text ids.

Verified 2026-12-11: all, product, batch and both filters return the right subsets; unknown ids give 404; a number id gives 400; non-staff gives 401; no raw email or phone appears anywhere in the response.

**Demo data after card 2 (superseded by card 7):** one sample batch `6b1c30b49b4cc27ebe5a9a55` with 6 questions (5 for the 22L, 1 for the 18L). The test batches and their operation logs were deleted.


### `seed_demo_group` (admin; setup only, not for the frontend)

Input: `{}`. Idempotent. Stands in for Oasis until card 6: builds one group (`origin: "fixture"`, status `suggested`) for the filmed 22L from the stored `demo_fixture` sample questions, with a brief, a 20-second shot outline, the product's setup and counts computed from the members. A second run returns the same group (`created: false`). It needs `seed_demo` and a sample import first; otherwise `invalid_state`.

Output: `{ group: group view, created: true | false }`.

### `review_group` (staff)

Input:

| Field | Type | Notes |
|---|---|---|
| `group_id` | id | Required |
| `action` | `"save"` \| `"reject"` \| `"use_existing_answer"` \| `"approve_task"` | Required |
| `brief`, `shot_outline`, `setup` | text, at most 2000 each | Optional edits, allowed with any action that is allowed |
| `note` | text, at most 2000 | Stored as the group's `review_note` |
| `contributor_email` | email | `approve_task` only; defaults to the caller (the demo films with the same account). Lowercased |
| `operation_id` | text | Required |

Output: `{ group: group view, task?: staff task view }`. `task` comes back for `approve_task`.

**Group status machine** (enforced on the server; anything else is `409 invalid_state`):

| Action | Allowed from | Leads to |
|---|---|---|
| `save` | `suggested`, `reviewed` | `reviewed` (needs at least one of brief, shot_outline, setup, note) |
| `reject` | `suggested`, `reviewed` | `rejected` |
| `use_existing_answer` | `suggested`, `reviewed` | `resolved_existing` |
| `approve_task` | `suggested`, `reviewed` | `task_approved`, creating the group's FilmTask |
| `approve_task` | `task_approved` | No change: returns the existing task (double click / retry) |

`rejected`, `resolved_existing` and `task_approved` are final for edits: the brief locks once a clip is commissioned.

**Exactly one task per group.** Approval runs under `withOperation`, looks up an existing task first, creates one only if none exists, then re-reads and deletes any extra task a parallel approval created, so every caller gets the earliest one. Approval needs a non-empty `brief` and `setup` (`invalid_input` otherwise). The task gets `reward_cents: 1500` and `reward_is_simulated: true` (no real payment). Every status change writes a `StateEvent`.

Errors: `unauthorized` (signed out / not staff), `not_found` (group missing or another retailer's), `invalid_input`, `invalid_state`, `temporary_failure`.

### `get_task` (staff of the task's retailer, or its assigned contributor)

Input: `{ task_id, as?: "reviewer" | "contributor" }`. `as` picks the view when one account is both (the demo); staff default to `reviewer`, others to `contributor`.

Output, **reviewer**: `{ role: "reviewer", task: staff task view (includes contributor_email, product_id, approved_at), product: product view, group: { id, representative_question, question_count, known_shopper_count }, evidence: [staff evidence view, oldest revision first] }`

Output, **contributor**: `{ role: "contributor", task: contributor task view (id, group_id, status, brief, shot_outline, setup, reward_cents, reward_is_simulated, latest_evidence_id), product: { display_name, product_key, variant_key, setup_notes }, evidence: [contributor evidence view], review_note: latest revision's reviewer note or null }`

The contributor view never includes the contributor's email, the product id, the group or the shopper questions.

Errors: `unauthorized` (signed out; asking for a view you don't hold: not that retailer's staff, or not the assigned contributor), `not_found` (no such task), `invalid_input`.

**Verified 2026-12-11 on the branch:**
- `seed_demo_group` built a 5-question group (4 known shoppers, 1 unknown); a rerun returned the same group.
- `save` moved it to `reviewed`; saving with nothing returns 400.
- Approving, retrying the same op, and approving again with a new op (the double click) all returned the same task.
- Three parallel approvals with different op ids returned one task, and one task was stored.
- `contributor_email` "Filmer@Example.com" is stored lowercased.
- Editing or rejecting after approval, approving or editing after reject, and approving after `use_existing_answer` all return 409.
- History: none → suggested → reviewed → task_approved.
- Staff of another retailer get 404 on the group and 401 on its tasks; their workspace is empty.
- With no staff role at all: `review_group` returns 401, the assigned contributor still opens their own task (contributor view), and another task returns 401.
- An unknown task returns 404; bad `as`, action, email or lengths, or a missing `operation_id`, return 400.
- Not testable on a branch: signed out.

**Demo state after card 3 (superseded by card 7):** the fixture group `6b1c31b591464d7c2f4b26f8` is `task_approved`. Its task `6b1c31bc56a24f2a1b86862a` is `approved`, with the app owner as contributor; card 4 uses it for evidence. The test groups, their tasks, events and operation logs were deleted.


### Evidence media: how clips are stored and shown (Card 4)

- Clips are stored only in **Base44 private storage** (`UploadPrivateFile`); there is no permanent public link. Every playback URL is a **signed URL created per request** (`CreateFileSignedUrl`): 10 minutes for reviewers and contributors, 15 minutes for the public answer. Signing costs no credits; each upload costs about 1 integration credit.
- No response ever contains the storage location (`file_uri`, stored as `Evidence.video_ref` / `EvidenceUpload.file_uri`). The API's `video_ref` is an upload id, bound to one task and one contributor.
- New entity **`EvidenceUpload`** `{ task_id, uploaded_by_email, file_uri, content_type, size_bytes, original_name, status: uploaded | attached, operation_id }`, server-only. `Evidence` gains `upload_id`. Both changes are additive.
- **Revoking a clip whose URL was captured:**
  1. `review_evidence` with `withdraw` stops new links immediately. `get_public_answer` and `lookup_answer` only serve published answers (Card 5).
  2. Any link already copied keeps working until it expires: **15 minutes at most** for public links, 10 for review links. Nothing longer is ever issued.
  3. To remove the file itself, delete its `EvidenceUpload` and `Evidence` records in the Base44 dashboard (Data). Base44 removes live-app files by deleting the records that reference them; there is no per-file delete API. Do this only for a takedown, because it also deletes the revision history.
  4. Because no permanent URL is ever stored or returned, there is no long-lived public copy to chase.
- Base44's live-app limit for videos is 100 MB. Ours is **50 MB**: a 10–20 second phone clip is far smaller.

### `upload_evidence` (the task's assigned contributor)

**`multipart/form-data`**, not JSON: `file` (the MP4), `task_id`, optional `operation_id`. With the SDK: `base44.functions.invoke("upload_evidence", { file, task_id, operation_id })` sends multipart automatically when `file` is a `File`.

Checks: signed in and the task's assigned contributor (`unauthorized`); the task exists (`not_found`); the task is `approved` or `revision_requested` (`invalid_state`); the file is present, not empty, at most 50 MB, `video/mp4` (or no or octet-stream type) **and** really an MP4 (`ftyp` header) (`invalid_input`).

Output: `{ video_ref, size_bytes }`. A retry with the same `operation_id` returns the first upload's `video_ref`.

### `submit_evidence` (the task's assigned contributor)

Input: `{ task_id, video_ref, observed_result: "fit" | "does_not_fit" | "inconclusive", summary (≤1000), conditions (≤1000), confirmed_setup: true, consent_to_publish: true, operation_id }`. Both booleans must be `true`.

Output: `{ task: contributor task view, evidence: contributor evidence view with playback_url }`.

- `video_ref` must be this contributor's upload for this task (`invalid_input` otherwise).
- Each new clip creates revision n+1, and earlier revisions are kept. The task moves to `submitted` and its `latest_evidence_id` points at the new revision.
- **Resubmitting the same `video_ref`**, by retry or with a new `operation_id`, returns the revision it already created: no duplicate.
- A new clip while the task is `submitted` or `evidence_approved` is `invalid_state`.

### `review_evidence` (staff of the task's retailer)

Input: `{ task_id, action, evidence_id?, note?, video_description?, operation_id }`. `evidence_id` is required except for `withdraw`.

| Action | Allowed when | Effect |
|---|---|---|
| `request_revision` | the revision is the task's latest and is `submitted` **or `approved`**; `note` required | Evidence → `revision_requested` (note stored as `reviewer_note`), task → `revision_requested`. Revising an approved clip is how a better or real clip replaces it; a published answer stays live on the old revision until a new one is published |
| `approve` | latest revision, `submitted`, result **not `inconclusive`** | Evidence → `approved`, task → `evidence_approved`. `does_not_fit` can be approved (a verified negative is a valid answer) |
| `publish` | the revision is `approved` and has consent | Creates the group's `PublishedAnswer`, or updates it to this revision with the same slug, as `published`. Slug: `<product_key>-<variant_key>-<last 6 of group id>` |
| `withdraw` | the task's group has an answer | Answer → `withdrawn` (with `withdrawn_at`); no video link is issued again |

Repeating an action that already happened (approve an approved revision, publish the same revision again, withdraw a withdrawn answer) returns the current state. Anything else is `409 invalid_state`.

Output: `{ task: staff task view, evidence?: staff evidence view with playback_url, answer?: staff answer view }`. `answer.video_url` is a fresh 15-minute signed URL while published and `null` once withdrawn. It is never stored.

`get_task` (Card 3) now returns `playback_url` on every revision, in both views.

**Verified 2026-12-11 on the branch** with real MP4s generated by ffmpeg (3 s, H.264):
- **Upload:** 200 with `video_ref`; a retry with the same `operation_id` returns the same `video_ref`. Rejected: a text file named `.mp4` and a real MP4 sent as `text/plain` (400), a 51 MB file (400, over the cap), missing `task_id` or file (400), an unknown task (404), a non-assigned contributor (401), and a new clip after approval (409).
- **Submit:**
  - Revision 1 is created with the task now `submitted`. A retry, and the same clip with a new op, return the same revision.
  - Missing consent, a bad result and a foreign `video_ref` all return 400. A non-assignee gets 401.
- **Review:**
  - Approving inconclusive evidence and publishing unapproved evidence are 409; a revision request without a note is 400.
  - Requesting a revision on rev 1 puts the note in the contributor's view. Revision 2 (`fit`) was submitted; approving the old rev 1 is 409.
  - Approving rev 2 sets the task to `evidence_approved`, and approving again changes nothing.
  - Publishing creates the slug `atlas-field-camera-backpack-22l-standard-insert-4b26f8`; publishing again gives the same slug and record. Withdraw sets the video URL to `null`, a second withdraw changes nothing, and republishing keeps the same slug.
  - Bad action or missing `evidence_id` is 400, an unknown evidence id is 404, and non-staff get 401.
- **Playback:** the signed playback URL served `video/mp4` with an `ftyp` header. No `video_ref`, `upload_id` or `file_uri` appears in any response.
- **Revising an approved revision:** the task reopens, and the answer stays published on rev 2.

**Test-harness note:** in `base44 exec` (Deno), the SDK's *second* multipart upload in one process never completes. Run each upload in its own process. This is client-side only (the same retry in a fresh process returns in 2 s), and browsers are not affected.

**Demo state after card 4 (superseded by card 7):** task `6b1c31bc56a24f2a1b86862a` is `revision_requested` (note: "Replace the test clip with real footage of the 22L."), ready for the real clip. Answer `atlas-field-camera-backpack-22l-standard-insert-4b26f8` is **published** with a synthetic ffmpeg test-pattern clip (revision 2). **To ship real footage:** upload the real clip → `submit_evidence` → `approve` → `publish`. The slug stays the same.


### Oasis wiring (Card O1)

**One secret only:** `OASIS_API_KEY` (Base44 editor → Dashboard → Secrets). Only backend functions read it, on the server. The room and teammate ids live in **`OasisSettings`**, a new server-only entity with one row (`key: "default"`: `org_id`, `org_name`, `room_id`, `room_name`, `planner_agent_id`, `producer_agent_id`, `concierge_agent_id`, `imessage_connected`, `updated_by_email`). `OASIS_ROOM_ID` and `OASIS_TEAMMATE_NAME` are no longer needed; they are still honoured if set.

**Set up on 2026-12-11** in the Oasis workspace "Abhi Jandyala's Personal Organization": the private room **Creatory**, with the teammates **Creatory Planner**, **Creatory Producer** and **Creatory Concierge**. **iMessage:** Oasis Settings → Connections lists only Gmail (connected), so no iMessage channel exists yet. The teammates work in the room (`imessage_connected: false`). Their instructions already say to use iMessage once a connection exists.

**How Oasis replies:** a teammate answers **in the thread** of the message that mentioned it. The public room listing (`GET /rooms/{id}/messages`) does not include thread replies. Creatory reads them with `GET /rooms/{room_id}/threads/{message_id}`, which returns `{ root, replies: { messages, thinking_agent_ids, ... } }`. That endpoint is not in the public API reference: it is the one the Oasis web app uses, and it works with the API key (verified 2026-12-11). If Oasis changes it, `get_oasis_status` keeps returning `pending` until the 6-minute deadline, then `failed`.

**The Planner contract** is in `base44/shared/planner.ts` (14 local unit checks pass):
- **Request message:** "Creatory planning request `<token>`", the rules, the JSON shape, then a `DATA` block with the product (key, variant, name, setup notes) and the questions as scrubbed text with **opaque ids** (`q1`, `q2`, ...). The real ids stay in `OasisRequest.question_id_map`. The message mentions the Planner by agent id and uses the Oasis `idempotency_key` `creatory-plan-<request id>`.
- **Reply:** the last fenced ```json block (or a bare `{"creatory": ...}` object):

  ```json
  {"creatory":"plan","correlation_token":"<echo>","product_key":"<echo>","variant_key":"<echo>",
   "groups":[{"member_question_ids":["q1","q2"],"representative_question_id":"q1","visual_action":"...","brief":"...","shot_outline":"...","setup":"...","review_reason":"...","price_cents":1500,"flags":["underspecified_setup"]}],
   "unassigned_question_ids":["q3"]}
  ```

- **Validation before anything is stored:**
  - the token, product and variant match;
  - only known question ids are used, and none appears in two groups;
  - `brief`, `shot_outline` and `setup` are present (2000 characters at most);
  - unknown flags are dropped, and the price defaults to 1500.

  An empty `groups` list is valid: nothing one clip can answer.

### `oasis_setup` (admin; idempotent)

Input: `{ imessage_connected? }`. It reads the workspace and finds or creates the three teammates by name, keeping their instructions current. It reuses a live "Creatory" room only if all three are in it (Oasis has no add-participant call); otherwise it creates a private one. It saves `OasisSettings`.

Output: `{ org: { id, name }, room: { id, name }, teammates: { planner, producer, concierge }, created: { teammates: [...], room } }`. Errors: `unauthorized` (not an admin), `invalid_state` (key missing), `temporary_failure` (Oasis refused, with its status), `invalid_input`.

Verified: the first run created all three teammates and the room; the second run created nothing and returned the same ids.

### `oasis_probe` (admin; diagnostic)

- `{ action: "send", text, idempotency_key? }` posts to the room mentioning the Planner.
- `{ action: "read" }` returns the latest 20 room messages.
- `{ action: "reply", message_id, text, idempotency_key? }` replies in that message's thread, mentioning the Planner. Use it to answer as the brand lead in tests and demos.
- `{ action: "thread", message_id }` returns a thread's replies.

Each message comes back as `{ id, sender_type, sender_id, message_type, thread_root_message_id, reply_count, sent_at, keys, content (first 600 characters) }`. Used for the required test prompt: the Planner answered in its thread within a minute, grouped the two fit questions, left out the rain-cover question and flagged the setup as underspecified.

### `oasis_health` (staff; diagnostic)

Input: `{}`. Read-only.

Output: `{ key, configured, org_ok, room, room_ok, planner: { found, in_room }, producer: {...}, concierge: {...}, workspace_name, room_name, imessage_connected, statuses, problems }`. `key` only says whether the secret is set, never its value.

**Card 0.5 closed** on 2026-12-11 at 1:24 PM ET. `key`, `org_ok`, `room` and `room_ok` are true, all three teammates are found and in the room, and `problems` is empty.

### `start_oasis` (staff)

Input: `{ product_id, batch_id, operation_id, retry_of_request_id? }`.

Sends that batch's questions for that product that are not already in an active group (`suggested`, `reviewed`, `task_approved`); at most 200. The `OasisRequest` is saved (status `pending`, `correlation_token`, `question_id_map`, `deadline_at` = now + 6 min) **before** the message is sent.

Output: `{ request_id, status: "pending", question_count }`, or `{ request_id, status: "failed", error_message }` if Oasis refused the message.

- The same `operation_id` returns the same request.
- `retry_of_request_id` marks an intentional new attempt after a **failed** request for the same product and batch, with a new `operation_id`. A retry of a pending request is `409` "still running"; a retry of a succeeded one is `409`.
- Errors: `unauthorized`, `not_found` (product, batch or request not the retailer's), `invalid_input`, `invalid_state` (Oasis not set up; nothing left to group).

### `get_oasis_status` (staff)

Input: `{ request_id }`. Each call is one poll.

Output: `{ request_id, status, groups?, note?, error_message?, planner_thinking?, upstream_status? }`.

| Status | Meaning |
|---|---|
| `pending` | No plan yet (`planner_thinking: true` while the Planner works). Poll every 5-15 s |
| `succeeded` | `groups`: the new groups (group view), stored with `origin: "oasis"` and `status: "suggested"`, counts computed by Creatory from the stored questions. `note` explains an empty result |
| `failed` | `error_message`: refused, malformed plan (with the reason), or no plan within 6 minutes |

- A plan is applied once; later polls return the same groups.
- Questions grouped elsewhere in the meantime are left out.
- A malformed plan never touches existing groups: the last valid groups stay.

**Verified live on 2026-12-11** with a synthetic CSV batch for the 22L (7 questions):
- The plan came back in about 57 s with 2 groups: tripod on the side strap (3 questions, flagged `underspecified_setup`) and the 14" laptop sleeve (2 questions). Rain cover and a 70-200 lens were left unassigned.
- A start retry with the same op returned the same request. `retry_of` a pending request gave 409, and `retry_of` a succeeded request gave 409.
- An explicit retry after a failure sent only the 2 remaining questions. The first reply ("no groups") was rejected under the old rule; after the fix, an empty plan returns `succeeded` with 0 groups and a note, in 23 s.
- The earlier groups were untouched throughout.
- Bad input gives 400 or 404. Non-staff get 401 on `start_oasis`, `get_oasis_status` and `oasis_health`.

New group fields (additive): `visual_action`, `price_cents`, `flags`, now in the group view.

**Demo data from this card:** batch `6b1c4234c99b751bdb8b43b1` ("Synthetic questions for the Oasis demo"), request `6b1c423705f987da66b60a9b`, Oasis groups `6b1c426c82782a3248a6efd2, 6b1c426f20d09523e3bd1e1b` (both `suggested`).

### Oasis outreach (Card O2)

**How it works:** Creatory posts a structured message in the Creatory room, mentioning the **Producer** (creator commissions and reminders) or the **Concierge** (shopper notes). The message carries a correlation token and Oasis's `idempotency_key` (`creatory-outreach-<outreach id>`). The teammate delivers it and replies **in the thread** with a JSON block echoing the token:

```json
{"creatory":"outreach","correlation_token":"<echo>","event":"sent|creator_accepted|creator_declined|reminder_sent|failed","channel":"imessage|room","note":"..."}
{"creatory":"outreach","correlation_token":"<echo>","event":"shopper_notified|shopper_replied|failed","channel":"imessage|room","answered":true|false|null,"note":"..."}
```

`sync_oasis` applies those blocks.

**Channel behaviour:** the teammates use **iMessage when an iMessage connection exists** in Oasis (Settings → Connections) and is available to them; **otherwise they deliver in the Creatory room** and report `channel: "room"`. On 2026-12-11 only Gmail was connected, so both live tests reported `room`, with notes saying so. Connecting iMessage later needs no code change: `oasis_setup`'s teammate instructions already prefer it.

**New entities** (server-only, additive):
- **`OasisOutreach`**: one per delivery. `kind`: `creator_commission` | `creator_reminder` | `shopper_answer` | `brand_approval`; `action_result` (brand_approval: what Creatory did with the answer); `task_id`, `answer_id`, `group_id`; `status`; `correlation_token`; `dedupe_key`; `teammate_agent_id`; `request_message_id`; `channel`: `imessage` | `room` | `unknown`; `last_event`; `last_reply`; `answered`; `recipients_count`; `applied_reply_ids`; `sent_at`, `acknowledged_at`, `replied_at`; `last_error`.
- **`ShopperContact`**: `{ question_id, batch_id, contact, consent_at, source }`. Stored **only with consent**, never on `Question`, **never returned by any function**. Sent only to the Concierge, for the one notification.

**Outreach status** (for John's activity visuals):

| `status` | Meaning |
|---|---|
| `pending` | Being posted |
| `sent` | Posted in the Creatory room; waiting for the teammate |
| `acknowledged` | The teammate reported it delivered (`sent`, `reminder_sent`, `shopper_notified`, `approval_requested`) |
| `replied` | The creator answered (`creator_accepted` / `creator_declined`), a shopper replied (`shopper_replied`, with `answered` true/false), or the brand lead answered (`brand_approved` / `brand_declined`; `action_result` shows `task_approved:<task id>`, `rejected` or `error:...`) |
| `failed` | Oasis refused, Oasis isn't set up, or the teammate reported `failed` (`last_error` / `last_reply` say why) |

**Outreach view** (returned by `notify_creator`, `notify_shoppers`, `sync_oasis` and `get_workspace.outreach`): `{ id, kind, status, task_id, answer_id, group_id, channel, last_event, last_reply, answered, recipients_count, sent_at, acknowledged_at, replied_at, last_error, action_result, created_date }`. It never includes contacts.

**No double posts:**
- One commission per task (`dedupe_key` `commission:<task>`).
- One shopper note per publication (`answer:<answer>:<published_at>`). Republishing a new revision notifies again.
- One reminder per `operation_id`; one brand approval request per group (`approval:<group>`).
- Teammate replies are applied once (`applied_reply_ids`).

### `notify_creator` (staff of the task's retailer)

Input: `{ task_id, operation_id, reminder? }`.

It runs **automatically** when `review_group` creates a task (`approve_task`), after the response and best effort: a failure never fails the approval. Call it to resend, which returns the existing commission (`created: false`), or with `reminder: true` (only while the task is `approved` or `revision_requested`).

The message's DATA holds `task_id`, `upload_page` (`/tasks/<task_id>`), `creator.contact` (the task's `contributor_email`), product, `brief`, `shot_outline`, `exact_setup`, and the reward (1500 cents, simulated).

Output: `{ outreach, created }`. Errors: `unauthorized`, `not_found`, `invalid_input`, `invalid_state`.

### `notify_shoppers` (staff)

Input: `{ answer_id, operation_id }`. The answer must be `published`.

It runs **automatically** when `review_evidence` publishes (best effort, after the response). It includes only shoppers with a consented `ShopperContact` for the answer group's questions, de-duplicated. DATA holds the answer's `slug`, `page` (`/answers/<slug>`), product, result, summary, and per shopper the contact and their question.

Output: `{ outreach | null, recipients_count, created? }`. `null` with `recipients_count: 0` when nobody opted in. Errors: `unauthorized`, `not_found`, `invalid_input`, `invalid_state`.

### `sync_oasis` (staff)

Input: `{}`. For the caller's retailer's open outreach (`sent`, `acknowledged`, `replied`; latest 25), it reads each request's thread plus the room's latest 50 main-timeline messages. It applies every teammate JSON block whose correlation token matches, only from the expected teammate, and each message once, writing a `StateEvent` per change.

Output: `{ checked, applied: [{ outreach_id, event, status }], outreach: [outreach view, newest first, up to 50] }`. Safe on a timer (every 10–30 s) while an activity screen is open.

### Shopper contact on import (`import_questions`, optional CSV columns)

- `contact` (text, at most 200; phone or email) and `contact_consent` (`true` / `"yes"` / `"y"` / `"1"`, case ignored). The contact is stored only when both are present and consent is yes.
- The output adds `contacts_saved`.
- Contacts are never put in the question text or returned by any read.

**Verified live on 2026-12-11** (Oasis workspace connected, iMessage not connected):
- **Producer:**
  - Approving the Oasis laptop group created task `6b1c448947e05d058034176d` and automatically posted a commission (`sent`).
  - A second approval and an explicit resend created nothing new (one commission).
  - About 56 s later `sync_oasis` applied the Producer's `sent` reply: `acknowledged`, `channel: "room"`, note "via the room fallback". A repeat sync applied nothing.
  - A reminder was posted, and its retry returned the same outreach. The Producer then reported `reminder_sent`.
- **Concierge:**
  - Publishing the laptop answer `atlas-field-camera-backpack-22l-standard-insert-bd1e1b` automatically posted a shopper note for the 2 opted-in shoppers (test contacts at example.com), and a resend didn't double-post.
  - About 58 s later the Concierge reported `shopper_notified` via the room.
- **Consent:** a 3-row CSV (consent yes / no / missing) stored exactly 1 contact; no contact value appears in `get_workspace`.
- **Errors:** non-staff get 401 on all three new functions; unknown ids give 404; missing fields give 400.

### `request_brand_approval` (staff) and brand approval by Oasis (Card O3)

Input: `{ group_id, operation_id }`. The group must be `suggested` or `reviewed` (`invalid_state` otherwise). Output: `{ outreach, created }`.

**Flow:**
1. When `get_oasis_status` stores new Oasis groups, it automatically asks for approval of each one (best effort, after the response). Call this function for any other group.
2. The Planner asks the brand lead (the staff member's email) whether to film at the simulated price. It uses iMessage when connected, otherwise the request's thread, and reports `approval_requested`.
3. The lead answers YES or NO. The Planner reports `brand_approved` or `brand_declined`.
4. `sync_oasis` then calls **`review_group` as that same staff user**: `approve_task`, or `reject` for a NO. Its operation id is keyed by the outreach, so a repeat sync never acts twice. The same rules apply as in the app: one task per group, invalid states refused, and the Producer commission fires automatically on approval.
5. The result is stored in `action_result`: `task_approved:<task id>`, `rejected`, or `error:<code>: <message>`.

Staff can always approve or reject in the app instead; whichever comes first wins, and the other returns the same task or `invalid_state`. The Planner's instructions for this were added by re-running `oasis_setup`.

## End-to-end run with Oasis (Card O3, 2026-12-11)

Live on the `backend` branch, from a clean slate (all demo workflow data deleted; retailer, staff, products and `OasisSettings` kept). iMessage is not connected, so every teammate used the room.

| Step | Result |
|---|---|
| `seed_demo`, sample import | Unchanged; 6 accepted / 1 duplicate / 1 rejected |
| `start_oasis` 22L → `get_oasis_status` | Plan in 23 s: **one Oasis group** of all 5 fit questions (4 known shoppers, 1 unknown), `suggested` |
| Brand approval (automatic) | Planner asked the brand lead in the thread (`approval_requested`); the lead replied "YES" (`oasis_probe` reply); 41 s later `sync_oasis` applied `brand_approved` and approved the group through `review_group`: `task_approved:6b1c47636235c0139c9d33b5` |
| Repeat sync; in-app **double-click** approve (2 simultaneous calls) | Nothing re-applied; both clicks returned the **same** task |
| Producer commission (automatic) | `acknowledged` via the room ("iMessage not connected") |
| Upload → submit (`fit`) → approve → publish | Answer `atlas-field-camera-backpack-22l-standard-insert-12ed5a` published |
| Concierge (automatic) | No recipients: the sample shoppers gave no contact consent (round-trip proven in Card O2) |
| `get_public_answer` | 11 public fields; the video plays |
| `lookup_answer` | 22L `matched` with the clip; 18L `untested` / `variant_not_tested` with **no clip**; no variant `needs_details` with the variant options |
| 18L: `start_oasis` → brand **NO** | One-question group (flagged `underspecified_setup`); the lead replied "NO"; 38 s later `brand_declined` was applied and the group `rejected`, no task. `request_brand_approval` on it now returns 409 |

**Bad-input sweep:** 21 bad requests across the 8 Oasis functions (missing or wrong-typed fields, bad enums, invalid JSON); all 21 returned `400 invalid_input`. Non-staff get 401 on `request_brand_approval`, and on every other staff function (earlier cards).

**Demo data now on the branch:**
- sample batch `6b1c46f5475580e6ff237082`
- 22L Oasis group `6b1c4713d43c311b1212ed5a` (`task_approved`), task `6b1c47636235c0139c9d33b5` (`evidence_approved`), answer `atlas-field-camera-backpack-22l-standard-insert-12ed5a`
- 18L Oasis group `6b1c47d0413049d6b13dc24d` (`rejected`)
- The published clip is a synthetic ffmpeg test pattern. Swap in real footage with `request_revision` → upload → submit → approve → publish; the slug stays the same.

### `get_public_answer` (public, no sign-in)

Input: `{ slug }` (lowercase letters, digits, dashes; at most 200 characters).

Output:

```json
{ "answer": {
    "slug": "atlas-field-camera-backpack-22l-standard-insert-e6b313",
    "product_key": "atlas-field-camera-backpack", "variant_key": "22l-standard-insert",
    "display_name": "Atlas Field Camera Backpack 22L, standard insert",
    "question": "Will my mirrorless body fit in the 22L with the 24-70 f/2.8 still attached?",
    "observed_result": "fit",
    "summary": "Fits: the bag zips fully closed with the camera and 24-70 inside",
    "conditions": "Top divider folded up; lens hood reversed",
    "video_url": "https://...signed, valid 15 minutes...",
    "video_description": "A camera with a 24-70 lens is lowered lens-down into the 22L's centre bay and the bag zips shut.",
    "published_at": "2026-12-11T17:4x:xxZ" } }
```

Exactly these 11 fields: no ids, sources, shopper data, reward, task data or draft media. Published answers only: a withdrawn or unknown slug is `404 not_found` "This answer isn't available." A bad slug is `400`. `video_url` expires, so fetch the answer when the page opens and don't cache the URL. It is `null` only if signing failed.

### `lookup_answer` (public, no sign-in)

Input: `{ product_key, variant_key?, question_text (≤500), setup_details? (≤500), retailer_slug? }`

Output, one of:

```json
{ "status": "matched", "answer": { ...the same 11 public fields as get_public_answer... } }
{ "status": "needs_details", "reason": "variant_required", "message": "Which version do you have? ...", "missing": ["variant_key"],
  "variant_options": [ { "variant_key": "18l-compact-insert", "display_name": "..." }, { "variant_key": "22l-standard-insert", "display_name": "..." } ] }
{ "status": "untested", "reason": "variant_not_tested", "message": "We haven't tested this setup yet." }
```

**Only `matched` ever carries an answer or a video.** `message` is shopper-ready text.

| `status` | `reason` | When |
|---|---|---|
| `needs_details` | `variant_required` | The product has several variants and none was given (comes with `variant_options`) |
| `needs_details` | `retailer_required` | Several shops sell the same `product_key` and no `retailer_slug` was given |
| `needs_details` | `question_too_vague` | Fewer than 2 meaningful words ("Does it fit?") |
| `untested` | `unknown_product` | No such product (a similar name, such as the 30L, does **not** count) |
| `untested` | `unknown_variant` | The product exists but not this variant |
| `untested` | `variant_not_tested` | The exact variant has no published answer (e.g. the 18L) |
| `untested` | `question_not_tested` | Answers exist, but none covers this question ("Is it waterproof?") |
| `untested` | `setup_not_tested` | The question or setup names gear the clip didn't show (a 70-200, an 85mm f1.4, an 18L, an f/4) |

**How matching works (MVP), and its limits:**
- **Exact variant only.** Candidates are the published answers of that one `Product` (`product_key` + `variant_key`). Nothing is ever borrowed from another variant or a similar product.
- **Explicit mapping.** Each published answer belongs to one approved question group (`task_approved`). The group's member questions, representative question and setup, plus the product's name and setup notes, form its vocabulary.
- **Keyword coverage.** The question is normalized: lowercase; "24-70mm" becomes "24-70" and "f/2.8" becomes "f2.8"; stopwords and simple plurals are removed. It matches when at least **50%** of its words appear in a group's vocabulary.
- **Gear guard.** Zoom ranges (24-70), apertures (f2.8), focal lengths (85) and bag sizes (22l) in the question or `setup_details` must all appear in the matched group's vocabulary, otherwise `setup_not_tested`. Camera model names (A7, R6) are not treated as gear.
- **Limits:**
  - It is not semantic search. A paraphrase with mostly new words ("Can I keep my shooter in there with the zoom on?") can come back `question_not_tested` even when the clip would answer it. It errs towards "untested", never towards a wrong clip.
  - English only.
  - It can't tell "fits" from "doesn't fit" questions apart. The answer's `observed_result` carries that.
  - The gear guard is pattern-based, so a lens named only by words ("my big telephoto") is not caught.
- Verified with 13 local unit cases and on the branch. Matched: the same question, a camera model mentioned, a `retailer_slug` given. `untested`: the 18L, the 30L ("similar product"), an unknown product or variant, "waterproof", a 70-200, an added 85mm prime, an unknown retailer. `needs_details`: no variant (with options), "Does it fit?".
- After a withdraw, `get_public_answer` returns 404 and `lookup_answer` returns `untested`, with no clip.
- Bad input returns 400.

## Retest signed out after publishing

Branch calls without a login always reach main, so these were tested signed in only. Once the branch is merged and the app published, run each **signed out** against the published app:

1. `get_public_answer` with the demo slug: 200 with the 11 fields and a playable `video_url`; with an unknown slug: 404.
2. `lookup_answer`: 22L with the 24-70 question gives `matched` with a clip; 18L gives `untested` with no clip; no variant gives `needs_details` with options; "Is it waterproof?" gives `untested`.
3. Every staff, contributor and admin function returns `401 unauthorized` signed out: `get_workspace`, `import_questions`, `review_group`, `get_task`, `upload_evidence`, `submit_evidence`, `review_evidence`, `seed_demo`, `seed_demo_group`, `oasis_health`, `oasis_setup`, `oasis_probe`, `notify_creator`, `notify_shoppers`, `sync_oasis`, plus `start_oasis` and `get_oasis_status` once built.
4. Direct entity access signed out (`base44.entities.X.list()` / `create()`) returns nothing and is refused for every entity.
5. The signed `video_url` from a published answer plays in a signed-out browser, and stops working after it expires.

## Handoff note for John

- **Calling:** `base44.functions.invoke(name, payload)`. Data is at `res.data.data`. Errors throw; read `err.response.data` (`{ code, message, field_errors?, row_errors? }`). See **For the frontend** at the top.
- **operation_id:** one `crypto.randomUUID()` per user action. Keep it and reuse it on retries. Needed by `import_questions`, `review_group`, `submit_evidence` and `review_evidence` (optional on `upload_evidence`).
- **Screens → functions:**
  - **Questions:** `get_workspace` and `import_questions`. Show `row_errors` per row and `duplicate_rows`.
  - **Group review:** `review_group`. Disable the approve button while it runs. Edits are allowed only while `suggested` or `reviewed`.
  - **Tasks / evidence review:** `get_task` (reviewer) and `review_evidence`.
  - **Contributor:** `get_task` with `as: "contributor"`, then `upload_evidence` (multipart; the SDK does it when `file` is a `File`), then `submit_evidence`.
  - **Public answer page:** `get_public_answer({ slug })`.
  - **Lookup widget:** `lookup_answer`. Show a clip only when `status === "matched"`, and use `message` for the other two statuses.
- **Oasis activity (new):**
  - The **Questions** screen's "Draft with Oasis" button calls `start_oasis`, then polls `get_oasis_status` every 5–15 s. Show `planner_thinking` while pending, then the groups.
  - New group fields: `visual_action`, `price_cents`, `flags`.
  - An **activity feed** (on Group review, Tasks, or its own panel) lists `get_workspace().outreach` and calls `sync_oasis` every 10–30 s. Each item has `kind` (`brand_approval`, `creator_commission`, `creator_reminder`, `shopper_answer`), `status` (`sent` → `acknowledged` → `replied`, or `failed`), `channel`, `last_reply` (the teammate's note), `answered`, `action_result` and timestamps.
  - A "Remind creator" button calls `notify_creator` with `reminder: true`.
  - Brand approval can come from Oasis (YES/NO) or the in-app button; both use the same rules.
- **Video:** use `playback_url` / `video_url` straight in a `<video>` tag. They expire (10 and 15 minutes), so re-fetch rather than cache.
- **Demo ids** (after the card 7 end-to-end run):
  - retailer Demo Gear Co `6b1c1e7c6923e7998d6c17cc`
  - products 22L `6b1c2e7cfb0494c2af747352` (filmed) and 18L `6b1c2e7efcf87ad663f091db` (untested)
  - sample batch `6b1c39ae1765be322fdbb519`
  - fixture group `6b1c39b537e031ba26e6b313`
  - task `6b1c39c54852850203da727f` (`evidence_approved`)
  - public slug `atlas-field-camera-backpack-22l-standard-insert-e6b313`
- **The backend lives on the Base44 branch `backend` until merged.** Entity schemas and data are already shared app-wide, but the functions exist only on the branch. To call them from a frontend before the merge, the client needs `functionsVersion: "branch:6b1c2b00a9b53832b01d8f83"` (or `?functions_version=branch:6b1c2b00a9b53832b01d8f83` in the preview URL), and a login. After the merge, nothing special is needed.
- Names differ from the PRD in places (e.g. `reward_cents` + `reward_is_simulated`, `video_ref` is an upload id, `as` on `get_task`). This doc is the source of truth; ask me before renaming anything.


## End-to-end run (Card 7, 2026-12-11)

Run live on the `backend` branch from a clean slate. All demo workflow data was deleted first; the retailer, staff and products were kept.

| Step | Result |
|---|---|
| `seed_demo` | Retailer, staff, 2 products unchanged |
| `import_questions` sample | 6 accepted, 1 duplicate, 1 rejected |
| Oasis request | **Not run: Oasis is not connected** (no secrets). `seed_demo_group` built the fixture group instead: 5 questions, 4 known shoppers, 1 unknown |
| `review_group` save, then approve **double-clicked** (two simultaneous requests, different operation ids) | One task. The run found a bug: one click got `503` when both requests deleted the duplicate task. Fixed in `base44/shared/groups.ts` (an already-deleted duplicate is fine); retested with three 3-click races: all 200, one task each. Retrying the failed click returned the same task |
| `upload_evidence` → `submit_evidence` (`fit`) → `review_evidence` approve → publish | Revision 1 approved; answer `atlas-field-camera-backpack-22l-standard-insert-e6b313` published |
| `get_public_answer` | 11 public fields; the signed video URL served the MP4 |
| `lookup_answer` 22L, 24-70 question | `matched` with the clip |
| `lookup_answer` 18L, same question | `untested` / `variant_not_tested`, **no clip** |
| `lookup_answer` without a variant | `needs_details` / `variant_required` with both options, no clip |

**Bad-input sweep:** 33 bad requests across all 12 functions (missing or wrong-typed fields, bad enums, uppercase slug, array bodies, invalid JSON). All 33 returned `400 invalid_input`.

**Cleanup:** `ping` removed (see above). `seed_demo`, `seed_demo_group` and `oasis_health` stay. The race-test groups and their tasks and logs were deleted.

**Still open:** card 6 (`start_oasis`, `get_oasis_status`, the live Oasis test and closing card 0.5) waits for the three Oasis secrets. Signed-out checks wait for the merge and Publish (see **Retest signed out after publishing**). The published clip is a synthetic ffmpeg test pattern; replace it with real footage by requesting a revision → upload → submit → approve → publish (the slug stays the same).

## Merging the backend branch

**Do not run this until the app owner says so.** The merge applies the branch's code, entities and functions to main, saves a checkpoint on main, and marks the branch `merged`; after that the branch is closed for edits.

1. Make sure nobody is mid-change, and that no Base44 AI turn is running on main (otherwise the merge returns 409 `app_processing`).
2. Merge:
   ```bash
   npx base44 api fetch POST "/api/apps/6b1c17f2a584f8128e13c656/branches/6b1c2b00a9b53832b01d8f83/merge"
   ```
   - A 409 `branch_merge_conflict` means main changed the same files. John's frontend lives in `src/` and we only touched `base44/`, `docs/` and `eslint.config.js`, so a conflict is unlikely. If one happens, update the branch from main, resolve, then merge again.
   - Other 409 reasons (`branch_processing`, `branch_sync_in_progress`, `branch_pending_commit_wait_failed`) mean wait a moment and retry.
3. Confirm: `npx base44 branches list --app-id 6b1c17f2a584f8128e13c656` shows `backend` as `merged`. Main's sandbox should now list the 20 functions under `base44/functions/`.
4. Delete the two functions the branch removed, which main still serves:
   ```bash
   npx base44 functions delete seed_identity ping --app-id 6b1c17f2a584f8128e13c656
   ```
5. Confirm the functions on main: `npx base44 functions list --app-id 6b1c17f2a584f8128e13c656` shows the 20. Call `get_workspace` with the **default** exec client (no `functionsVersion` needed any more).
6. **Publish** in the editor (the app owner clicks Publish). Then run the **Retest signed out after publishing** list against the published app.
7. Oasis needs nothing extra after the merge: the secret and `OasisSettings` are app-wide. Run `oasis_health` with the default client to confirm. Further backend work then happens on main, or on a new branch created the same way (`POST /api/apps/{app_id}/branches` with a `branch_name`).


## Marketplace (live wiring, 2026-12-11)

John's frontend (`docs/frontend.md`) is a two-sided creator marketplace. Its adapter `src/lib/creatory/api.js` now defaults to **live** (`DEFAULT_MODE = 'live'`; `VITE_CREATORY_API=fixtures` brings back the offline fixtures). Each call goes to a backend function of the same name.

- **Storage:** one server-only entity, **`MarketRecord`** `{ collection, record_id, payload }` (`payload` = the record as JSON in the frontend's field names). Collections: `brands`, `creators`, `campaigns`, `applications`, `submissions`, `conversations`, `messages`, `videos`. `base44/shared/market/store.ts` loads them into the same `db` shape the fixtures use, writes back only changed or new records, and seeds from `base44/shared/market/fixtures.ts` (a copy of the frontend fixtures) when empty.
- **Logic:** `base44/shared/market/handlers.ts` is John's fixture handlers, ported unchanged except for storage, ids and video URLs. So the live backend answers exactly as the screens expect.
- **Functions (24):** `list_campaigns`, `get_campaign`, `list_creators`, `get_creator`, `get_brand`, `research_brand`, `save_brand`, `create_campaign`, `update_campaign`, `list_applications`, `review_application`, `invite_creator`, `list_submissions`, `review_submission`, `get_brand_dashboard`, `save_creator`, `apply_to_campaign`, `submit_content`, `get_creator_dashboard`, `list_conversations`, `list_messages`, `send_message`, plus:
  - **`upload_video`:** multipart; any `video/*` up to 50 MB; private storage; returns `{ video_ref }`. `list_submissions` turns it into a 10-minute signed `video_url`.
  - **`seed_marketplace`:** admin; `{ reset: true }` reloads the fixtures.
- **Access (known gap, documented):** the demo accounts are local sessions with no Base44 login, so marketplace functions accept unauthenticated calls, reads and writes alike, with inputs capped at 20,000 characters. They are scoped to synthetic demo data. The Oasis pipeline functions stay staff-only. Before real use, tie writes to a Base44 user and check brand or creator ownership on the server.
- **Verified live, signed out:**
  - all 22 JSON functions, with John's payload shapes;
  - expected errors: 404 unknown campaign; 400 bad domain, missing title, empty message, oversized input; 409 submitting before being accepted;
  - `upload_video` → `submit_content` → `list_submissions` (the signed `video_url` plays the MP4) → `review_submission`;
  - the public home page in the browser listed the backend-created campaign.
  - Afterwards `seed_marketplace { reset: true }` restored clean fixtures (10 campaigns).

## Oasis screens and auth routes (frontend additions, 2026-12-11)

New files only, plus two exact-text edits, so they don't collide with John's UI work:
- `src/lib/creatory/oasisApi.js`: adapter for the Oasis pipeline functions.
- `/brand/oasis` (`src/components/creatory/brand/OasisStudio.jsx`, nav item "Oasis"):
  - Oasis connection status;
  - shopper questions (load sample);
  - **Draft with Oasis** (start and poll);
  - clip briefs with Approve & commission, Ask brand via Oasis, and Reject;
  - Oasis activity feed (refreshed by `sync_oasis` every 15 s);
  - task drawer: upload the clip, submit, approve or request changes, publish, then a link to the public answer.

  It needs a **Base44 sign-in** as staff, because it uses the real workspace.
- `/answers/$slug` (`src/components/creatory/public/AnswerPage.jsx`): the public answer, clip and text equivalent, plus **Ask about your setup**. Verified in the browser: 22L "Tested: Yes, it fits" with the clip; 18L "We haven't tested this setup", no clip.
- Auth routes `/login`, `/register`, `/forgot-password`, `/reset-password`, `/mfa` (the template's components). Base44's `redirectToLogin` sends people to `/login`, which returned 404 in the preview before; John's "Continue with Google or email" uses the same path.
- Edits: `api.js` `DEFAULT_MODE = 'live'` plus a progress shim for `upload_video`; `shell.jsx` nav entry for Oasis.

## Phase 0 status (2026-12-11)

| Card | State |
|---|---|
| 0.1 Function setup | Done: `ping`; shared code in `base44/shared/` works |
| 0.2 Response helpers | Done: `base44/shared/response.ts` |
| 0.3 Identity and roles | Done: `Retailer`, `StaffMember`, `base44/shared/auth.ts`; the seed is now `seed_demo` (Card 1) |
| 0.4 Retry-safe operations | Done: `OperationLog`, `base44/shared/operations.ts`; the temporary `op_probe` and its 8 test rows were removed in 0.6 |
| 0.5 Oasis check | Built: `oasis_health` and `base44/shared/oasis.ts`. **Waiting for the three Oasis secrets** (Dashboard → Secrets); the live check is not done |
| 0.6 Notes and handoff | Done |
| Card 1 Data model and demo seed | Done on the `backend` branch: nine entities, `views.ts`, `events.ts`, `seed_demo` |
| Card 2 Import and workspace | Done on the `backend` branch: `import_questions`, `get_workspace`, `base44/shared/privacy.ts` |
| Card 3 Review and tasks | Done on the `backend` branch: `seed_demo_group`, `review_group`, `get_task`, `base44/shared/groups.ts` |
| Card 4 Evidence and publishing | Done on the `backend` branch: `upload_evidence`, `submit_evidence`, `review_evidence`, `EvidenceUpload`, `base44/shared/media.ts` |
| Card 5 Public answers | Done on the `backend` branch: `get_public_answer`, `lookup_answer`, `base44/shared/match.ts`; signed-out retest pending the merge |
| Card O3 Brand approval and full Oasis run | Done on the `backend` branch: `request_brand_approval`, YES/NO through `sync_oasis` → `review_group`; full live run with Oasis passes; 21/21 bad inputs rejected. Ready to merge |
| Card O2 Oasis outreach | Done on the `backend` branch: `notify_creator`, `notify_shoppers`, `sync_oasis`, `OasisOutreach`, `ShopperContact`; automatic on approve and publish; Producer and Concierge round-trips verified live |
| Card 6 / O1 Oasis planning agent | Done on the `backend` branch: `oasis_setup`, `oasis_probe`, `start_oasis`, `get_oasis_status`, `OasisSettings`; live plan verified; card 0.5 closed |
| Card 7 End-to-end and cleanup | Done on the `backend` branch: full flow passes, 33/33 bad inputs rejected, approval race fixed, `ping` removed. Ready to merge |

Functions on the `backend` branch: `ping` (diagnostic), `seed_demo` (admin setup), `oasis_health` (staff diagnostic). `seed_identity` was replaced by `seed_demo` in Card 1 (see the merge steps). Entities: see **Data model**.

## Phase 0.1 findings: how functions work here (verified 2026-12-11)

**Where functions live.** One folder per function under `base44/functions/<name>/entry.ts`. Writing the file in the sandbox deploys it (no deploy command). `npx base44 functions list --app-id <id>` confirms what is live.

**Handler shape.** `export default async function (req) { ... return Response.json(body, { status }) }`. Get a client acting as the caller with `createClientFromRequest(req)` from `npm:@base44/sdk`. `base44.auth.me()` throws for a signed-out caller (status 401/403), so wrap it.

**Calling a function from the browser.** `base44.functions.invoke(name, payload)` resolves to the raw axios response, not to the function's JSON.

| Case | What the caller gets |
|---|---|
| 2xx | Resolves `{ status, statusText, headers, config, request, data, duration }`. The function's JSON is `res.data`, so a contract response is `res.data.data`. |
| Non-2xx | Throws an `AxiosError` (`err.status` and `err.response.status` = the HTTP status, `err.code` = `ERR_BAD_REQUEST` for 4xx). The function's JSON body is `err.response.data`, e.g. `{ code: "unauthorized", message: "..." }`. |

The frontend adapter should therefore return `res.data.data` on success and map `err.response.data` to the contract error (`code`, `message`, optional `field_errors` / `row_errors`). A missing `err.response` means a network or transport failure.

**Measured `ping` timings** (via `base44 exec`, signed in): first call after deploy 1461 ms, then 773 ms and 293 ms. A signed-out call took 651 ms. Plan for roughly 1.5 s on a cold call.

**Shared code.** A function can import shared code from `base44/shared/` with a relative path including the extension: `import { ok } from "../../shared/response.ts"`. Verified with a throwaway `ping-shared` function (since removed). Files elsewhere outside a function folder are not uploaded, so `base44/functions/_shared/` is not the place for shared code.

**Removing a function.** Deleting its folder in the sandbox does not undeploy it: the sandbox syncs added and changed functions only. Run `npx base44 functions delete <name> --app-id <id>` as well (done for `ping-shared`).

**Testing tools.**
- Signed in as the app owner: `echo 'const r = await base44.functions.invoke("ping", {}); console.log(r.data)' | npx base44 exec`
- Signed out: inside `base44 exec`, `const { createClient } = await import("npm:@base44/sdk"); createClient({ appId, requiresAuth: false })`
- Logs: `npx base44 logs --function ping --since 30m --app-id <id>`

## Response contract (Phase 0.2)

Shared helpers live in `base44/shared/response.ts`. Every function imports them:

```js
import { handle, ApiError, validate, required, oneOf, maxLength, maxItems } from "../../shared/response.ts";

export default handle(async ({ req, input }) => {
  validate(input, { product_id: [required(), maxLength(64)] });
  if (!found) throw new ApiError("not_found", "That product does not exist.");
  return { product };            // becomes 200 { data: { product } }
});
```

| Code | HTTP | Use |
|---|---|---|
| `unauthorized` | 401 | Signed out, or not allowed to touch this record |
| `not_found` | 404 | Record missing (or hidden from this caller) |
| `invalid_input` | 400 | Bad JSON, a non-object body, or fields that fail validation |
| `invalid_state` | 409 | Action not allowed in the record's current status |
| `temporary_failure` | 503 | Anything unexpected; safe to retry with the same `operation_id` |

- Success is always `200 { data }`. Errors are `{ code, message, field_errors?, row_errors? }`.
- `field_errors`: `[{ field, message }]`, every failing field reported at once. `row_errors`: `[{ row, field?, message }]`, `row` 1-based, for CSV imports.
- `handle(fn)` parses the body as a JSON object (an empty body is `{}`). Invalid JSON returns `invalid_input` "The request body must be valid JSON."; an array or other non-object body returns "The request body must be a JSON object." `handle(fn, { parseJson: false })` leaves the body for multipart uploads.
- Any error that is not an `ApiError` becomes `503 temporary_failure` "Something went wrong. Try again."; its name, message and stack go to the function logs only (`npx base44 logs --function <name>`, level `error`). A `fail()` with an unknown code also answers 503 `temporary_failure`.
- Validators: `required()`, `isString()`, `maxLength(n)`, `oneOf([...])` (enum), `isArray()`, `maxItems(n)`, `isBoolean()`. Every check except `required()` lets an absent value pass, so optional fields list only the checks that apply when present. Messages read `<field> <reason>`, e.g. `mode must be one of: ok, throw`.

Verified 2026-12-11 against the live `ping` (signed in unless noted):

| Request | Result |
|---|---|
| `{}` | 200 `{data:{user_email}}` |
| `{mode:"nope", echo:<50 chars>, tags:[1,2,3,4]}` | 400 `invalid_input` with three `field_errors` |
| `{echo:42, tags:"not-a-list"}` | 400 `invalid_input`: "echo must be text", "tags must be a list" |
| `{mode:"throw"}` | 503 `temporary_failure`, generic message; the internal message and stack appear only in the logs |
| Signed out | 401 `unauthorized` |
| Body `{not json` | 400 "The request body must be valid JSON." |
| Body `[1,2]` | 400 "The request body must be a JSON object." |
| Empty body | 200, treated as `{}` |

## Identity and roles (Phase 0.3)

Helpers live in `base44/shared/auth.ts`:

```js
import { getCaller, requireStaff, requireStaffRetailer, requireTaskAccess, requireAdmin } from "../../shared/auth.ts";

export default handle(async ({ req, input }) => {
  const caller = await getCaller(req);                 // never throws for a signed-out caller
  const retailer_id = requireStaffRetailer(caller);    // or requireStaff(caller, input.retailer_id)
  ...
});
```

| Who | Rule | Helper |
|---|---|---|
| Brand staff | A `StaffMember { user_email, retailer_id }` row links the user to the retailer. Every staff query is scoped to that `retailer_id`. | `requireStaff(caller, retailer_id)`; `requireStaffRetailer(caller)` returns the caller's one retailer (MVP: one per staff account) |
| Contributor | No global role. Access comes only from `FilmTask.contributor_email` (Phase 5) matching the caller's email, case and spaces ignored. | `requireTaskAccess(caller, task, "contributor")` |
| Reviewer | Staff of the task's `retailer_id`. | `requireTaskAccess(caller, task, "reviewer")` |
| Public | No auth. Public functions return allowlisted view models only. | none |
| App admin | Base44 `role: "admin"` (the app owner). Only for setup functions such as `seed_demo`. | `requireAdmin(caller)` |

- `getCaller(req)` returns `{ base44, user, email, is_signed_in, is_admin, retailer_ids }`, with `email` lowercased.
- Failures: signed out is `unauthorized` "Sign in to continue."; not staff of that retailer is `unauthorized`; a missing task is `not_found`.
- The card's `requireStaff(retailer_id)` takes the caller first, `requireStaff(caller, retailer_id)`, so one `getCaller` per request serves every check.

**Entities.** `Retailer { name, slug, is_demo }` and `StaffMember { user_email, retailer_id }`. Both set `create`, `read`, `update` and `delete` to `false`: the browser SDK cannot touch them, and functions read and write them with `asServiceRole` after checking the caller. Verified with your admin account: `list()` returns `[]`, and `create`/`update` return 403 "Permission denied". Entities left without `rls` would be open to everyone, so every entity sets all four operations explicitly.

**Entity file names.** The sandbox takes the entity name from the file name and refuses kebab-case: `base44/entities/StaffMember.jsonc`, not `staff-member.jsonc`. This differs from the skill doc.

**Seed.** Replaced in Card 1 by `seed_demo` (see the API reference), which also seeds the demo products.

Seeded on 2026-12-11: Retailer `6b1c1e7c6923e7998d6c17cc` (Demo Gear Co), staff `abhijandyala@gmail.com`.

**Not published yet.** Until the app is published, every signed-out request is refused with 403 "This app is not yet available" before the access rules apply.

## Retry-safe operations (Phase 0.4)

Every mutating function takes an `operation_id` and wraps its work in `withOperation` from `base44/shared/operations.ts`:

```js
import { withOperation } from "../../shared/operations.ts";

const data = await withOperation(caller, { function_name: "review_group", operation_id: input.operation_id, retailer_id }, async () => {
  // the work: runs at most once per operation_id
  return { group, task };
});
return data;
```

**Frontend rule.** Generate one `operation_id` per user action (for example `crypto.randomUUID()` when the button is pressed), keep it, and send the same one on every retry of that action. A new action, or an intentional new attempt after a failure, gets a new id.

**Behaviour** (keyed by `actor_email` + `function_name` + `operation_id`, so one user can never read another user's stored result):

| Situation | Answer |
|---|---|
| Same id already completed | The stored result, unchanged; the work does not run again |
| Same id still running | `503 temporary_failure` "This request is still being processed. Retry with the same operation_id shortly." |
| Same id, earlier attempt failed | Runs again: failed attempts are not replayed |
| Same id, a pending claim older than 2 minutes (`STALE_PENDING_MS`) | Treated as abandoned (crash or timeout) and run again |
| No `operation_id`, or longer than 100 characters | `400 invalid_input` with `field_errors` |

**How a claim works.** (1) Look up live rows (`completed`, or `pending` and under 2 minutes old). (2) None: create a `pending` row, then re-read. (3) If an earlier live row exists (ordered by `created_date`, then `id`), mark ours `superseded` and answer as a retry. (4) Otherwise run the work, then store `result_json` and `completed`; on an error mark it `failed` and pass the error on.

**Entity.** `OperationLog { retailer_id, actor_email, function_name, operation_id, status: pending | completed | failed | superseded, result_json, error_code, completed_at }`, server-only (all four access rules `false`).

**Remaining concurrency limit.** Base44 entities have no unique constraint or transaction. The re-read closes the common race, and exactly one call ran in a live 6-way parallel test. It still depends on each claim being visible to the other request's re-read. If the database returned a just-created row late, two requests could each see only their own claim and both run the work. Further limits:
- A claim stuck in `pending` for over 2 minutes is re-run, so work that legitimately takes longer than that could run twice.
- A result is stored only after the work finishes. If the function dies between finishing and storing, a retry runs the work again.

Keep the work idempotent where it is cheap. For example, approval looks up an existing active task for the group before creating one (Phase 4), so a rare double run still yields one task.

**Verified 2026-12-11** against the temporary `op_probe` function (signed in as staff; it returns a fresh random `nonce` only when its work runs):

| Test | Result |
|---|---|
| Same id twice | Same nonce both times; one `completed` row |
| Different id | New nonce |
| Retry while the first call is still running (3 s) | `503 temporary_failure`; after it finishes, a retry returns the first call's nonce; one row |
| 6 parallel calls, same id | One 200, five 503; one distinct nonce; rows: 1 `completed`, 2 `superseded` (the other 3 calls saw the pending claim first); a later retry returns the winner's nonce |
| Failing attempt, then retry with the same id | 409 `invalid_state`, then 200 with the work run; rows: 1 `failed`, 1 `completed` |
| Missing `operation_id` | 400 `invalid_input` |
| Signed out | 401 |

`op_probe` was a temporary test path. It was removed in card 0.6: the folder deleted, `npx base44 functions delete op_probe` run, and its 8 OperationLog test rows deleted.

## Oasis connection (Phase 0.5)

**Secrets** (Base44 editor → Dashboard → Secrets → + Add Secret; set by the app owner, never in code, chat or the browser):

| Name | Value |
|---|---|
| `OASIS_API_KEY` | A workspace API key from joinoasis.com → Settings → API (owners and admins create keys; the full key is shown once) |
| `OASIS_ROOM_ID` | The UUID of the Oasis room Creatory posts its grouping requests into |
| `OASIS_TEAMMATE_NAME` | The exact name of the Oasis teammate to mention (case and surrounding spaces ignored) |

**Client.** `base44/shared/oasis.ts`: `oasisConfig()` reads the three secrets with `secrets.get` from `base44:runtime`; `oasisRequest(api_key, path, { method, body })` calls `https://api.joinoasis.com/api/v1` with the `X-API-Key` header and a 10 s timeout, and resolves `{ ok, status, body }` (status 0 for a network failure or timeout); `oasisWorkspace()` and `oasisFindTeammate()` wrap the two lookups. The key never leaves the server except in that header.

**Facts from the live Oasis docs** (read 2026-12-11, https://joinoasis.com/docs/api):
- `GET /me/organization` returns `org_id` (the workspace id used in every workspace path) and `org_name`.
- Errors: 401 missing, mistyped or revoked key; 403 not allowed; 404 not in this workspace; 422 invalid body.
- `POST /rooms/{room_id}/messages` takes `content`, `mentions` (an array of teammate **IDs**, not names) and `idempotency_key` (a retry with the same key returns the original message). Mentioned teammates in the room start working on the message. Phase 3 therefore resolves `OASIS_TEAMMATE_NAME` to its `agent_id` via `GET /organizations/{org_id}/agents`.
- `GET /rooms/{room_id}/messages?limit=&before=` reads a room's messages; `GET /organizations/{org_id}/rooms?room_ids=` lists rooms with `agent_participants`.

**`oasis_health`** (staff-only, read-only: posts nothing). Returns:

```json
{ "key": true, "room": true, "teammate": true,
  "org_ok": true, "room_ok": true, "teammate_found": true, "teammate_in_room": true,
  "workspace_id": "...", "workspace_name": "...", "room_name": "...", "teammate_id": "...",
  "statuses": { "organization": 200, "room_messages": 200, "room_list": 200, "teammates": 200 },
  "problems": [] }
```

`key`, `room` and `teammate` say only whether each secret is set; values are never returned. `room_ok` needs the room's messages readable and the room listed for this key. `teammate_in_room` checks the teammate is one of the room's `agent_participants`, which a mention needs to wake it. `problems` lists what to fix in plain words.

Status on 2026-12-11: deployed and tested with no secrets set: 200 with all checks false and three "is not set" problems; signed out 401. The live check (all true) waits for the secrets.

## `ping` (removed)

`ping` was the Phase 0 diagnostic (`base44/functions/ping`). It was removed from the `backend` branch in card 7, because `getCaller` and every real function now cover what it proved. Like `seed_identity`, it stays deployed until the merge, then gets deleted on main (see **Merging the backend branch**).