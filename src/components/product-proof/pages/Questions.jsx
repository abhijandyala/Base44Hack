import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import CsvImport from '@/components/product-proof/CsvImport'
import ImportResult from '@/components/product-proof/ImportResult'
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
import { useAsyncData, useOasisRequest, useOperation } from '@/lib/product-proof/hooks'
import { productProofApi } from '@/lib/productProofApi'

export default function Questions() {
  const search = useSearch({ strict: false })
  const navigate = useNavigate()
  const workspace = useAsyncData(() => productProofApi.getWorkspace(), [])
  const [showCsv, setShowCsv] = useState(false)
  const [importResult, setImportResult] = useState(null)
  const sample = useOperation()

  const { products = [], batches = [], questions = [], groups = [] } = workspace.data ?? {}
  const productId = search.product || products[0]?.id || ''
  const batchId = search.batch || batches.at(-1)?.id || ''
  const product = products.find((p) => p.id === productId)
  const batch = batches.find((b) => b.id === batchId)

  const select = (next) => navigate({ to: '/questions', search: (prev) => ({ ...prev, ...next }), replace: true })

  const batchQuestions = useMemo(
    () => questions.filter((q) => q.product_id === productId && q.batch_id === batchId),
    [questions, productId, batchId],
  )
  const batchGroups = groups.filter((g) => g.product_id === productId && g.batch_id === batchId)

  const oasis = useOasisRequest(productId, batchId, { onSucceeded: () => workspace.reload() })

  const afterImport = async (result) => {
    setImportResult(result)
    setShowCsv(false)
    await workspace.reload()
    select({ batch: result.batch.id })
  }

  const loadSample = async () => {
    const result = await sample.run('sample', (operation_id) => productProofApi.importQuestions({ mode: 'sample', operation_id }))
    if (result.ok) afterImport(result.data)
  }

  // Keep the URL in sync with the default selection so a reload lands on the same view.
  useEffect(() => {
    if (workspace.data && productId && (!search.product || (batchId && !search.batch))) {
      select({ product: productId, ...(batchId ? { batch: batchId } : {}) })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace.data, productId, batchId])

  if (!workspace.data && workspace.loading) return <LoadingBlock label="Loading your questions…" />
  if (!workspace.data) {
    return (
      <>
        <PageHeader title="Questions" />
        <ErrorAlert error={workspace.error} onRetry={workspace.reload} />
      </>
    )
  }

  const importActions = (
    <>
      <Button variant={batches.length ? 'secondary' : 'primary'} onClick={loadSample} busy={sample.running === 'sample'}>
        Load sample batch
      </Button>
      <Button onClick={() => setShowCsv(true)} disabled={showCsv}>
        Import CSV
      </Button>
    </>
  )

  return (
    <>
      <PageHeader
        title="Questions"
        description="Collect the buying questions shoppers keep asking. Oasis groups them into one short video brief for an exact product setup."
        actions={batches.length > 0 && importActions}
      />

      <div className="space-y-4">
        <ErrorAlert error={workspace.error} onRetry={workspace.reload} retryLabel="Reload" />
        <ErrorAlert error={sample.error} onRetry={loadSample} />
        <ImportResult result={importResult} />
        {showCsv && <CsvImport onImported={afterImport} onCancel={() => setShowCsv(false)} />}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Card>
            <Field label="Product variant" hint="Pick the exact version shoppers are asking about.">
              {(props) => (
                <select {...props} value={productId} onChange={(e) => select({ product: e.target.value })} className={inputClass}>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.display_name} · {p.variant_key}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            {product && <SetupPanel className="mt-4" displayName={product.display_name} variantKey={product.variant_key} setup={product.setup_notes} />}
          </Card>

          <Card aria-labelledby="batches-heading">
            <h2 id="batches-heading" className="font-semibold">
              Source batches
            </h2>
            {batches.length === 0 ? (
              <p className="mt-2 text-sm text-stone-600">No batches yet.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {[...batches].reverse().map((b) => (
                  <li key={b.id}>
                    <button
                      type="button"
                      onClick={() => select({ batch: b.id })}
                      aria-pressed={b.id === batchId}
                      className={`w-full rounded-lg border p-3 text-left text-sm transition ${b.id === batchId ? 'border-teal-600 bg-teal-50/50 ring-1 ring-teal-600' : 'border-stone-200 hover:border-stone-300'}`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-stone-900">{b.source_name}</span>
                        {b.is_demo ? <Badge tone="demo">Synthetic</Badge> : <Badge tone="accent">Sourced</Badge>}
                      </span>
                      <span className="mt-1 block text-xs text-stone-600">
                        {b.accepted_count} accepted · {b.duplicate_count} duplicate · {b.rejected_count} rejected
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          {batches.length === 0 ? (
            <EmptyState title="No questions yet" action={importActions}>
              Load the sample batch to see the full flow with synthetic questions, or import a CSV of real questions from support,
              chat or product Q&amp;A.
            </EmptyState>
          ) : (
            <>
              <OasisPanel
                oasis={oasis}
                disabled={batchQuestions.length === 0}
                product={product}
                batch={batch}
                questionCount={batchQuestions.length}
              />
              <GroupList groups={batchGroups} />
              <QuestionList questions={batchQuestions} batch={batch} />
            </>
          )}
        </div>
      </div>
    </>
  )
}

function OasisPanel({ oasis, disabled, product, batch, questionCount }) {
  const { request, start, starting, startError } = oasis
  const pending = request?.status === 'pending'
  return (
    <Card aria-labelledby="oasis-heading">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="oasis-heading" className="font-semibold">
            Draft a video brief
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            Oasis reads the {questionCount} question{questionCount === 1 ? '' : 's'} for {product?.display_name ?? 'this product'} in{' '}
            {batch?.source_name ?? 'this batch'} and proposes one group with filming instructions.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {request && <StatusBadge status={request.status} />}
          <Button variant="primary" onClick={start} busy={starting || pending} disabled={disabled}>
            {pending ? 'Drafting with Oasis' : request?.status === 'succeeded' ? 'Draft again with Oasis' : 'Draft with Oasis'}
          </Button>
        </div>
      </div>
      <div aria-live="polite" className="mt-3 space-y-2 empty:hidden">
        {disabled && <p className="text-sm text-stone-600">This batch has no accepted questions for this variant. Pick another variant or batch.</p>}
        {pending && <p className="text-sm text-stone-600">Oasis is working. You can keep using the page; the status updates here.</p>}
        {request?.status === 'failed' && (
          <Alert
            tone="error"
            title="The Oasis draft failed"
            action={
              <Button onClick={start} busy={starting}>
                Retry draft
              </Button>
            }
          >
            {request.error_message || 'Try again. Any groups already drafted stay below.'}
          </Alert>
        )}
        <ErrorAlert error={startError} onRetry={start} />
      </div>
    </Card>
  )
}

function GroupList({ groups }) {
  if (groups.length === 0) return null
  return (
    <Card aria-labelledby="groups-heading">
      <h2 id="groups-heading" className="font-semibold">
        Drafted groups
      </h2>
      <ul className="mt-3 divide-y divide-stone-200">
        {groups.map((g) => (
          <li key={g.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium text-stone-900">{g.representative_question}</p>
              <p className="mt-0.5 text-sm text-stone-600">
                {g.question_count} question{g.question_count === 1 ? '' : 's'} · variant <span className="font-mono">{g.variant_key}</span>
              </p>
            </div>
            <StatusBadge status={g.status} />
            <Link to={`/groups/${g.id}`} className="text-sm font-semibold text-teal-700 underline-offset-2 hover:underline">
              Review group
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function QuestionList({ questions, batch }) {
  return (
    <Card aria-labelledby="questions-heading">
      <h2 id="questions-heading" className="font-semibold">
        Questions in this batch <span className="font-normal text-stone-500">({questions.length})</span>
      </h2>
      {batch?.is_demo && (
        <p className="mt-1 text-sm text-violet-800">These are synthetic sample questions for the demo, not real shopper data.</p>
      )}
      {questions.length === 0 ? (
        <p className="mt-3 text-sm text-stone-600">No questions for this variant in this batch.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {questions.map((q) => (
            <li key={q.id} className="rounded-lg border border-stone-200 p-3">
              <p className="text-sm text-stone-900">“{q.question_text}”</p>
              <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-stone-600">
                {q.is_demo ? <Badge tone="demo">Synthetic</Badge> : <Badge tone="accent">Sourced</Badge>}
                <span>{q.source}</span>
                {q.source_url && (
                  <a href={q.source_url} target="_blank" rel="noreferrer" className="text-teal-700 underline">
                    View source
                  </a>
                )}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
