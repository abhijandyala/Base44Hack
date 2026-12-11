// View models: the only shapes data leaves the backend in. Each projection
// copies an allowlist of fields, so a new entity field never leaks by default.
//
// Staff views go to brand staff of the record's retailer. Contributor views go
// to the assigned contributor. publicAnswerView is the only public shape.

const pick = (record, fields) => {
  if (record === null || record === undefined) return null;
  const out = {};
  for (const field of fields) {
    out[field] = record[field] === undefined ? null : record[field];
  }
  return out;
};

export const productView = (p) =>
  pick(p, ["id", "product_key", "variant_key", "display_name", "setup_notes", "is_active", "is_demo"]);

export const batchView = (b) =>
  pick(b, [
    "id",
    "product_id",
    "source_name",
    "mode",
    "is_demo",
    "accepted_count",
    "duplicate_count",
    "rejected_count",
    "created_date",
  ]);

// shopper_ref is a hash; staff see only whether one exists.
export const questionView = (q) =>
  q === null || q === undefined
    ? null
    : {
        ...pick(q, ["id", "product_id", "batch_id", "question_text", "source", "source_url", "asked_at", "is_demo"]),
        has_shopper_ref: typeof q.shopper_ref === "string" && q.shopper_ref !== "",
      };

export const groupView = (g) =>
  pick(g, [
    "id",
    "product_id",
    "batch_id",
    "status",
    "origin",
    "representative_question",
    "member_question_ids",
    "question_count",
    "known_shopper_count",
    "unknown_identity_count",
    "brief",
    "shot_outline",
    "setup",
    "review_reason",
    "review_note",
    "oasis_request_id",
    "visual_action",
    "price_cents",
    "flags",
  ]);

export const oasisRequestView = (r) =>
  pick(r, ["id", "product_id", "batch_id", "status", "attempts", "last_error", "retry_of_request_id", "created_date"]);

const TASK_SHARED = ["id", "group_id", "status", "brief", "shot_outline", "setup", "reward_cents", "reward_is_simulated", "latest_evidence_id"];

export const taskStaffView = (t) => pick(t, [...TASK_SHARED, "product_id", "contributor_email", "approved_at"]);

export const taskContributorView = (t) => pick(t, TASK_SHARED);

const EVIDENCE_SHARED = [
  "id",
  "task_id",
  "revision",
  "status",
  "observed_result",
  "summary",
  "conditions",
  "confirmed_setup",
  "consent_to_publish",
  "reviewer_note",
  "created_date",
];

// playback_url is a short-lived signed URL the calling function creates; it is
// never stored. video_ref (the private file reference) is never returned.
export const evidenceStaffView = (e, playback_url = null) =>
  e === null || e === undefined ? null : { ...pick(e, [...EVIDENCE_SHARED, "uploaded_by_email"]), playback_url };

export const evidenceContributorView = (e, playback_url = null) =>
  e === null || e === undefined ? null : { ...pick(e, EVIDENCE_SHARED), playback_url };

export const answerStaffView = (a) =>
  pick(a, [
    "id",
    "slug",
    "status",
    "task_id",
    "evidence_id",
    "group_id",
    "product_id",
    "product_key",
    "variant_key",
    "display_name",
    "question",
    "observed_result",
    "summary",
    "conditions",
    "video_url",
    "video_description",
    "published_at",
    "withdrawn_at",
  ]);

// The one public shape. No ids of private records, no sources, identities,
// reward, task data or draft media. Withdrawn answers are never passed here.
export const publicAnswerView = (a) =>
  pick(a, [
    "slug",
    "product_key",
    "variant_key",
    "display_name",
    "question",
    "observed_result",
    "summary",
    "conditions",
    "video_url",
    "video_description",
    "published_at",
  ]);

export const stateEventView = (ev) =>
  pick(ev, ["entity", "entity_id", "from_status", "to_status", "actor_email", "at", "note"]);
