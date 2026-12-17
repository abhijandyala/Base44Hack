// Creatory API adapter. Pages call ONLY these functions (via TanStack Query).
// Each function maps to a Base44 backend function of the same snake_case name, with the same
// snake_case input and output, so the backend can match it 1:1 (see docs/frontend.md).

import { demoEnabled, stripDemo } from './demo'

export class ApiError extends Error {
  constructor({ code = 'temporary_failure', message, reason, field_errors, row_errors } = {}) {
    super(message || 'Something went wrong. Try again.')
    this.code = code
    this.reason = reason ?? null
    this.field_errors = Array.isArray(field_errors)
      ? Object.fromEntries(field_errors.map((e) => [e.field, e.message]))
      : field_errors || {}
    this.row_errors = Array.isArray(row_errors) ? row_errors : []
  }
}

async function invokeLive(name, payload) {
  const { base44 } = await import('@/api/base44Client')
  try {
    const res = await base44.functions.invoke(name, payload)
    return res?.data?.data ?? res?.data
  } catch (err) {
    const body = err?.response?.data
    if (body?.code) throw new ApiError(body)
    throw new ApiError({ code: 'temporary_failure', message: 'Network problem. Try again.' })
  }
}

// Every call goes through here. Demo records are stripped on the live build always, and on
// staging and the dev server when the Demo data switch is off (./demo.js).
async function call(name, payload = {}) {
  const out = await callRaw(name, payload)
  return demoEnabled() ? out : stripDemo(out)
}

async function callRaw(name, payload = {}) {
  if (name === 'upload_video') {
    // Live upload has no byte progress: show progress around the request.
    const { onProgress, ...rest } = payload
    onProgress?.(15)
    const out = await invokeLive(name, rest)
    onProgress?.(100)
    return out
  }
  return invokeLive(name, payload)
}

// Public surface. camelCase wrappers around the snake_case backend functions.
export const api = {
  // v1 account functions (not demo data, so never stripped).
  getMe: () => invokeLive('get_me', {}),
  updateMe: (p) => invokeLive('update_me', p),
  // Signed out, from the /unsubscribe page: { token } turns the digest emails off.
  emailUnsubscribe: (p) => invokeLive('email_unsubscribe', p),
  acceptTerms: (p) => invokeLive('accept_terms', p),
  createBrand: (p) => invokeLive('create_brand', p),
  updateBrand: (p) => invokeLive('update_brand', p),
  inviteBrandMember: (p) => invokeLive('invite_brand_member', p),
  acceptBrandInvite: (p) => invokeLive('accept_brand_invite', p),
  removeBrandMember: (p) => invokeLive('remove_brand_member', p),
  listBrandProducts: (p) => invokeLive('list_brand_products', p),
  addProducts: (p) => invokeLive('add_products', p),
  updateProduct: (p) => invokeLive('update_product', p),
  connectShopify: (p) => invokeLive('connect_shopify', p),
  connectReviewSource: (p) => invokeLive('connect_review_source', p),
  importQuestionsCsv: (p) => invokeLive('import_questions_csv', p),
  runDiscovery: (p) => invokeLive('run_discovery', p),
  listBrandQuestions: (p) => invokeLive('list_brand_questions', p),
  addQuestion: (p) => invokeLive('add_question', p),
  updateQuestion: (p) => invokeLive('update_question', p),
  draftPostingBrief: (p) => invokeLive('draft_posting_brief', p),
  listBrandPostings: (p) => call('list_brand_postings', p),
  getBrandHome: (p) => call('get_brand_home', p),
  getWallet: (p) => call('get_wallet', p),
  createTopup: (p) => invokeLive('create_topup', p),
  listPublicPostings: (p) => call('list_public_postings', p),
  getPublicPosting: (p) => call('get_public_posting', p),
  getAnswerPage: (p) => call('get_answer_page', p),
  getJobWorkspace: (p) => call('get_job_workspace', p),
  getSubmissionPreview: (p) => invokeLive('get_submission_preview', p),
  listPostingSubmissions: (p) => call('list_posting_submissions', p),
  reviewSubmissionV1: (p) => invokeLive('review_submission_v1', p),
  approveSubmissions: (p) => invokeLive('approve_submissions', p),
  setAnswerStatus: (p) => invokeLive('set_answer_status', p),
  getDownloadUrl: (p) => invokeLive('get_download_url', p),
  listMarketplace: (p) => call('list_marketplace', p),
  getCreatorHome: (p) => call('get_creator_home', p),
  startPayoutSetup: () => invokeLive('start_payout_setup', {}),
  getEarnings: (p) => call('get_earnings', p),
  getReceipt: (p) => invokeLive('get_receipt', p),
  listMyJobs: (p) => call('list_my_jobs', p),
  createPosting: (p) => invokeLive('create_posting', p),
  getPosting: (p) => invokeLive('get_posting', p),
  updatePosting: (p) => invokeLive('update_posting', p),
  publishPosting: (p) => invokeLive('publish_posting', p),
  setPostingStatus: (p) => invokeLive('set_posting_status', p),
  saveCreatorProfile: (p) => invokeLive('save_creator_profile', p),
  addOwnedItem: (p) => invokeLive('add_owned_item', p),
  listOwnedItems: (p = {}) => invokeLive('list_owned_items', p),
  updateOwnedItem: (p) => invokeLive('update_owned_item', p),
  removeOwnedItem: (p) => invokeLive('remove_owned_item', p),
  searchProducts: (p) => invokeLive('search_products', p),
  getCreatorProfile: (p) => invokeLive('get_creator_profile', p),
  createVideoUpload: (p) => invokeLive('create_video_upload', p),
  completeVideoUpload: (p) => invokeLive('complete_video_upload', p),
  retrySubmission: (p) => invokeLive('retry_submission', p),
  withdrawSubmission: (p) => invokeLive('withdraw_submission', p),
  removeIntroVideo: () => invokeLive('remove_intro_video', {}),
  startOwnershipProof: (p) => invokeLive('start_ownership_proof', p),
  submitOwnershipProof: (p) => invokeLive('submit_ownership_proof', p),
  listPendingProofs: () => invokeLive('list_pending_proofs', {}),
  reviewOwnershipProof: (p) => invokeLive('review_ownership_proof', p),
  // Phase 10 admin (founders only, docs/build/admin-design.md). Real records, never demo-stripped.
  adminListQueue: (p) => invokeLive('admin_list_queue', p),
  adminReviewCheck: (p) => invokeLive('admin_review_check', p),
  adminResolveReport: (p) => invokeLive('admin_resolve_report', p),
  adminRefundToWallet: (p) => invokeLive('admin_refund_to_wallet', p),
  adminSetPayoutHold: (p) => invokeLive('admin_set_payout_hold', p),
  adminSetUserStatus: (p) => invokeLive('admin_set_user_status', p),
  adminMoney: (p) => invokeLive('admin_money', p),
  adminSetBrandMoney: (p) => invokeLive('admin_set_brand_money', p),
  listNotifications: (p) => invokeLive('list_notifications', p),
  markNotificationsRead: (p) => invokeLive('mark_notifications_read', p),
  listCampaigns: (p) => call('list_campaigns', p),
  getCampaign: (p) => call('get_campaign', p),
  listCreators: (p) => call('list_creators', p),
  getCreator: (p) => call('get_creator', p),
  getBrand: (p) => call('get_brand', p),
  researchBrand: (p) => call('research_brand', p),
  listApplications: (p) => call('list_applications', p),
  reviewApplication: (p) => call('review_application', p),
  inviteCreator: (p) => call('invite_creator', p),
  listSubmissions: (p) => call('list_submissions', p),
  applyToCampaign: (p) => call('apply_to_campaign', p),
  uploadVideo: (p) => call('upload_video', p),
  submitContent: (p) => call('submit_content', p),
  listConversations: (p) => call('list_conversations', p),
  getConversation: (p) => call('get_conversation', p),
  sendMessage: (p) => invokeLive('send_message', p),
  // Phase 10 report and block (docs/build/report-block-design.md). Real records, never demo-stripped.
  reportContent: (p) => invokeLive('report_content', p),
  blockUser: (p) => invokeLive('block_user', p),
  unblockUser: (p) => invokeLive('unblock_user', p),
  listBlocks: (p) => invokeLive('list_blocks', p),
}
