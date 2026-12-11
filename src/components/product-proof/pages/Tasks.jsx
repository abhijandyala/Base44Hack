import { useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { rememberSlug, rememberTask } from '@/components/product-proof/AppShell'
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorAlert,
  Field,
  LoadingBlock,
  PageHeader,
  ResultBadge,
  SetupPanel,
  StatusBadge,
  formatCents,
  inputClass,
} from '@/components/product-proof/ui'
import { useAsyncData, useCopy, useOperation } from '@/lib/product-proof/hooks'
import { productProofApi, publicAnswerUrl } from '@/lib/productProofApi'

export default function Tasks() {
  const { taskId } = useParams({ strict: false })
  const workspace = useAsyncData(() => productProofApi.getWorkspace(), [])
  const { tasks = [], groups = [] } = workspace.data ?? {}

  return (
    <>
      <PageHeader title="Tasks" description="Filming tasks you approved, the clips contributors send back, and what is published." />
      <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <nav aria-label="Tasks">
          {!workspace.data && workspace.loading && <LoadingBlock />}
          <ErrorAlert error={workspace.error} onRetry={workspace.reload} />
          {workspace.data && tasks.length === 0 && (
            <EmptyState title="No tasks yet" action={<Link className="font-semibold text-teal-700 underline" to="/groups">Review a group</Link>}>
              Approve a group to create a filming task.
            </EmptyState>
          )}
          <ul className="space-y-2">
            {tasks.map((task) => {
              const group = groups.find((g) => g.id === task.group_id)
              return (
                <li key={task.id}>
                  <Link
                    to={`/tasks/${task.id}`}
                    aria-current={task.id === taskId ? 'page' : undefined}
                    className={`block rounded-lg border bg-white p-3 text-sm ${task.id === taskId ? 'border-teal-600 ring-1 ring-teal-600' : 'border-stone-200 hover:border-stone-300'}`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-stone-500">{task.id}</span>
                      <StatusBadge status={task.status} />
                    </span>
                    <span className="mt-1.5 line-clamp-2 block font-medium text-stone-900">{group?.representative_question ?? task.setup}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
        <div>
          {taskId ? (
            <TaskDetail key={taskId} taskId={taskId} onChanged={workspace.reload} />
          ) : (
            tasks.length > 0 && <EmptyState title="Pick a task">Select a task to see its brief and any submitted clip.</EmptyState>
          )}
        </div>
      </div>
    </>
  )
}

function TaskDetail({ taskId, onChanged }) {
  const detail = useAsyncData(() => productProofApi.getTask({ task_id: taskId }), [taskId])
  const [note, setNote] = useState('')
  const [notice, setNotice] = useState(null)
  const { run, running, error } = useOperation()
  const { copy, copied } = useCopy()

  if (!detail.data && detail.loading) return <LoadingBlock label="Loading task…" />
  if (!detail.data) {
    return detail.error?.code === 'not_found' ? (
      <EmptyState title="Task not found">{detail.error.message}</EmptyState>
    ) : (
      <ErrorAlert error={detail.error} onRetry={detail.reload} />
    )
  }

  const { task, evidence, answer } = detail.data
  const contributorUrl = `${window.location.origin}/contribute/${task.id}`
  const inconclusive = evidence?.observed_result === 'inconclusive'

  const act = async (action) => {
    const result = await run(action, (operation_id) =>
      productProofApi.reviewEvidence({ task_id: task.id, evidence_id: evidence.id, action, note: note || undefined, operation_id }),
    )
    if (!result.ok) return
    if (result.data.answer?.slug) rememberSlug(result.data.answer.slug)
    setNote('')
    setNotice(
      {
        request_revision: 'Revision requested. The contributor sees your note on their task page.',
        approve: 'Clip approved. Publish it when you’re ready.',
        publish: 'Published. Copy the public link below.',
        withdraw: 'Answer withdrawn. The public link now shows it as unavailable.',
      }[action],
    )
    await detail.reload()
    onChanged()
  }

  return (
    <Card as="article" aria-labelledby="task-heading" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="task-heading" className="text-xl font-bold">
          Task <span className="font-mono text-base text-stone-500">{task.id}</span>
        </h2>
        <div className="flex flex-wrap gap-2">
          <StatusBadge status={task.status} />
          {answer && <StatusBadge status={answer.status} />}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <SetupPanel setup={task.setup} />
        <div className="rounded-lg border border-stone-200 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Brief</p>
          <p className="mt-2 whitespace-pre-line text-sm text-stone-800">{task.brief}</p>
          <p className="mt-3 text-sm">
            <span className="font-semibold">{formatCents(task.demo_reward_cents)} demo reward</span>{' '}
            <span className="text-stone-500">(simulated, no real payment)</span>
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold">Contributor link:</span>
        <Link to={`/contribute/${task.id}`} onClick={() => rememberTask(task.id)} className="break-all font-mono text-xs text-teal-700 underline">
          {contributorUrl}
        </Link>
      </div>

      <section aria-labelledby="evidence-heading" className="space-y-4 border-t border-stone-200 pt-5">
        <h3 id="evidence-heading" className="font-semibold">
          Evidence {evidence && <span className="font-normal text-stone-500">· revision {evidence.revision}</span>}
        </h3>
        {!evidence ? (
          <p className="text-sm text-stone-600">No clip yet. Share the contributor link to get one.</p>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            <div>
              {evidence.video_url ? (
                <video src={evidence.video_url} controls playsInline preload="metadata" className="aspect-video w-full rounded-lg bg-black" aria-describedby="evidence-summary" />
              ) : (
                <div className="grid aspect-video place-items-center rounded-lg bg-stone-100 p-4 text-center text-sm text-stone-600">
                  The clip can’t be played here. It may still be processing.
                </div>
              )}
            </div>
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="font-semibold text-stone-700">Claimed result</dt>
                <dd className="mt-1">
                  <ResultBadge result={evidence.observed_result} />
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-stone-700">What they saw</dt>
                <dd id="evidence-summary" className="mt-1 text-stone-900">
                  {evidence.summary}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-stone-700">Conditions</dt>
                <dd className="mt-1 text-stone-900">{evidence.conditions}</dd>
              </div>
              <div>
                <dt className="font-semibold text-stone-700">Model confirmation</dt>
                <dd className="mt-1">
                  {evidence.confirmed_setup ? <Badge tone="success">Contributor confirmed this exact setup</Badge> : <Badge tone="danger">Not confirmed</Badge>}
                </dd>
              </div>
              {evidence.reviewer_note && (
                <div>
                  <dt className="font-semibold text-stone-700">Your last note</dt>
                  <dd className="mt-1 text-stone-900">{evidence.reviewer_note}</dd>
                </div>
              )}
            </dl>
          </div>
        )}
      </section>

      <div aria-live="polite" className="space-y-3">
        <ErrorAlert error={error} />
        {notice && !error && <Alert tone="success" title={notice} />}
      </div>

      {evidence && task.status === 'submitted' && (
        <section aria-labelledby="decision-heading" className="space-y-4 rounded-lg bg-stone-50 p-4">
          <h3 id="decision-heading" className="font-semibold">
            Your decision
          </h3>
          {inconclusive && (
            <Alert tone="warning" title="The contributor marked this inconclusive">
              Ask them to clarify before anything is published. A clear “does not fit” can be approved like a fit.
            </Alert>
          )}
          <Field label="Note to contributor" hint="Required when you ask for a revision." error={error?.field_errors?.note}>
            {(props) => (
              <textarea
                {...props}
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={inconclusive ? 'Please show the lid fully closed with the lens attached.' : ''}
                className={inputClass}
              />
            )}
          </Field>
          <div className="flex flex-wrap gap-2">
            {!inconclusive && (
              <Button variant="primary" onClick={() => act('approve')} busy={running === 'approve'} disabled={!!running}>
                Approve clip
              </Button>
            )}
            <Button variant={inconclusive ? 'primary' : 'secondary'} onClick={() => act('request_revision')} busy={running === 'request_revision'} disabled={!!running}>
              {inconclusive ? 'Ask for clarification' : 'Request revision'}
            </Button>
          </div>
        </section>
      )}

      {task.status === 'revision_requested' && (
        <Alert tone="info" title="Waiting for the contributor’s new clip">
          They can see your note: “{evidence?.reviewer_note}”
        </Alert>
      )}

      {task.status === 'evidence_approved' && (
        <section aria-labelledby="publish-heading" className="space-y-3 rounded-lg bg-stone-50 p-4">
          <h3 id="publish-heading" className="font-semibold">
            Public answer
          </h3>
          {answer?.status === 'published' ? (
            <>
              <p className="text-sm text-stone-700">Live for shoppers. Anyone with the link can watch it, signed in or not.</p>
              <div className="flex flex-wrap items-center gap-2">
                <a href={publicAnswerUrl(answer.slug)} target="_blank" rel="noreferrer" className="break-all font-mono text-xs text-teal-700 underline">
                  {publicAnswerUrl(answer.slug)}
                </a>
                <Button onClick={() => copy(publicAnswerUrl(answer.slug))}>{copied ? 'Copied' : 'Copy public URL'}</Button>
                <Button variant="danger" onClick={() => act('withdraw')} busy={running === 'withdraw'} disabled={!!running}>
                  Withdraw
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm text-stone-700">
                {answer?.status === 'withdrawn'
                  ? 'This answer was withdrawn. Shoppers see it as unavailable.'
                  : 'The approved clip isn’t public yet. Publishing creates a shareable answer page.'}
              </p>
              <Button variant="primary" onClick={() => act('publish')} busy={running === 'publish'} disabled={!!running}>
                {answer?.status === 'withdrawn' ? 'Publish again' : 'Publish answer'}
              </Button>
            </>
          )}
        </section>
      )}
    </Card>
  )
}
