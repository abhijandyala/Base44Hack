import { useEffect, useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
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
  SetupPanel,
  StatusBadge,
  inputClass,
} from '@/components/product-proof/ui'
import { rememberTask } from '@/components/product-proof/AppShell'
import { useAsyncData, useOperation } from '@/lib/product-proof/hooks'
import { productProofApi } from '@/lib/productProofApi'

const PRIORITY = { suggested: 0, reviewed: 1, task_approved: 2, resolved_existing: 3, rejected: 4 }

export default function GroupReview() {
  const { groupId } = useParams({ strict: false })
  const workspace = useAsyncData(() => productProofApi.getWorkspace(), [])

  if (!workspace.data && workspace.loading) return <LoadingBlock label="Loading groups…" />
  if (!workspace.data) {
    return (
      <>
        <PageHeader title="Group review" />
        <ErrorAlert error={workspace.error} onRetry={workspace.reload} />
      </>
    )
  }

  const { products, questions, groups, tasks } = workspace.data
  const sorted = [...groups].sort((a, b) => (PRIORITY[a.status] ?? 9) - (PRIORITY[b.status] ?? 9) || b.question_count - a.question_count)
  const active = sorted.find((g) => g.id === groupId) ?? sorted[0]

  if (groupId && !groups.some((g) => g.id === groupId)) {
    return (
      <>
        <PageHeader title="Group review" />
        <EmptyState title="We couldn’t find that group" action={<Link className="font-semibold text-teal-700 underline" to="/groups">See all groups</Link>}>
          It may have been redrafted. Open the latest groups instead.
        </EmptyState>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Group review"
        description="Check what the questions have in common, edit the Oasis draft, then approve one filming task."
      />
      {sorted.length === 0 ? (
        <EmptyState title="No groups to review" action={<Link className="font-semibold text-teal-700 underline" to="/questions">Go to Questions</Link>}>
          Import questions and click <strong>Draft with Oasis</strong> to get a suggested group.
        </EmptyState>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
          <GroupDetail
            key={active.id}
            group={active}
            product={products.find((p) => p.id === active.product_id)}
            questions={questions}
            task={tasks.find((t) => t.group_id === active.id)}
            onChanged={workspace.reload}
          />
          {sorted.length > 1 && (
            <nav aria-label="Other groups">
              <h2 className="mb-2 text-sm font-semibold text-stone-700">Other groups</h2>
              <ul className="space-y-2">
                {sorted
                  .filter((g) => g.id !== active.id)
                  .map((g) => (
                    <li key={g.id}>
                      <Link to={`/groups/${g.id}`} className="block rounded-lg border border-stone-200 bg-white p-3 text-sm hover:border-stone-300">
                        <span className="line-clamp-2 font-medium text-stone-900">{g.representative_question}</span>
                        <span className="mt-1.5 flex items-center gap-2 text-xs text-stone-600">
                          <StatusBadge status={g.status} /> {g.question_count} question{g.question_count === 1 ? '' : 's'}
                        </span>
                      </Link>
                    </li>
                  ))}
              </ul>
            </nav>
          )}
        </div>
      )}
    </>
  )
}

function requesterText(group) {
  const count = `${group.question_count} question${group.question_count === 1 ? '' : 's'}`
  if (!group.known_shopper_count) return count
  const unknown = group.unknown_identity_count ? `, ${group.unknown_identity_count} without a known shopper` : ''
  return `${count} from ${group.known_shopper_count} known shopper${group.known_shopper_count === 1 ? '' : 's'}${unknown}`
}

function GroupDetail({ group, product, questions, task, onChanged }) {
  const [brief, setBrief] = useState(group.brief ?? '')
  const [setup, setSetup] = useState(group.setup ?? '')
  const [note, setNote] = useState('')
  const [notice, setNotice] = useState(null)
  const [current, setCurrent] = useState(group)
  const [currentTask, setCurrentTask] = useState(task)
  const { run, running, error } = useOperation()

  useEffect(() => setCurrentTask(task), [task])

  const members = group.member_question_ids.map((id) => ({ id, question: questions.find((q) => q.id === id) }))
  const dirty = brief !== (current.brief ?? '') || setup !== (current.setup ?? '')

  const act = async (action) => {
    const result = await run(action, (operation_id) =>
      productProofApi.reviewGroup({ group_id: group.id, action, brief, setup, note: note || undefined, operation_id }),
    )
    if (!result.ok) return
    setCurrent(result.data.group)
    if (result.data.task) {
      setCurrentTask(result.data.task)
      rememberTask(result.data.task.id)
    }
    setNotice(
      {
        save: 'Draft saved.',
        reject: 'Group rejected. It won’t become a task.',
        use_existing_answer: 'Marked as answered by an existing answer.',
        approve_task: 'Task approved. Share the contributor link below.',
      }[action],
    )
    onChanged()
  }

  return (
    <Card as="article" aria-labelledby="group-heading" className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={current.status} />
        <Badge>{requesterText(current)}</Badge>
        <Badge tone="accent">
          Variant <span className="font-mono">{current.variant_key}</span>
        </Badge>
      </div>

      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Representative question</p>
        <h2 id="group-heading" className="mt-1 text-xl font-bold text-stone-900">
          “{current.representative_question}”
        </h2>
        {current.review_reason && (
          <p className="mt-2 text-sm text-stone-700">
            <span className="font-semibold">What these questions have in common: </span>
            {current.review_reason}
          </p>
        )}
      </div>

      <SetupPanel title="Exact product" displayName={product?.display_name} variantKey={current.variant_key} setup={product?.setup_notes} />

      <section aria-labelledby="sources-heading">
        <h3 id="sources-heading" className="text-sm font-semibold text-stone-800">
          Source questions ({members.length})
        </h3>
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">
          {members.map(({ id, question }) => (
            <li key={id} className="rounded-lg border border-stone-200 bg-stone-50 p-3 text-sm">
              {question ? (
                <>
                  <p className="text-stone-900">“{question.question_text}”</p>
                  <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-stone-600">
                    {question.is_demo ? <Badge tone="demo">Synthetic</Badge> : <Badge tone="accent">Sourced</Badge>}
                    {question.source}
                    {question.source_url && (
                      <a className="text-teal-700 underline" href={question.source_url} target="_blank" rel="noreferrer">
                        View source
                      </a>
                    )}
                  </p>
                </>
              ) : (
                <p className="text-stone-600">
                  Question <span className="font-mono">{id}</span> isn’t available to you.
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="brief-heading" className="space-y-4">
        <h3 id="brief-heading" className="text-sm font-semibold text-stone-800">
          Oasis draft (editable)
        </h3>
        <Field label="Filming instructions" hint="What the owner should show in 10 to 20 seconds." error={error?.field_errors?.brief}>
          {(props) => <textarea {...props} rows={6} value={brief} onChange={(e) => setBrief(e.target.value)} className={inputClass} />}
        </Field>
        <Field label="Exact setup to film" hint="Product, variant, gear and the physical adjustment." error={error?.field_errors?.setup}>
          {(props) => <textarea {...props} rows={3} value={setup} onChange={(e) => setSetup(e.target.value)} className={inputClass} />}
        </Field>
        <Field label="Review note (optional)">
          {(props) => <input {...props} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} />}
        </Field>
      </section>

      <div aria-live="polite" className="space-y-2">
        <ErrorAlert error={error} />
        {notice && !error && <Alert tone="success" title={notice} />}
        {currentTask && (
          <Alert
            tone="info"
            title={`Task ${currentTask.id} is ${currentTask.status === 'approved' ? 'waiting for a clip' : 'in progress'}`}
            action={
              <Link to={`/tasks/${currentTask.id}`} className="font-semibold text-teal-700 underline">
                Open task
              </Link>
            }
          >
            Contributor link: <span className="break-all font-mono text-xs">{`${window.location.origin}/contribute/${currentTask.id}`}</span>
          </Alert>
        )}
      </div>

      <div className="flex flex-wrap gap-2 border-t border-stone-200 pt-4">
        {!currentTask && (
          <Button variant="primary" onClick={() => act('approve_task')} busy={running === 'approve_task'} disabled={!!running}>
            Approve filming task
          </Button>
        )}
        <Button onClick={() => act('save')} busy={running === 'save'} disabled={!!running || !dirty}>
          Save draft
        </Button>
        <Button onClick={() => act('use_existing_answer')} busy={running === 'use_existing_answer'} disabled={!!running}>
          Use existing answer
        </Button>
        <Button variant="danger" onClick={() => act('reject')} busy={running === 'reject'} disabled={!!running}>
          Reject
        </Button>
      </div>
    </Card>
  )
}
