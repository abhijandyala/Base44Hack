// Oasis pipeline adapter: shopper questions → Oasis plan → brand approval →
// commission → proof clip → public answer. Calls the backend functions in
// docs/backend.md directly (always live). Staff functions need a Base44
// sign-in; get_public_answer and lookup_answer are public.
import { ApiError } from './api'

async function invoke(name, payload = {}) {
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

export const opId = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`)

export const oasis = {
  health: () => invoke('oasis_health'),
  workspace: (p) => invoke('get_workspace', p),
  importSample: () => invoke('import_questions', { mode: 'sample', operation_id: opId() }),
  importCsv: (rows, source_name) => invoke('import_questions', { mode: 'csv', rows, source_name, operation_id: opId() }),
  startPlan: (product_id, batch_id) => invoke('start_oasis', { product_id, batch_id, operation_id: opId() }),
  planStatus: (request_id) => invoke('get_oasis_status', { request_id }),
  reviewGroup: (group_id, action, extra = {}) => invoke('review_group', { group_id, action, operation_id: opId(), ...extra }),
  askBrand: (group_id) => invoke('request_brand_approval', { group_id, operation_id: opId() }),
  sync: () => invoke('sync_oasis'),
  getTask: (task_id, as) => invoke('get_task', { task_id, ...(as ? { as } : {}) }),
  remindCreator: (task_id) => invoke('notify_creator', { task_id, reminder: true, operation_id: opId() }),
  uploadClip: async (task_id, file) => {
    const { base44 } = await import('@/api/base44Client')
    try {
      const res = await base44.functions.invoke('upload_evidence', { file, task_id, operation_id: opId() })
      return res?.data?.data
    } catch (err) {
      const body = err?.response?.data
      throw new ApiError(body?.code ? body : { code: 'temporary_failure', message: 'Upload failed. Try again.' })
    }
  },
  submitClip: (p) => invoke('submit_evidence', { ...p, operation_id: opId() }),
  reviewEvidence: (task_id, evidence_id, action, extra = {}) => invoke('review_evidence', { task_id, evidence_id, action, operation_id: opId(), ...extra }),
  publicAnswer: (slug) => invoke('get_public_answer', { slug }),
  lookup: (p) => invoke('lookup_answer', p),
}
