// Thin API adapter for Product Proof. Every page talks to the backend through this file only.
// Fixtures and live Base44 functions share the same function names and snake_case fields
// (see docs/backend.md for the backend side). Flip DEFAULT_MODE to 'live' at handoff,
// or set VITE_PRODUCT_PROOF_API=live.

const DEFAULT_MODE = 'fixtures'
export const API_MODE = (import.meta.env.VITE_PRODUCT_PROOF_API || DEFAULT_MODE) === 'live' ? 'live' : 'fixtures'

const CONTRACT_CODES = new Set(['unauthorized', 'not_found', 'invalid_input', 'invalid_state', 'temporary_failure'])

const RETRYABLE_CODES = new Set(['network_error', 'temporary_failure'])

export class ApiError extends Error {
  constructor({ code = 'temporary_failure', message, field_errors, row_errors, status } = {}) {
    super(message || 'Something went wrong. Try again.')
    this.code = code
    this.field_errors = field_errors || {}
    this.row_errors = row_errors || []
    this.status = status
    this.retryable = RETRYABLE_CODES.has(code)
  }
}

export function newOperationId() {
  return globalThis.crypto?.randomUUID?.() ?? `op_${Date.now()}_${Math.random().toString(36).slice(2)}`
}

// Backend sends field_errors as [{ field, message }]. Pages read them as { [field]: message }.
function toFieldMap(fieldErrors) {
  if (!fieldErrors) return {}
  if (!Array.isArray(fieldErrors)) return fieldErrors
  return Object.fromEntries(fieldErrors.map((e) => [e.field, e.message]))
}

function toApiError(error) {
  if (error instanceof ApiError) return error
  // Live: base44.functions.invoke throws an AxiosError; the function's JSON is err.response.data.
  // Fixtures: a plain Error carrying the same fields.
  const body = error?.response?.data ?? error?.data ?? (CONTRACT_CODES.has(error?.code) ? error : null)
  const status = error?.response?.status ?? error?.status
  let code = body?.code
  if (!CONTRACT_CODES.has(code)) {
    if (!error?.response && !status && !CONTRACT_CODES.has(error?.code)) code = 'network_error'
    else if (status === 401 || status === 403) code = 'unauthorized'
    else if (status === 404) code = 'not_found'
    else if (status === 409) code = 'invalid_state'
    else if (status === 400 || status === 422) code = 'invalid_input'
    else code = 'temporary_failure'
  }
  const fallback = {
    network_error: 'We could not reach the server. Check your connection and try again.',
    unauthorized: 'Sign in to continue.',
    not_found: 'We could not find that.',
    temporary_failure: 'Something went wrong. Try again.',
  }
  return new ApiError({
    code,
    message: (typeof body?.message === 'string' && body.message) || fallback[code] || 'Something went wrong. Try again.',
    field_errors: toFieldMap(body?.field_errors),
    row_errors: body?.row_errors,
    status,
  })
}

// Live responses are `{ data: ... }`. The SDK may hand back the body or the raw HTTP response.
function unwrap(result) {
  const body = result && result.config && result.headers && 'data' in result ? result.data : result
  if (body?.error || (body?.code && !('data' in body))) throw body.error ?? body
  return body && 'data' in body ? body.data : body
}

async function invoke(name, payload) {
  if (API_MODE === 'live') {
    const { base44 } = await import('@/api/base44Client')
    return unwrap(await base44.functions.invoke(name, payload))
  }
  const { fixtureFunctions } = await import('@/lib/product-proof/fixtureBackend')
  return fixtureFunctions[name](payload)
}

// Retries lost responses with the exact same payload, so the operation_id is reused.
async function call(name, payload = {}, { retries = 2 } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await invoke(name, payload)
    } catch (raw) {
      const error = toApiError(raw)
      if (!error.retryable || attempt >= retries) throw error
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)))
    }
  }
}

export const productProofApi = {
  getWorkspace: ({ product_id, batch_id } = {}) => call('get_workspace', { product_id, batch_id }),
  importQuestions: ({ mode, source_name, rows, operation_id }) => call('import_questions', { mode, source_name, rows, operation_id }),
  startOasis: ({ product_id, batch_id, operation_id, retry_of_request_id }) =>
    call('start_oasis', { product_id, batch_id, operation_id, retry_of_request_id }),
  getOasisStatus: ({ request_id }) => call('get_oasis_status', { request_id }),
  reviewGroup: ({ group_id, action, brief, setup, note, operation_id }) =>
    call('review_group', { group_id, action, brief, setup, note, operation_id }),
  getTask: ({ task_id }) => call('get_task', { task_id }),
  // The adapter hides upload transport. onProgress (0-100) is reported when the transport supports it.
  uploadEvidence: ({ task_id, file, onProgress }) =>
    API_MODE === 'live' ? call('upload_evidence', { task_id, file }, { retries: 0 }) : call('upload_evidence', { task_id, file, onProgress }, { retries: 0 }),
  submitEvidence: (input) => call('submit_evidence', input),
  reviewEvidence: ({ task_id, evidence_id, action, note, operation_id }) =>
    call('review_evidence', { task_id, evidence_id, action, note, operation_id }),
  getPublicAnswer: ({ slug }) => call('get_public_answer', { slug }),
  lookupAnswer: ({ product_key, variant_key, question_text, setup_details }) =>
    call('lookup_answer', { product_key, variant_key, question_text, setup_details }),
}

export function publicAnswerUrl(slug) {
  return `${window.location.origin}/a/${encodeURIComponent(slug)}`
}
