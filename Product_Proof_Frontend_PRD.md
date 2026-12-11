# Product Proof PRD | Frontend

Build the retailer, contributor, and shopper flows in the existing Base44 app. Product Proof turns recurring buying questions into a small video brief, then publishes the approved clip as an answer for that exact product setup. The demo starts with a specialty gear retailer and a camera bag. Own pages, styles, interaction states, routing, and the thin API adapter. Use the contract below with a fixture implementation first so screens can be tested immediately.

## Screens and acceptance criteria

| Screen | Layout and main action | What must work before demo |
|---|---|---|
| **Questions** | Product selector, source batch list, **Load sample batch** as the primary empty-state action, and optional **Import CSV** with a preview. Show accepted, duplicate, and rejected counts and inline row errors. Distinguish synthetic sample questions from sourced questions. | Select an exact variant, reload without losing imported records, and click **Draft with Oasis** for that product and batch. Pending status stays with the request and does not block other UI. Show retry after failure, and leave the last valid group visible. |
| **Group review** | Show one prioritized group expanded. Lead with representative question, exact variant, number of questions, known requesters when available, and source cards. Under those, show editable filming instructions and exact setup. | Source cards correspond to returned member IDs. Allow staff to save, reject, use an existing answer, or approve one task. Counts come from the API. Say “5 questions” when identity is unknown. Disable repeat clicks while approval runs and reopen the same task after a reload. |
| **Tasks and evidence review** | Task list with simple statuses. In task detail show setup, brief, and **$15 demo reward**. When evidence arrives, show the clip beside the contributor’s claimed result, conditions, and model confirmation. | Brand can request revision with a note, approve evidence, publish the approved version, and copy its public URL. Show published and withdrawn states. Inconclusive evidence routes to clarification. A verified negative result may follow the normal approval flow. |
| **Contributor task** | Task link, exact gear, 10–20 second shot outline, MP4 picker, result selector, short observed answer, required conditions, and consent to publish. | Validate inputs accessibly. Show upload progress or a clear working state. Keep text inputs and task selection after failure. After submit show “Waiting for brand review.” Show review notes and allow resubmission when requested. |
| **Public answer** | Lightweight mobile page. Lead with the direct answer, exact model and conditions, then playable video, text equivalent, and a small variant selector and question field. | Accessible signed out for an approved slug. For a matching setup, show only the approved result and clip. For an unknown or incomplete setup, say “We haven’t tested this setup” or ask for the missing detail. Never display an adjacent variant’s clip as the answer. Show a readable unavailable state for missing or withdrawn answers. |

## Design and behavior

- Keep the common paths visible. The retailer moves through Questions → Tasks → Published Answers. An assigned contributor can open the task directly. The shopper enters through a published URL. If the team uses a demo role switch, label it **Demo role** and use synthetic or authorized test data. The switch controls presentation and the backend enforces real access.
- For the judging sample, show what the original questions had in common, how the brand can edit the Oasis draft, and which physical adjustment the owner demonstrates. Make the exact product setup visible on all three surfaces. Show status changes inline so judges can follow the same group through each step.
- Provide a heading hierarchy, visible focus, labeled fields, concise errors, keyboard-operable controls, native video controls, and a text description. Test a narrow viewport and a signed-out browser. Keep public content limited to the approved view model.
- For CSV, expect `product_key` and `question_text`. Optional headers are `variant_key`, `source`, `source_record_id`, `shopper_ref`, `asked_at`, `source_url`. A basic mapping and count preview is sufficient. Display backend validation as row-level feedback. Keep the sample path available throughout.
- Read the app’s current files before changing routes. Keep fixtures and live access behind the same adapter and use the shared fields verbatim. Ask the backend teammate to own any new server function or schema change. Keep the fixture toggle out of the published judge flow or clearly labeled if intentionally exposed.
- For mutation errors, keep the current selection and unsaved values. For a lost response, retry with the original operation ID. Persist the latest Oasis request ID for refresh recovery and resume status checking until terminal or page exit. First load, empty, retryable error, and unavailable states all need an obvious next action.

## Build order

**First pass.** Create the routes, adapter fixtures, sample import, and group review. Have the backend teammate verify the response shapes before adding the final states.

**Second pass.** Add contributor capture, evidence review, and public answer using the same fixture IDs. Prioritize one complete path over search polish or dashboards. Film one real 10–20 second clip with the model label, the divider adjustment, and the result visible.

**Integration.** Switch the adapter to Base44 functions. Walk the real path end to end with the backend owner. Verify mobile playback, correct untested copy, and behavior after refresh. The public URL and recorded demo are the frontend handoff. Delay marketplace browsing, real payments, and retailer integrations until after the event.

## Shared implementation contract

This is the team’s proposed MVP interface. The two briefs contain the same contract. Use one Base44 app and agree on identifiers before editing. The frontend owns page files, components, and `src/lib/productProofApi.js` (or the equivalent in the generated project). The backend owns Base44 entities, functions, secrets, permissions, seed data, and media access. Keep the platform’s existing file structure. Designate the frontend owner to edit shared app entry, routes, and navigation. Neither teammate should prompt Base44 to regenerate the whole app while the other is editing. The frontend API adapter starts with fixtures of the shapes below and switches to the real functions at handoff. Keep branch targets explicit if using separate branches. Verify the actual published app regardless of editing method.

### Function surface

Names are app-defined Base44 functions. Use the same snake_case field names in fixtures and live payloads. All successful responses are `{ data: ... }`. Errors carry a stable `code`, a user-readable `message`, and optional field or row errors. Use `unauthorized`, `not_found`, `invalid_input`, `invalid_state`, and `temporary_failure` where applicable. The frontend handles network or transport errors through the adapter. Internal responses require identity and authorization. Public functions return explicit allowlisted view models.

| Function | Input | Successful `data` | Behavior |
|---|---|---|---|
| `get_workspace` | Optional `product_id`, `batch_id` | `{products, batches, questions, groups, tasks}` | Check retailer scope. Source questions are available only to the brand. |
| `import_questions` | `{mode, source_name?, rows?, operation_id}` with `mode` set to `sample` or `csv` | `{batch, accepted_count, duplicate_count, rejected_count, row_errors}` | Sample selects server-owned fixtures. CSV passes parsed rows. Preserve valid rows on partial success. |
| `start_oasis` | `{product_id, batch_id, operation_id, retry_of_request_id?}` | `{request_id, status}` | Return pending promptly. Network retries reuse the same operation ID. An intentional new attempt uses a new ID and identifies the failed request. |
| `get_oasis_status` | `{request_id}` | `{request_id, status, groups?, error_message?}` | Status is `pending`, `succeeded`, or `failed`. Only validated groups appear. |
| `review_group` | `{group_id, action, brief?, setup?, note?, operation_id}` | `{group, task?}` | Actions `save`, `reject`, `use_existing_answer`, `approve_task`. Approval creates or returns the same active task. |
| `get_task` | `{task_id}` | `{task, evidence?}` | Return only fields appropriate for the assigned contributor or brand reviewer. |
| `upload_evidence` | MP4 file plus `task_id` | `{video_ref}` | Store privately and bind the reference to the authorized task. Adapter hides the transport details. |
| `submit_evidence` | `{task_id, video_ref, observed_result, summary, conditions, confirmed_setup, consent_to_publish, operation_id}` | `{task, evidence}` | Save a revision and move the task to submitted. Keep prior revisions. |
| `review_evidence` | `{task_id, evidence_id, action, note?, operation_id}` | `{task, answer?}` | Actions `request_revision`, `approve`, `publish`, `withdraw`. Publishing returns the answer and its public slug. |
| `get_public_answer` | `{slug}` | `{answer}` | Return a published answer only. |
| `lookup_answer` | `{product_key, variant_key?, question_text, setup_details?}` | `{status, reason?, answer?}` | Status is `matched`, `needs_details`, or `untested`. No clip URL for either unmatched status. |

### View models and states

- **Product** uses `id`, `display_name`, `product_key`, `variant_key`, `setup_notes`. **Batch** uses `id`, `source_name`, `is_demo`, `accepted_count`, `duplicate_count`, `rejected_count`.
- **Question** uses `id`, `product_id`, `batch_id`, `question_text`, `source`, `source_url`, `is_demo`. **Group** uses `id`, `product_id`, `batch_id`, `variant_key`, `status`, `representative_question`, `member_question_ids`, `question_count`, `known_shopper_count`, `unknown_identity_count`, `brief`, `setup`, `review_reason`. A group is `suggested`, `reviewed`, `resolved_existing`, `rejected`, or `task_approved`.
- **Task** uses `id`, `group_id`, `status`, `brief`, `setup`, `demo_reward_cents`, `latest_evidence_id`. Lock the MVP reward at 1500 cents and label it simulated. States progress through `approved` → `submitted` → `evidence_approved`. From `submitted`, `revision_requested` allows a new submission. Publication is tracked on the answer.
- **Evidence** uses `id`, `task_id`, `revision`, `observed_result`, `summary`, `conditions`, `confirmed_setup`, `consent_to_publish`, `reviewer_note`, and an authorized reviewer playback URL. Valid results are `fit`, `does_not_fit`, and `inconclusive`.
- **Public answer** exposes `slug`, `product_key`, `variant_key`, `display_name`, `observed_result`, `summary`, `conditions`, `video_url`, and `video_description`. Keep private source records, identities, reward, task data, and draft media out of the projection. An answer is published or withdrawn. A known negative result can be published. Send inconclusive evidence for review rather than claiming a fit.
- For this demo, one tested shop, one exact setup, and one filmed result are enough. Match the same product, variant, and supported visual question. Ask for details when setup is ambiguous. Return untested for unsupported configurations.

### Handoff and demo gates

1. Both teammates agree on the same fixture IDs and shapes. Use five compatible synthetic questions, one duplicate source record, one unknown-model row, and one different-variant row. Include a genuinely sourced question and real footage for the live demo and label any synthetic data.
2. First end-to-end check after the frontend switches its adapter to real functions. Import → live Oasis → inspect source IDs and counts → approve once → upload → approve → publish. Reload after approval and verify it is still one task. Then open the answer signed out, ask about a different variant, and make sure the alternate result has no clip.
3. Aim to record by **3:25 p.m. ET**, submit by **4:00 p.m.**, return to Project Farmhouse by **4:15 p.m.** Top five demo live at **5:30 p.m.** Submission includes project name, track, team, 50–300-word description, working demo video link (Loom preferred), Base44/Oasis usage, SDKs used, and a published Base44 link or public GitHub repo. Build during the event on Base44 and make Oasis core to the product. Clear any manual Oasis fallback with the organizer before depending on it.
4. Judging is **25% each** for design, uniqueness, technical execution, and business execution. Show a clear workflow, one clip resolving repeated questions, real Oasis plus a correct untested result, and a specific retailer buyer with a $15 price hypothesis. Present observed demo behavior and any actual buyer feedback accurately.

[Official rules](https://localhost-nyc.com/hackathons/madison-avenue-the-media-and-advertising-hackathon-powered-b?tab=rules) · [Submission](https://localhost-nyc.com/hackathons/madison-avenue-the-media-and-advertising-hackathon-powered-b?tab=submission) · [Judging](https://localhost-nyc.com/hackathons/madison-avenue-the-media-and-advertising-hackathon-powered-b?tab=judging)

### Commercial and event details for the demo

- Start with a specialty gear retailer’s e-commerce or support lead. Ask for three versions of a question they already answer, their existing workflow, who controls budget, and whether they would try one clip. The organizer asked teams to speak with five prospective users. The $10–$25 range and $15 demo reward are hypotheses. Track time to an approved clip, reuse in support, and whether the retailer requests a second clip. Claims about conversion, returns, and discovery need evidence from a pilot.
- Track is **Ads After Search**. Teams have one to four people, with at least one present to demo. Judging starts at 4:15 p.m. ET at **Project Farmhouse, 76 E 13th St, NYC**. The official guide lists **$1,000 overall**, **$500 cash and $1,000 credits for Oasis**, **$150 for Best Content**, and **$100 API credits, $20 AI credits, and three months Pro for VEED**. VEED is optional. For Best Content, post to LinkedIn by 4:00 p.m. ET and tag Plug and Play, Base44, localhost:nyc, Somya Gupta, and Olivia Iarmak. Use the Event Day portal after the organizers assign your team and test submitted links signed out.
