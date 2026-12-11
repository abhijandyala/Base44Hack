# Product Proof backend notes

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

## Phase 0 status (2026-12-11)

| Card | State |
|---|---|
| 0.1 Function setup | Done: `ping`; shared code in `base44/shared/` works |
| 0.2 Response helpers | Done: `base44/shared/response.ts` |
| 0.3 Identity and roles | Done: `Retailer`, `StaffMember`, `base44/shared/auth.ts`, `seed_identity` (Demo Gear Co seeded) |
| 0.4 Retry-safe operations | Done: `OperationLog`, `base44/shared/operations.ts`; the temporary `op_probe` and its 8 test rows were removed in 0.6 |
| 0.5 Oasis check | Built: `oasis_health` and `base44/shared/oasis.ts`. **Waiting for the three Oasis secrets** (Dashboard → Secrets); the live check is not done |
| 0.6 Notes and handoff | Done |

Live functions: `ping` (diagnostic), `seed_identity` (admin setup), `oasis_health` (staff diagnostic). Entities: `Retailer`, `StaffMember`, `OperationLog`, all server-only.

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
| App admin | Base44 `role: "admin"` (the app owner). Only for setup functions such as `seed_identity`. | `requireAdmin(caller)` |

- `getCaller(req)` returns `{ base44, user, email, is_signed_in, is_admin, retailer_ids }`, with `email` lowercased.
- Failures: signed out is `unauthorized` "Sign in to continue."; not staff of that retailer is `unauthorized`; a missing task is `not_found`.
- The card's `requireStaff(retailer_id)` takes the caller first, `requireStaff(caller, retailer_id)`, so one `getCaller` per request serves every check.

**Entities.** `Retailer { name, slug, is_demo }` and `StaffMember { user_email, retailer_id }`. Both set `create`, `read`, `update` and `delete` to `false`: the browser SDK cannot touch them, and functions read and write them with `asServiceRole` after checking the caller. Verified with your admin account: `list()` returns `[]`, and `create`/`update` return 403 "Permission denied". Entities left without `rls` would be open to everyone, so every entity sets all four operations explicitly.

**Entity file names.** The sandbox takes the entity name from the file name and refuses kebab-case: `base44/entities/StaffMember.jsonc`, not `staff-member.jsonc`. This differs from the skill doc.

**Seed.** `seed_identity` is admin-only and idempotent. It ensures the retailer `Demo Gear Co` (slug `demo-gear-co`, `is_demo: true`) exists and makes the calling admin its staff. A second run creates nothing. Run it again after publishing if prod data starts empty:

```bash
echo 'const r = await base44.functions.invoke("seed_identity", {}); console.log(JSON.stringify(r.data))' | npx base44 exec --app-id 6b1c17f2a584f8128e13c656
```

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
| `OASIS_ROOM_ID` | The UUID of the Oasis room Product Proof posts its grouping requests into |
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

## `ping`

`base44/functions/ping/entry.ts`. Diagnostic only, not part of the product contract; remove it before the final submission.

- Signed in: `200 { data: { user_email, retailer_id, is_staff, echo? } }`; `retailer_id` is null and `is_staff` false for a non-staff account. Signed out: `401 unauthorized`.
- Optional probe inputs: `echo` (text, at most 40 characters), `tags` (list, at most 3 items), `mode` (`"ok"` or `"throw"`; `"throw"` raises an internal error to prove nothing leaks), `check_retailer_id` (runs the staff-only check; 401 when the caller is not staff of that retailer).