// Server-owned SYNTHETIC sample questions for the demo (mode "sample").
// Every row is labelled source "demo_fixture" and stored with is_demo: true.
//
// Expected result of a first sample import (documented in docs/backend.md):
//   rows 1-5  accepted  - five differently worded questions about the filmed 22L setup
//   row 6     duplicate - same source record as row 1 (demo-q-001), reworded
//   row 7     rejected  - unknown model (a 30L bag the retailer does not carry)
//   row 8     accepted  - routed to the other variant (18L); it has no clip, so
//                         it later shows the honest "untested" lookup
// => accepted 6, duplicate 1, rejected 1. A rerun finds rows 1-6 and 8 already
//    imported: accepted 0, duplicate 7, rejected 1.
export const SAMPLE_SOURCE_NAME = "Demo fixtures (synthetic)";

const FILMED = { product_key: "atlas-field-camera-backpack", variant_key: "22l-standard-insert" };

export const SAMPLE_ROWS = [
  {
    ...FILMED,
    source: "demo_fixture",
    source_record_id: "demo-q-001",
    shopper_ref: "demo-shopper-ana",
    asked_at: "2026-11-02T14:05:00Z",
    question_text: "Will my mirrorless body fit in the 22L with the 24-70 f/2.8 still attached?",
  },
  {
    ...FILMED,
    source: "demo_fixture",
    source_record_id: "demo-q-002",
    shopper_ref: "demo-shopper-ben",
    asked_at: "2026-11-05T09:41:00Z",
    question_text: "Can I store the camera lens-down with a 24-70 on it, or do I have to take the lens off?",
  },
  {
    ...FILMED,
    source: "demo_fixture",
    source_record_id: "demo-q-003",
    shopper_ref: "demo-shopper-chloe",
    asked_at: "2026-11-09T18:22:00Z",
    question_text: "Does a full-frame body plus a 2.8 standard zoom fit in the centre bay of the 22L?",
  },
  {
    ...FILMED,
    source: "demo_fixture",
    source_record_id: "demo-q-004",
    shopper_ref: "demo-shopper-dev",
    asked_at: "2026-11-14T11:03:00Z",
    question_text: "If I fold the top divider up, is there room for my camera with the zoom attached?",
  },
  {
    ...FILMED,
    source: "demo_fixture",
    source_record_id: "demo-q-005",
    asked_at: "2026-11-20T16:57:00Z",
    question_text: "Will a camera with a 24-70mm lens mounted actually fit in the 22L, or is it too tall?",
  },
  {
    ...FILMED,
    source: "demo_fixture",
    source_record_id: "demo-q-001",
    shopper_ref: "demo-shopper-ana",
    asked_at: "2026-11-02T14:05:00Z",
    question_text: "Following up: does the 22L take a mirrorless body with the 24-70 attached?",
  },
  {
    product_key: "atlas-field-camera-backpack-30l",
    variant_key: "30l-pro-insert",
    source: "demo_fixture",
    source_record_id: "demo-q-007",
    shopper_ref: "demo-shopper-eli",
    asked_at: "2026-11-22T08:15:00Z",
    question_text: "Does the 30L pro version fit a gimbal next to the camera?",
  },
  {
    product_key: "atlas-field-camera-backpack",
    variant_key: "18l-compact-insert",
    source: "demo_fixture",
    source_record_id: "demo-q-008",
    shopper_ref: "demo-shopper-fay",
    asked_at: "2026-11-25T13:30:00Z",
    question_text: "Will my camera with the 24-70 attached fit in the 18L compact version?",
  },
];
