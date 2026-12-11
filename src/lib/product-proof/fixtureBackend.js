// In-browser stand-in for the Base44 functions in the shared contract.
// Same function names, inputs and outputs as the live backend. State lives in localStorage
// so imports, groups and tasks survive a reload. Replace with live functions at handoff.
import {
  DEMO_REWARD_CENTS,
  PRODUCTS,
  PUBLIC_VIDEO_DESCRIPTION,
  SAMPLE_GROUP_DRAFT,
  SAMPLE_ROWS,
} from './fixtures'
import { clearVideos, getVideoUrl, saveVideo } from './videoStore'

const STORAGE_KEY = 'product_proof.fixture_state.v1'
const OASIS_DURATION_MS = 2500

function emptyState() {
  return {
    batches: [],
    questions: [],
    groups: [],
    tasks: [],
    evidence: [],
    answers: [],
    oasis_requests: [],
    operations: {},
    counter: 0,
    controls: { fail_next_oasis: false },
  }
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? { ...emptyState(), ...JSON.parse(raw) } : emptyState()
  } catch {
    return emptyState()
  }
}

function save(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
}

function nextId(state, prefix) {
  state.counter += 1
  return `${prefix}_${String(state.counter).padStart(3, '0')}`
}

const delay = (ms) => new Promise((r) => setTimeout(r, ms))

function fail(code, message, extra = {}) {
  const error = new Error(message)
  Object.assign(error, { code, ...extra })
  throw error
}

// Replays a finished operation instead of applying it twice (same operation_id = same result).
function withOperation(state, operationId, apply) {
  if (operationId && state.operations[operationId]) return state.operations[operationId]
  const result = apply()
  if (operationId) state.operations[operationId] = result
  save(state)
  return result
}

function findProduct(productKey, variantKey) {
  return PRODUCTS.find((p) => p.product_key === productKey && p.variant_key === variantKey)
}

function normalize(text) {
  return String(text || '').toLowerCase().replace(/\s+/g, ' ').trim()
}

function toPublicAnswer(answer) {
  return {
    slug: answer.slug,
    product_key: answer.product_key,
    variant_key: answer.variant_key,
    display_name: answer.display_name,
    observed_result: answer.observed_result,
    summary: answer.summary,
    conditions: answer.conditions,
    video_url: answer.video_url,
    video_description: answer.video_description,
  }
}

async function withVideoUrl(answerOrEvidence) {
  if (!answerOrEvidence) return answerOrEvidence
  return { ...answerOrEvidence, video_url: await getVideoUrl(answerOrEvidence.video_ref) }
}

// ---------- Functions (contract surface) ----------

async function get_workspace({ product_id, batch_id } = {}) {
  await delay(250)
  const state = load()
  const byProduct = (item) => !product_id || item.product_id === product_id
  const byBatch = (item) => !batch_id || item.batch_id === batch_id
  const groups = state.groups.filter((g) => byProduct(g) && byBatch(g))
  const groupIds = new Set(state.groups.map((g) => g.id))
  return {
    products: PRODUCTS,
    batches: state.batches,
    questions: state.questions.filter((q) => byProduct(q) && byBatch(q)),
    groups,
    tasks: state.tasks.filter((t) => groupIds.has(t.group_id)),
    // Not in the PRD contract yet: internal list for the Published Answers page.
    answers: state.answers.map(({ id, slug, task_id, status, display_name, observed_result, published_at }) => ({
      id, slug, task_id, status, display_name, observed_result, published_at,
    })),
  }
}

async function import_questions({ mode, source_name, rows, operation_id }) {
  await delay(500)
  const state = load()
  if (mode !== 'sample' && mode !== 'csv') fail('invalid_input', 'mode must be "sample" or "csv".')
  if (mode === 'csv' && (!Array.isArray(rows) || rows.length === 0)) fail('invalid_input', 'The file has no rows to import.')

  return withOperation(state, operation_id, () => {
    const isDemo = mode === 'sample'
    const inputRows = isDemo ? SAMPLE_ROWS : rows
    const batch = {
      id: nextId(state, 'batch'),
      source_name: isDemo ? 'Sample batch (synthetic)' : source_name || 'CSV import',
      is_demo: isDemo,
      accepted_count: 0,
      duplicate_count: 0,
      rejected_count: 0,
    }
    const row_errors = []
    const seenRecords = new Set(state.questions.map((q) => `${q.source}|${q.source_record_id}`).filter((k) => !k.endsWith('|')))
    const seenText = new Set(state.questions.map((q) => `${q.product_id}|${normalize(q.question_text)}`))

    inputRows.forEach((row, index) => {
      const rowNumber = index + 1
      const productKey = String(row.product_key || '').trim()
      const variantKey = String(row.variant_key || '').trim()
      const questionText = String(row.question_text || '').trim()

      if (!productKey) {
        row_errors.push({ row: rowNumber, field: 'product_key', message: 'product_key is required.' })
        batch.rejected_count += 1
        return
      }
      if (!questionText) {
        row_errors.push({ row: rowNumber, field: 'question_text', message: 'question_text is required.' })
        batch.rejected_count += 1
        return
      }
      const variants = PRODUCTS.filter((p) => p.product_key === productKey)
      if (variants.length === 0) {
        row_errors.push({ row: rowNumber, field: 'product_key', message: `Unknown product "${productKey}".` })
        batch.rejected_count += 1
        return
      }
      const product = variantKey ? findProduct(productKey, variantKey) : variants.length === 1 ? variants[0] : null
      if (!product) {
        const options = variants.map((p) => p.variant_key).join(', ')
        row_errors.push({
          row: rowNumber,
          field: 'variant_key',
          message: variantKey ? `Unknown variant "${variantKey}". Use one of: ${options}.` : `variant_key is required for this product (${options}).`,
        })
        batch.rejected_count += 1
        return
      }

      const recordKey = row.source && row.source_record_id ? `${row.source}|${row.source_record_id}` : null
      const textKey = `${product.id}|${normalize(questionText)}`
      if ((recordKey && seenRecords.has(recordKey)) || seenText.has(textKey)) {
        row_errors.push({ row: rowNumber, field: 'source_record_id', message: 'Duplicate of a question already imported.', kind: 'duplicate' })
        batch.duplicate_count += 1
        return
      }
      if (recordKey) seenRecords.add(recordKey)
      seenText.add(textKey)

      state.questions.push({
        id: nextId(state, 'question'),
        product_id: product.id,
        batch_id: batch.id,
        question_text: questionText,
        source: row.source || (isDemo ? 'sample' : 'csv'),
        source_url: row.source_url || '',
        is_demo: isDemo,
        source_record_id: row.source_record_id || '',
        shopper_ref: row.shopper_ref || '',
        asked_at: row.asked_at || '',
      })
      batch.accepted_count += 1
    })

    state.batches.push(batch)
    return {
      batch,
      accepted_count: batch.accepted_count,
      duplicate_count: batch.duplicate_count,
      rejected_count: batch.rejected_count,
      row_errors,
    }
  })
}

async function start_oasis({ product_id, batch_id, operation_id, retry_of_request_id }) {
  await delay(300)
  const state = load()
  const questions = state.questions.filter((q) => q.product_id === product_id && q.batch_id === batch_id)
  if (!PRODUCTS.some((p) => p.id === product_id)) fail('not_found', 'That product no longer exists.')
  if (questions.length === 0) fail('invalid_input', 'This batch has no questions for the selected product.')

  return withOperation(state, operation_id, () => {
    const request = {
      request_id: nextId(state, 'oasis'),
      status: 'pending',
      product_id,
      batch_id,
      retry_of_request_id: retry_of_request_id || null,
      created_at: Date.now(),
      will_fail: state.controls.fail_next_oasis,
    }
    state.controls.fail_next_oasis = false
    state.oasis_requests.push(request)
    return { request_id: request.request_id, status: request.status }
  })
}

function draftGroup(state, product, batchId, questions) {
  const isSample = product.id === 'product_trailhead_20l_gen2' && questions.some((q) => q.is_demo)
  const known = new Set(questions.map((q) => q.shopper_ref).filter(Boolean))
  const draft = isSample
    ? SAMPLE_GROUP_DRAFT
    : {
        representative_question: questions[0].question_text,
        review_reason: `${questions.length} question${questions.length === 1 ? '' : 's'} about the same setup.`,
        brief: `Film 10 to 20 seconds: show the model label for ${product.display_name}, then show the answer to: "${questions[0].question_text}"`,
        setup: `${product.display_name}. ${product.setup_notes}`,
      }
  return {
    id: `group_${product.id.replace('product_', '')}_${batchId}`,
    product_id: product.id,
    batch_id: batchId,
    variant_key: product.variant_key,
    status: 'suggested',
    representative_question: draft.representative_question,
    member_question_ids: questions.map((q) => q.id),
    question_count: questions.length,
    known_shopper_count: known.size,
    unknown_identity_count: questions.filter((q) => !q.shopper_ref).length,
    brief: draft.brief,
    setup: draft.setup,
    review_reason: draft.review_reason,
  }
}

async function get_oasis_status({ request_id }) {
  await delay(200)
  const state = load()
  const request = state.oasis_requests.find((r) => r.request_id === request_id)
  if (!request) fail('not_found', 'That Oasis request was not found.')

  if (request.status === 'pending' && Date.now() - request.created_at > OASIS_DURATION_MS) {
    if (request.will_fail) {
      request.status = 'failed'
      request.error_message = 'Oasis did not finish drafting. Your questions are safe; try again.'
    } else {
      const product = PRODUCTS.find((p) => p.id === request.product_id)
      const questions = state.questions.filter((q) => q.product_id === request.product_id && q.batch_id === request.batch_id)
      const group = draftGroup(state, product, request.batch_id, questions)
      const existing = state.groups.findIndex((g) => g.id === group.id)
      if (existing === -1) state.groups.push(group)
      else if (state.groups[existing].status === 'suggested') state.groups[existing] = group
      request.status = 'succeeded'
      request.group_ids = [group.id]
    }
    save(state)
  }

  return {
    request_id: request.request_id,
    status: request.status,
    groups: request.status === 'succeeded' ? state.groups.filter((g) => request.group_ids.includes(g.id)) : undefined,
    error_message: request.error_message,
  }
}

async function review_group({ group_id, action, brief, setup, note, operation_id }) {
  await delay(450)
  const state = load()
  const group = state.groups.find((g) => g.id === group_id)
  if (!group) fail('not_found', 'That group no longer exists.')
  const actions = ['save', 'reject', 'use_existing_answer', 'approve_task']
  if (!actions.includes(action)) fail('invalid_input', `Unknown action "${action}".`)
  if (action === 'approve_task' && !String(brief ?? group.brief).trim()) {
    fail('invalid_input', 'Add filming instructions before approving.', { field_errors: { brief: 'Filming instructions are required.' } })
  }

  return withOperation(state, operation_id, () => {
    if (brief !== undefined) group.brief = brief
    if (setup !== undefined) group.setup = setup
    if (note !== undefined) group.review_note = note

    let task
    if (action === 'save') group.status = group.status === 'suggested' ? 'reviewed' : group.status
    if (action === 'reject') group.status = 'rejected'
    if (action === 'use_existing_answer') group.status = 'resolved_existing'
    if (action === 'approve_task') {
      task = state.tasks.find((t) => t.group_id === group.id)
      if (!task) {
        task = {
          id: nextId(state, 'task'),
          group_id: group.id,
          status: 'approved',
          brief: group.brief,
          setup: group.setup,
          demo_reward_cents: DEMO_REWARD_CENTS,
          latest_evidence_id: null,
        }
        state.tasks.push(task)
      }
      group.status = 'task_approved'
    }
    return { group: { ...group }, task: task ? { ...task } : undefined }
  })
}

async function get_task({ task_id }) {
  await delay(250)
  const state = load()
  const task = state.tasks.find((t) => t.id === task_id)
  if (!task) fail('not_found', 'We could not find that task. Check the link.')
  const evidence = state.evidence.find((e) => e.id === task.latest_evidence_id)
  const answer = state.answers.find((a) => a.task_id === task.id)
  return {
    task,
    evidence: evidence ? await withVideoUrl(evidence) : undefined,
    // Not in the PRD contract yet: lets the brand see publish state after a reload.
    answer: answer ? { slug: answer.slug, status: answer.status } : undefined,
  }
}

async function upload_evidence({ task_id, file, onProgress }) {
  const state = load()
  if (!state.tasks.some((t) => t.id === task_id)) fail('not_found', 'That task no longer exists.')
  if (!file || file.type !== 'video/mp4') fail('invalid_input', 'Choose an MP4 video.', { field_errors: { file: 'Choose an MP4 video.' } })
  for (let pct = 0; pct <= 100; pct += 20) {
    onProgress?.(pct)
    await delay(180)
  }
  const video_ref = `video_${Date.now().toString(36)}`
  await saveVideo(video_ref, file)
  return { video_ref }
}

async function submit_evidence(input) {
  await delay(450)
  const { task_id, video_ref, observed_result, summary, conditions, confirmed_setup, consent_to_publish, operation_id } = input
  const state = load()
  const task = state.tasks.find((t) => t.id === task_id)
  if (!task) fail('not_found', 'That task no longer exists.')
  const field_errors = {}
  if (!video_ref) field_errors.file = 'Upload your clip first.'
  if (!['fit', 'does_not_fit', 'inconclusive'].includes(observed_result)) field_errors.observed_result = 'Choose a result.'
  if (!String(summary || '').trim()) field_errors.summary = 'Describe what you saw.'
  if (!String(conditions || '').trim()) field_errors.conditions = 'Describe the conditions.'
  if (!confirmed_setup) field_errors.confirmed_setup = 'Confirm the setup matches.'
  if (!consent_to_publish) field_errors.consent_to_publish = 'Consent is required to submit.'
  if (Object.keys(field_errors).length) fail('invalid_input', 'Some fields need attention.', { field_errors })

  return withOperation(state, operation_id, () => {
    if (!['approved', 'revision_requested'].includes(task.status)) fail('invalid_state', 'This task is not accepting a new clip right now.')
    const revision = state.evidence.filter((e) => e.task_id === task_id).length + 1
    const evidence = {
      id: nextId(state, 'evidence'),
      task_id,
      revision,
      video_ref,
      observed_result,
      summary,
      conditions,
      confirmed_setup: true,
      consent_to_publish: true,
      reviewer_note: '',
    }
    state.evidence.push(evidence)
    task.status = 'submitted'
    task.latest_evidence_id = evidence.id
    return { task: { ...task }, evidence }
  })
}

async function review_evidence({ task_id, evidence_id, action, note, operation_id }) {
  await delay(450)
  const state = load()
  const task = state.tasks.find((t) => t.id === task_id)
  const evidence = state.evidence.find((e) => e.id === evidence_id && e.task_id === task_id)
  if (!task || !evidence) fail('not_found', 'That task or clip no longer exists.')
  if (action === 'request_revision' && !String(note || '').trim()) {
    fail('invalid_input', 'Add a note for the contributor.', { field_errors: { note: 'Add a note for the contributor.' } })
  }

  return withOperation(state, operation_id, () => {
    let answer = state.answers.find((a) => a.task_id === task_id)
    if (action === 'request_revision') {
      if (task.status !== 'submitted') fail('invalid_state', 'You can only request a revision on a submitted clip.')
      evidence.reviewer_note = note
      task.status = 'revision_requested'
    } else if (action === 'approve') {
      if (task.status !== 'submitted') fail('invalid_state', 'This clip is not waiting for review.')
      if (evidence.observed_result === 'inconclusive') {
        fail('invalid_state', 'Inconclusive evidence needs clarification. Request a revision instead.')
      }
      task.status = 'evidence_approved'
    } else if (action === 'publish') {
      if (task.status !== 'evidence_approved') fail('invalid_state', 'Approve the clip before publishing.')
      const group = state.groups.find((g) => g.id === task.group_id)
      const product = PRODUCTS.find((p) => p.id === group?.product_id)
      const fields = {
        task_id,
        status: 'published',
        product_key: product.product_key,
        variant_key: product.variant_key,
        display_name: product.display_name,
        observed_result: evidence.observed_result,
        summary: evidence.summary,
        conditions: evidence.conditions,
        video_ref: evidence.video_ref,
        video_description: PUBLIC_VIDEO_DESCRIPTION,
        published_at: new Date().toISOString(),
      }
      if (answer) Object.assign(answer, fields)
      else {
        answer = { id: nextId(state, 'answer'), slug: `${product.product_key}-${product.variant_key}-fit`, ...fields }
        state.answers.push(answer)
      }
    } else if (action === 'withdraw') {
      if (!answer) fail('invalid_state', 'Nothing is published for this task.')
      answer.status = 'withdrawn'
    } else {
      fail('invalid_input', `Unknown action "${action}".`)
    }
    return { task: { ...task }, answer: answer ? { slug: answer.slug, status: answer.status } : undefined }
  })
}

async function get_public_answer({ slug }) {
  await delay(250)
  const state = load()
  const answer = state.answers.find((a) => a.slug === slug && a.status === 'published')
  if (!answer) fail('not_found', 'This answer is not available.')
  return { answer: toPublicAnswer(await withVideoUrl(answer)) }
}

const FIT_WORDS = ['fit', 'fits', 'room', 'attached', 'lens', 'zoom', 'body', 'camera', 'divider', 'store']

async function lookup_answer({ product_key, variant_key, question_text }) {
  await delay(350)
  const state = load()
  if (!String(question_text || '').trim()) fail('invalid_input', 'Type a question.', { field_errors: { question_text: 'Type a question.' } })
  const variants = PRODUCTS.filter((p) => p.product_key === product_key)
  if (variants.length === 0) return { status: 'untested', reason: 'We haven’t tested this product yet.' }
  if (!variant_key) {
    return { status: 'needs_details', reason: `Which version do you have? Check the model label (${variants.map((v) => v.variant_key).join(' or ')}).` }
  }
  const answer = state.answers.find((a) => a.status === 'published' && a.product_key === product_key && a.variant_key === variant_key)
  const words = normalize(question_text).split(/[^a-z0-9]+/)
  const supported = words.some((w) => FIT_WORDS.includes(w))
  if (!answer || !supported) return { status: 'untested', reason: 'We haven’t tested this setup.' }
  return { status: 'matched', answer: toPublicAnswer(await withVideoUrl(answer)) }
}

export const fixtureFunctions = {
  get_workspace,
  import_questions,
  start_oasis,
  get_oasis_status,
  review_group,
  get_task,
  upload_evidence,
  submit_evidence,
  review_evidence,
  get_public_answer,
  lookup_answer,
}

// ---------- Fixture-only controls (never shown in the published judge flow) ----------

export const fixtureControls = {
  failNextOasis() {
    const state = load()
    state.controls.fail_next_oasis = true
    save(state)
  },
  async reset() {
    localStorage.removeItem(STORAGE_KEY)
    Object.keys(localStorage)
      .filter((key) => key.startsWith('product_proof.'))
      .forEach((key) => localStorage.removeItem(key))
    await clearVideos()
  },
}
