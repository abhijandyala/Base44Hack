import { Link } from '@tanstack/react-router'
import { rememberSlug } from '@/components/product-proof/AppShell'
import { Card, EmptyState, ErrorAlert, LoadingBlock, PageHeader, ResultBadge, StatusBadge } from '@/components/product-proof/ui'
import { useAsyncData } from '@/lib/product-proof/hooks'
import { productProofApi, publicAnswerUrl } from '@/lib/productProofApi'

export default function Answers() {
  const workspace = useAsyncData(() => productProofApi.getWorkspace(), [])
  const answers = workspace.data?.answers

  return (
    <>
      <PageHeader title="Published answers" description="Answer pages shoppers can open without signing in." />
      {!workspace.data && workspace.loading && <LoadingBlock />}
      <ErrorAlert error={workspace.error} onRetry={workspace.reload} />
      {workspace.data && !answers?.length && (
        <EmptyState title="Nothing published yet" action={<Link className="font-semibold text-teal-700 underline" to="/tasks">Go to Tasks</Link>}>
          Approve a clip on a task, then publish it to get a public answer page.
        </EmptyState>
      )}
      {answers?.length > 0 && (
        <Card>
          <ul className="divide-y divide-stone-200">
            {answers.map((answer) => (
              <li key={answer.slug} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{answer.display_name}</p>
                  <a
                    href={publicAnswerUrl(answer.slug)}
                    onClick={() => rememberSlug(answer.slug)}
                    target="_blank"
                    rel="noreferrer"
                    className="break-all font-mono text-xs text-teal-700 underline"
                  >
                    {publicAnswerUrl(answer.slug)}
                  </a>
                </div>
                <ResultBadge result={answer.observed_result} />
                <StatusBadge status={answer.status} />
                {answer.task_id && (
                  <Link to={`/tasks/${answer.task_id}`} className="text-sm font-semibold text-teal-700 underline">
                    Open task
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  )
}
