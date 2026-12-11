import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from '@tanstack/react-router'
import { rememberTask } from '@/components/product-proof/AppShell'
import {
  Alert,
  Button,
  Card,
  EmptyState,
  ErrorAlert,
  Field,
  LoadingBlock,
  PageHeader,
  ResultBadge,
  SetupPanel,
  formatCents,
  inputClass,
} from '@/components/product-proof/ui'
import { useAsyncData, useOperation } from '@/lib/product-proof/hooks'
import { productProofApi } from '@/lib/productProofApi'

const MAX_FILE_MB = 200
const RESULTS = [
  { value: 'fit', label: 'It fits', hint: 'The setup works as shown.' },
  { value: 'does_not_fit', label: 'It does not fit', hint: 'A clear no is still a useful answer.' },
  { value: 'inconclusive', label: 'Not sure', hint: 'The brand will ask you to clarify.' },
]

export default function ContributorTask() {
  const { taskId } = useParams({ strict: false })
  if (!taskId) return <OpenTask />
  return <TaskForContributor key={taskId} taskId={taskId} />
}

function OpenTask() {
  const navigate = useNavigate()
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const open = (event) => {
    event.preventDefault()
    const id = value.trim().split('/').filter(Boolean).at(-1)
    if (!id) return setError('Paste your task link or task ID.')
    rememberTask(id)
    navigate({ to: `/contribute/${id}` })
  }
  return (
    <>
      <PageHeader title="Open your filming task" description="Use the link the brand sent you." />
      <Card className="max-w-lg">
        <form onSubmit={open} className="space-y-4" noValidate>
          <Field label="Task link or ID" error={error} required>
            {(props) => <input {...props} value={value} onChange={(e) => setValue(e.target.value)} className={inputClass} placeholder="https://…/contribute/task_001" />}
          </Field>
          <Button type="submit" variant="primary">
            Open task
          </Button>
        </form>
      </Card>
    </>
  )
}

function TaskForContributor({ taskId }) {
  const detail = useAsyncData(() => productProofApi.getTask({ task_id: taskId }), [taskId])

  useEffect(() => rememberTask(taskId), [taskId])

  if (!detail.data && detail.loading) return <LoadingBlock label="Loading your task…" />
  if (!detail.data) {
    return detail.error?.code === 'not_found' || detail.error?.code === 'unauthorized' ? (
      <EmptyState title="We can’t open this task">{detail.error.message} If you were sent a link, ask the brand to resend it.</EmptyState>
    ) : (
      <ErrorAlert error={detail.error} onRetry={detail.reload} />
    )
  }

  const { task, evidence } = detail.data
  const canSubmit = task.status === 'approved' || task.status === 'revision_requested'

  return (
    <>
      <PageHeader title="Your filming task" description="Film one short clip that answers a real shopper question." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="space-y-4">
          <SetupPanel title="Exact gear to film" setup={task.setup} />
          <Card>
            <h2 className="font-semibold">Shot outline (10–20 seconds)</h2>
            <p className="mt-2 whitespace-pre-line text-sm text-stone-800">{task.brief}</p>
            <p className="mt-4 text-sm">
              <span className="font-semibold">{formatCents(task.demo_reward_cents)} demo reward</span>{' '}
              <span className="text-stone-500">(simulated for this demo)</span>
            </p>
          </Card>
        </div>

        <div aria-live="polite">
          {task.status === 'submitted' && (
            <Alert tone="info" title="Waiting for brand review">
              We’ll show their decision here. Your clip: <ResultBadge result={evidence?.observed_result} /> “{evidence?.summary}”
            </Alert>
          )}
          {task.status === 'evidence_approved' && (
            <Alert tone="success" title="Your clip was approved">
              Thank you. The brand can now publish it as the answer for this exact setup.
            </Alert>
          )}
          {canSubmit && (
            <Card>
              {task.status === 'revision_requested' && (
                <Alert tone="warning" title="The brand asked for a new clip" className="mb-5">
                  “{evidence?.reviewer_note}”
                </Alert>
              )}
              <EvidenceForm task={task} onSubmitted={detail.reload} />
            </Card>
          )}
        </div>
      </div>
    </>
  )
}

function EvidenceForm({ task, onSubmitted }) {
  const [file, setFile] = useState(null)
  const [upload, setUpload] = useState({ file: null, video_ref: null, progress: null, error: null })
  const [values, setValues] = useState({ observed_result: '', summary: '', conditions: '', confirmed_setup: false, consent_to_publish: false })
  const [errors, setErrors] = useState({})
  const { run, running, error } = useOperation()
  const summaryRef = useRef(null)

  const set = (name) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value
    setValues((v) => ({ ...v, [name]: value }))
    setErrors((e) => ({ ...e, [name]: undefined }))
  }

  const validate = () => {
    const next = {}
    if (!file) next.file = 'Choose your MP4 clip.'
    else if (file.type !== 'video/mp4' && !file.name.toLowerCase().endsWith('.mp4')) next.file = 'The clip must be an MP4 file.'
    else if (file.size > MAX_FILE_MB * 1024 * 1024) next.file = `The clip must be under ${MAX_FILE_MB} MB.`
    if (!values.observed_result) next.observed_result = 'Choose what you observed.'
    if (!values.summary.trim()) next.summary = 'Write a one-line answer.'
    if (!values.conditions.trim()) next.conditions = 'Describe the conditions.'
    if (!values.confirmed_setup) next.confirmed_setup = 'Confirm you filmed this exact setup.'
    if (!values.consent_to_publish) next.consent_to_publish = 'You need to agree before submitting.'
    return next
  }

  const submit = async (event) => {
    event.preventDefault()
    const next = validate()
    setErrors(next)
    if (Object.keys(next).length) {
      requestAnimationFrame(() => summaryRef.current?.focus())
      return
    }

    // Upload once per chosen file; a failed submit reuses the same uploaded clip.
    let videoRef = upload.file === file ? upload.video_ref : null
    if (!videoRef) {
      setUpload({ file, video_ref: null, progress: 0, error: null })
      try {
        const result = await productProofApi.uploadEvidence({
          task_id: task.id,
          file,
          onProgress: (progress) => setUpload((u) => ({ ...u, progress })),
        })
        videoRef = result.video_ref
        setUpload({ file, video_ref: videoRef, progress: 100, error: null })
      } catch (uploadError) {
        setUpload({ file: null, video_ref: null, progress: null, error: uploadError })
        return
      }
    }

    const result = await run('submit', (operation_id) =>
      productProofApi.submitEvidence({ task_id: task.id, video_ref: videoRef, ...values, operation_id }),
    )
    if (result.ok) onSubmitted()
    else if (result.error?.field_errors) setErrors(result.error.field_errors)
  }

  const uploading = upload.progress !== null && upload.progress < 100 && !upload.video_ref
  const errorList = Object.entries(errors).filter(([, message]) => message)

  return (
    <form onSubmit={submit} noValidate className="space-y-5" aria-labelledby="evidence-form-heading">
      <h2 id="evidence-form-heading" className="font-semibold">
        Send your clip
      </h2>

      {errorList.length > 0 && (
        <div ref={summaryRef} tabIndex={-1} role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <p className="font-semibold">Fix {errorList.length === 1 ? 'this' : 'these'} to submit:</p>
          <ul className="mt-1 list-disc pl-5">
            {errorList.map(([name, message]) => (
              <li key={name}>{message}</li>
            ))}
          </ul>
        </div>
      )}

      <Field label="Video clip (MP4, 10–20 seconds)" hint="Keep the model label and the adjustment in frame." error={errors.file} required>
        {(props) => (
          <input
            {...props}
            type="file"
            accept="video/mp4,.mp4"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null)
              setErrors((x) => ({ ...x, file: undefined }))
            }}
            className={inputClass}
          />
        )}
      </Field>
      {file && !errors.file && <p className="-mt-3 text-xs text-stone-600">Selected: {file.name}</p>}

      <fieldset aria-describedby={errors.observed_result ? 'result-error' : undefined}>
        <legend className="text-sm font-semibold text-stone-800">
          What did you observe? <span className="text-red-700">*</span>
        </legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {RESULTS.map((option) => (
            <label
              key={option.value}
              className={`flex cursor-pointer gap-2 rounded-lg border p-3 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-teal-700 ${values.observed_result === option.value ? 'border-teal-600 bg-teal-50/60' : 'border-stone-300'}`}
            >
              <input
                type="radio"
                name="observed_result"
                value={option.value}
                checked={values.observed_result === option.value}
                onChange={set('observed_result')}
                className="mt-0.5 accent-teal-700"
              />
              <span>
                <span className="block font-semibold">{option.label}</span>
                <span className="text-xs text-stone-600">{option.hint}</span>
              </span>
            </label>
          ))}
        </div>
        {errors.observed_result && (
          <p id="result-error" className="mt-1.5 text-sm font-medium text-red-700">
            {errors.observed_result}
          </p>
        )}
      </fieldset>

      <Field label="Short answer" hint="One sentence a shopper would read. Max 280 characters." error={errors.summary} required>
        {(props) => <textarea {...props} rows={2} maxLength={280} value={values.summary} onChange={set('summary')} className={inputClass} placeholder="Yes. With the divider in the widest slot, the body and 24-70 fit and the lid closes." />}
      </Field>

      <Field label="Conditions" hint="Anything that matters: lens hood, strap, divider position." error={errors.conditions} required>
        {(props) => <input {...props} value={values.conditions} onChange={set('conditions')} className={inputClass} placeholder="Hood reversed, strap tucked, center divider in widest slot" />}
      </Field>

      <div className="space-y-3">
        <CheckField name="confirmed_setup" checked={values.confirmed_setup} onChange={set('confirmed_setup')} error={errors.confirmed_setup}>
          I filmed exactly the setup above, and the model label is visible in the clip.
        </CheckField>
        <CheckField name="consent_to_publish" checked={values.consent_to_publish} onChange={set('consent_to_publish')} error={errors.consent_to_publish}>
          I agree the brand may publish this clip and my answer publicly.
        </CheckField>
      </div>

      <div aria-live="polite" className="space-y-2">
        {uploading && (
          <div>
            <label htmlFor="upload-progress" className="text-sm font-medium text-stone-700">
              Uploading clip…
            </label>
            <progress id="upload-progress" max={100} value={upload.progress ?? undefined} className="mt-1 h-2 w-full accent-teal-700" />
          </div>
        )}
        <ErrorAlert error={upload.error} />
        <ErrorAlert error={error} />
      </div>

      <Button type="submit" variant="primary" busy={uploading || running === 'submit'} className="w-full sm:w-auto">
        {uploading ? 'Uploading…' : running ? 'Submitting…' : 'Submit clip'}
      </Button>
    </form>
  )
}

function CheckField({ name, checked, onChange, error, children }) {
  const errorId = `${name}-error`
  return (
    <div>
      <label className="flex gap-2 text-sm text-stone-800">
        <input
          type="checkbox"
          name={name}
          checked={checked}
          onChange={onChange}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="mt-0.5 size-4 accent-teal-700"
        />
        <span>{children}</span>
      </label>
      {error && (
        <p id={errorId} className="mt-1 pl-6 text-sm font-medium text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}
