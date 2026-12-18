// Run right before services/railway/scripts/security-pass.mts (Phase 10 card 4, change 7):
// puts the SECURITY TEST replay rows back in their starting state, so that Railway script's
// "same signed call twice" cases act on real records. Staging only. Idempotent. Never deletes.
//   cd <the staging-linked folder>
//   cat <repo>/app/scripts/security-pass-replay-reset.ts | npx -y base44@latest exec --privileged
// --privileged is required: since 2026-12-17 the owner without it reads 0 rows from every table
// and can't write (Phase 10 card 6), so the script would stop on "the replay brand isn't ...".
//
// Rows (all on the suspended "SECURITY TEST replay brand", which has no members and no
// postings, and a "Replay" creator whose user_id is not a real account, so nobody is told):
//   ownership  an item whose proof is pending, attempt 1  (rw_ownership_result: verified, then ignored)
//   checking   a video in "checking", attempt 1           (rw_check_result: ready, then ignored "ready")
//   uploading  a video in "uploading", its upload window over (rw_timer_fired: expired, then ignored "upload_expired")
// After the Railway pass they sit in verified / ready / upload_expired: retired by status
// until the next reset. The ids are printed; they are fixed in security-pass.mts (REPLAY_ROWS).
//
// The replay brand's money_version is set by rw_money_update in that pass to a Unix-seconds
// number (about 1.8e9), far above Railway's money_version_seq: Railway's real updates for it
// would be ignored as stale forever. It must never be used as a real brand.
const STAGING_APP_ID = "6b21da7c6f573b9c70fef2b5";
const REPLAY_BRAND = "6b232ee5ffac6ba338534e2f";
const REPLAY_USER = "sec_test_replay_user"; // not a real account
const NO_POSTING = "5ec7e57000000000000000fe"; // well-formed, no such posting

if ((base44 as any).getConfig?.()?.appId !== STAGING_APP_ID) {
  console.log(JSON.stringify({ stopped: "this exec folder isn't linked to the staging app" }));
  Deno.exit(1);
}
const E: any = base44.entities;
const one = async (entity: any, query: any, row: any) => (await entity.filter(query))[0] ?? (await entity.create(row));

const [brand] = await E.Brand.filter({ id: REPLAY_BRAND });
const members = await E.BrandMember.filter({ brand_id: REPLAY_BRAND });
const postings = await E.Posting.filter({ brand_id: REPLAY_BRAND });
if (!brand || brand.name !== "SECURITY TEST replay brand" || brand.status !== "suspended" || members.length || postings.length) {
  console.log(JSON.stringify({ stopped: "the replay brand isn't the suspended, memberless SECURITY TEST replay brand", found: !!brand, status: brand?.status ?? null, members: members.length, postings: postings.length }));
  Deno.exit(1);
}

const creator = await one(E.CreatorProfile, { user_id: REPLAY_USER }, { user_id: REPLAY_USER, first_name: "Replay", status: "active", stats: {}, earnings: {}, is_demo: false });
const ownership = await one(E.Ownership, { creator_id: creator.id, item_label: "SECURITY TEST replay item" }, { creator_id: creator.id, item_label: "SECURITY TEST replay item", visibility: "brands_applied", proof: { status: "pending", attempt: 1 }, is_demo: false });
await E.Ownership.update(ownership.id, { proof: { status: "pending", attempt: 1, code: "SECTST", photo_url: null } });

const base = { posting_id: NO_POSTING, brand_id: REPLAY_BRAND, creator_id: creator.id, attempt: 1, price_cents: 0, fee_cents: 0, money_state: "none", is_demo: false };
const checking = await one(E.Submission, { brand_id: REPLAY_BRAND, creator_id: creator.id, replaces_id: "sec-test-replay-checking" }, { ...base, replaces_id: "sec-test-replay-checking", status: "checking" });
await E.Submission.update(checking.id, { status: "checking", attempt: 1, check: null });
const uploading = await one(E.Submission, { brand_id: REPLAY_BRAND, creator_id: creator.id, replaces_id: "sec-test-replay-uploading" }, { ...base, replaces_id: "sec-test-replay-uploading", status: "uploading" });
await E.Submission.update(uploading.id, { status: "uploading", attempt: 1, upload_expires_at: new Date(Date.now() - 3600_000).toISOString() });

console.log(JSON.stringify({ ok: true, REPLAY_ROWS: { ownership: ownership.id, checking: checking.id, uploading: uploading.id }, replay_creator: creator.id, brand_money_version: brand.money_version ?? null }));
Deno.exit(0);
