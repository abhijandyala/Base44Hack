// Brand › Oasis: the live Oasis pipeline. Shopper questions → the Oasis Planner groups
// them and drafts a filming brief → the brand approves (here, or by answering the
// Planner) → the Oasis Producer commissions the creator → clip review → publish the
// public answer, which the Oasis Concierge announces. Talks to the backend directly
// (src/lib/creatory/oasisApi.js); staff functions need a Base44 sign-in.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bot, CheckCircle2, ExternalLink, FileVideo, ListChecks, MessageSquareText, RefreshCw, Sparkles, Upload, XCircle } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/lib/AuthContext'
import { oasis } from '@/lib/creatory/oasisApi'
import { AppPage } from '@/components/creatory/shell'
import { Button, Card, Drawer, EmptyState, ErrorState, Pill, Skeleton, inputClass } from '@/components/creatory/ui'

const GROUP_PILL = {
  suggested: { tone: 'blue', label: 'Suggested by Oasis' },
  reviewed: { tone: 'blue', label: 'Reviewed' },
  task_approved: { tone: 'green', label: 'Clip commissioned' },
  rejected: { tone: 'neutral', label: 'Rejected' },
  resolved_existing: { tone: 'neutral', label: 'Already answered' },
}
const OUTREACH_LABEL = {
  brand_approval: 'Planner asked the brand to approve filming',
  creator_commission: 'Producer commissioned the creator',
  creator_reminder: 'Producer reminded the creator',
  shopper_answer: 'Concierge told opted-in shoppers',
}
const OUTREACH_PILL = { pending: 'neutral', sent: 'blue', acknowledged: 'blue', replied: 'green', failed: 'orange' }
const TASK_LABEL = { approved: 'Waiting for clip', submitted: 'Clip submitted', revision_requested: 'Changes requested', evidence_approved: 'Clip approved' }

const errMsg = (e) => e?.message || 'Something went wrong. Try again.'
const ago = (iso) => {
  if (!iso) return ''
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000)
  return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)}m ago` : `${Math.round(s / 3600)}h ago`
}

export default function OasisStudio() {
  const auth = useAuth()
  const signedIn = !!auth?.isAuthenticated
  const qc = useQueryClient()
  const [productId, setProductId] = useState('')
  const [requestId, setRequestId] = useState(null)
  const [taskId, setTaskId] = useState(null)

  const ws = useQuery({ queryKey: ['oasis', 'workspace'], queryFn: () => oasis.workspace(), enabled: signedIn, refetchInterval: 20000 })
  const health = useQuery({ queryKey: ['oasis', 'health'], queryFn: () => oasis.health(), enabled: signedIn, staleTime: 60000 })
  const sync = useQuery({ queryKey: ['oasis', 'sync'], queryFn: () => oasis.sync(), enabled: signedIn && !!ws.data, refetchInterval: 15000 })
  useEffect(() => {
    if (sync.data?.applied?.length) qc.invalidateQueries({ queryKey: ['oasis', 'workspace'] })
  }, [sync.data, qc])

  const data = ws.data
  const products = data?.products ?? []
  const product = products.find((p) => p.id === productId) ?? products[0]
  useEffect(() => {
    if (!productId && products[0]) setProductId(products[0].id)
  }, [productId, products])
  const batches = data?.batches ?? []
  const questions = useMemo(() => (data?.questions ?? []).filter((q) => !product || q.product_id === product.id), [data, product])
  const groups = useMemo(() => (data?.groups ?? []).filter((g) => !product || g.product_id === product.id), [data, product])
  const tasks = data?.tasks ?? []
  const outreach = sync.data?.outreach ?? data?.outreach ?? []
  const refresh = () => qc.invalidateQueries({ queryKey: ['oasis'] })

  const importSample = useMutation({
    mutationFn: () => oasis.importSample(),
    onSuccess: (r) => { toast.success(`Imported ${r.accepted_count} questions (${r.duplicate_count} duplicates, ${r.rejected_count} rejected)`); refresh() },
    onError: (e) => toast.error(errMsg(e)),
  })

  // Draft with Oasis: start, then poll until the Planner's plan is applied.
  const start = useMutation({
    mutationFn: () => oasis.startPlan(product.id, batches[0].id),
    onSuccess: (r) => { setRequestId(r.request_id); if (r.status === 'failed') toast.error(r.error_message) },
    onError: (e) => toast.error(errMsg(e)),
  })
  const plan = useQuery({
    queryKey: ['oasis', 'plan', requestId],
    queryFn: () => oasis.planStatus(requestId),
    enabled: !!requestId,
    refetchInterval: (q) => (q.state.data?.status === 'pending' || !q.state.data ? 4000 : false),
  })
  useEffect(() => {
    const s = plan.data?.status
    if (s === 'succeeded') { toast.success(plan.data.groups?.length ? `Oasis drafted ${plan.data.groups.length} clip brief${plan.data.groups.length > 1 ? 's' : ''}` : plan.data.note || 'Oasis found nothing to film'); refresh() }
    if (s === 'failed') toast.error(plan.data.error_message)
  }, [plan.data?.status]) // eslint-disable-line react-hooks/exhaustive-deps

  const act = useMutation({
    mutationFn: ({ group, action }) => (action === 'ask' ? oasis.askBrand(group.id) : oasis.reviewGroup(group.id, action)),
    onSuccess: (_r, { action }) => { toast.success(action === 'ask' ? 'Oasis is asking the brand lead' : action === 'approve_task' ? 'Approved: the Oasis Producer is commissioning the creator' : 'Group updated'); refresh() },
    onError: (e) => toast.error(errMsg(e)),
  })

  if (!auth?.isLoadingAuth && !signedIn) {
    return (
      <AppPage title="Oasis" subtitle="Turn repeated shopper questions into proof clips, planned by Oasis.">
        <EmptyState icon={Bot} title="Sign in with your Base44 account" description="The Oasis pipeline uses your real brand workspace. Sign in to plan, approve and publish." action={<Button onClick={() => auth.navigateToLogin?.()}>Sign in</Button>} />
      </AppPage>
    )
  }
  if (ws.error) return <AppPage title="Oasis"><ErrorState error={ws.error} onRetry={() => ws.refetch()} /></AppPage>

  const planning = start.isPending || plan.data?.status === 'pending' || (requestId && !plan.data)
  const h = health.data

  return (
    <AppPage
      title="Oasis"
      subtitle="Shopper questions in, proof clips out: Oasis plans the buy, commissions the creator and tells shoppers."
      actions={<Button variant="secondary" leftIcon={RefreshCw} onClick={refresh}>Refresh</Button>}
    >
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <Card className="p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold">1. Shopper questions</h2>
                <p className="text-sm text-neutral-500">{questions.length} questions for this product across {batches.length} import{batches.length === 1 ? '' : 's'}.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select aria-label="Product" className={inputClass + ' h-10 w-auto rounded-full'} value={product?.id ?? ''} onChange={(e) => setProductId(e.target.value)}>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}
                </select>
                <Button variant="secondary" leftIcon={Upload} loading={importSample.isPending} onClick={() => importSample.mutate()}>Load sample questions</Button>
              </div>
            </div>
            {ws.isLoading ? <Skeleton className="mt-4 h-20 rounded-inner" /> : (
              <ul className="mt-4 max-h-56 space-y-1.5 overflow-y-auto">
                {questions.slice(0, 30).map((q) => (
                  <li key={q.id} className="rounded-inner bg-zinc-50 px-3 py-2 text-sm text-neutral-700">“{q.question_text}” <span className="text-xs text-neutral-400">· {q.source}{q.is_demo ? ' · synthetic' : ''}</span></li>
                ))}
                {!questions.length && <li className="text-sm text-neutral-500">No questions yet. Load the sample or import a CSV.</li>}
              </ul>
            )}
          </Card>

          <Card className="p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold">2. Draft with Oasis</h2>
                <p className="text-sm text-neutral-500">The Oasis Planner groups questions one short clip can answer and drafts the brief.</p>
              </div>
              <Button leftIcon={Sparkles} loading={planning} disabled={!product || !batches.length} onClick={() => start.mutate()}>
                {planning ? 'Oasis is planning…' : 'Draft with Oasis'}
              </Button>
            </div>
            {planning && <p className="mt-3 text-sm text-blue-600">{plan.data?.planner_thinking ? 'The Planner is working in the Creatory room…' : 'Request sent to the Oasis Planner…'}</p>}
            {plan.data?.status === 'failed' && <p className="mt-3 text-sm text-orange-600">{plan.data.error_message}</p>}
          </Card>

          <div className="space-y-4">
            <h2 className="flex items-center gap-2 text-base font-semibold"><ListChecks className="size-4" /> 3. Clip briefs</h2>
            {!groups.length && <EmptyState icon={Sparkles} title="No briefs yet" description="Draft with Oasis to turn the questions into filming briefs." />}
            {groups.map((g) => {
              const pill = GROUP_PILL[g.status] ?? { tone: 'neutral', label: g.status }
              const task = tasks.find((t) => t.group_id === g.id)
              const open = ['suggested', 'reviewed'].includes(g.status)
              return (
                <Card key={g.id} className="p-5 sm:p-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <Pill tone={pill.tone}>{pill.label}</Pill>
                    <Pill tone="neutral">{g.origin === 'oasis' ? 'Planned by Oasis' : 'Fixture'}</Pill>
                    {(g.flags ?? []).map((f) => <Pill key={f} tone="orange">{f.replaceAll('_', ' ')}</Pill>)}
                    <span className="ml-auto text-xs text-neutral-500">{g.question_count} questions · {g.known_shopper_count} shoppers{g.unknown_identity_count ? ` + ${g.unknown_identity_count} unknown` : ''}</span>
                  </div>
                  <p className="mt-3 font-medium">“{g.representative_question}”</p>
                  <dl className="mt-3 grid gap-2 text-sm">
                    <div><dt className="text-xs font-medium uppercase text-neutral-400">Brief</dt><dd>{g.brief}</dd></div>
                    {g.shot_outline && <div><dt className="text-xs font-medium uppercase text-neutral-400">Shot outline</dt><dd>{g.shot_outline}</dd></div>}
                    <div><dt className="text-xs font-medium uppercase text-neutral-400">Exact setup</dt><dd>{g.setup}</dd></div>
                  </dl>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {open && <Button leftIcon={CheckCircle2} loading={act.isPending && act.variables?.group?.id === g.id && act.variables?.action === 'approve_task'} disabled={act.isPending} onClick={() => act.mutate({ group: g, action: 'approve_task' })}>Approve & commission · $15</Button>}
                    {open && <Button variant="secondary" leftIcon={MessageSquareText} disabled={act.isPending} onClick={() => act.mutate({ group: g, action: 'ask' })}>Ask brand via Oasis</Button>}
                    {open && <Button variant="ghost" leftIcon={XCircle} disabled={act.isPending} onClick={() => act.mutate({ group: g, action: 'reject' })}>Reject</Button>}
                    {task && <Button variant="secondary" leftIcon={FileVideo} onClick={() => setTaskId(task.id)}>{TASK_LABEL[task.status] ?? task.status} · open</Button>}
                  </div>
                </Card>
              )
            })}
          </div>
        </div>

        <div className="space-y-4">
          <Card className="p-5 sm:p-6">
            <h2 className="flex items-center gap-2 text-base font-semibold"><Bot className="size-4" /> Oasis</h2>
            {health.isLoading ? <Skeleton className="mt-4 h-12 rounded-inner" /> : (
              <ul className="mt-4 space-y-1 text-sm">
                <li>{h?.org_ok && h?.room_ok ? '✅' : '⚠️'} Workspace {h?.workspace_name ? `“${h.workspace_name}”` : ''} · room {h?.room_name ?? '—'}</li>
                {['planner', 'producer', 'concierge'].map((r) => <li key={r}>{h?.[r]?.in_room ? '✅' : '⚠️'} {r.charAt(0).toUpperCase() + r.slice(1)}</li>)}
                <li className="text-neutral-500">Channel: {h?.imessage_connected ? 'iMessage' : 'Oasis room (iMessage not connected)'}</li>
              </ul>
            )}
          </Card>
          <Card className="p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Oasis activity</h2>
              {sync.isFetching && <span className="text-xs text-neutral-400">syncing…</span>}
            </div>
            <ul className="mt-4 space-y-3">
              {!outreach.length && <li className="text-sm text-neutral-500">Approvals, commissions and shopper notes from Oasis show up here.</li>}
              {outreach.slice(0, 12).map((o) => (
                <li key={o.id} className="rounded-inner border border-zinc-100 p-3 text-sm">
                  <div className="flex items-center gap-2">
                    <Pill tone={OUTREACH_PILL[o.status] ?? 'neutral'}>{o.status}</Pill>
                    <span className="text-xs text-neutral-400">{o.channel !== 'unknown' ? `via ${o.channel}` : ''} · {ago(o.replied_at || o.acknowledged_at || o.sent_at || o.created_date)}</span>
                  </div>
                  <p className="mt-1.5 font-medium">{OUTREACH_LABEL[o.kind] ?? o.kind}</p>
                  {o.last_reply && <p className="mt-1 text-neutral-600">“{o.last_reply}”</p>}
                  {o.action_result && <p className="mt-1 text-xs text-green-700">{o.action_result.startsWith('task_approved') ? 'Brand said YES: clip commissioned' : o.action_result === 'rejected' ? 'Brand said NO: brief rejected' : o.action_result}</p>}
                  {o.answered !== null && o.answered !== undefined && <p className="mt-1 text-xs">Shopper says it {o.answered ? 'answered' : 'did not answer'} their question</p>}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
      <TaskDrawer taskId={taskId} onClose={() => setTaskId(null)} onChanged={refresh} />
    </AppPage>
  )
}

function TaskDrawer({ taskId, onClose, onChanged }) {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['oasis', 'task', taskId], queryFn: () => oasis.getTask(taskId), enabled: !!taskId })
  const [file, setFile] = useState(null)
  const [result, setResult] = useState('fit')
  const [summary, setSummary] = useState('')
  const [conditions, setConditions] = useState('')
  const [consent, setConsent] = useState(false)
  const [note, setNote] = useState('')
  const [answer, setAnswer] = useState(null)
  const reload = () => { qc.invalidateQueries({ queryKey: ['oasis', 'task', taskId] }); onChanged() }

  const submit = useMutation({
    mutationFn: async () => {
      const { video_ref } = await oasis.uploadClip(taskId, file)
      return oasis.submitClip({ task_id: taskId, video_ref, observed_result: result, summary, conditions, confirmed_setup: true, consent_to_publish: consent })
    },
    onSuccess: () => { toast.success('Clip submitted for review'); setFile(null); reload() },
    onError: (e) => toast.error(errMsg(e)),
  })
  const review = useMutation({
    mutationFn: ({ evidence, action }) => oasis.reviewEvidence(taskId, evidence.id, action, action === 'request_revision' ? { note } : {}),
    onSuccess: (r, { action }) => {
      if (r.answer) setAnswer(r.answer)
      toast.success(action === 'publish' ? 'Published: the Oasis Concierge is telling opted-in shoppers' : action === 'approve' ? 'Clip approved' : 'Sent back for changes')
      reload()
    },
    onError: (e) => toast.error(errMsg(e)),
  })

  const d = q.data
  const task = d?.task
  const evidence = d?.evidence ?? []
  const latest = evidence[evidence.length - 1]
  const canUpload = task && ['approved', 'revision_requested'].includes(task.status)

  return (
    <Drawer open={!!taskId} onClose={onClose} title="Commissioned clip" width={460}>
      {q.isLoading && <Skeleton className="h-40 rounded-inner" />}
      {q.error && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      {task && (
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap gap-2">
            <Pill tone="blue">{TASK_LABEL[task.status] ?? task.status}</Pill>
            <Pill tone="neutral">${(task.reward_cents / 100).toFixed(0)} {task.reward_is_simulated ? '(simulated)' : ''}</Pill>
          </div>
          <p className="font-medium">{d.group?.representative_question}</p>
          <p className="text-neutral-600">{task.brief}</p>
          {evidence.map((e) => (
            <Card key={e.id} className="space-y-2 p-3">
              <div className="flex items-center gap-2"><Pill tone={e.status === 'approved' ? 'green' : e.status === 'revision_requested' ? 'orange' : 'blue'}>Revision {e.revision} · {e.status.replace('_', ' ')}</Pill><span className="text-xs">{e.observed_result.replaceAll('_', ' ')}</span></div>
              {e.playback_url && <video src={e.playback_url} controls playsInline className="aspect-[9/16] max-h-72 w-full rounded-inner bg-black" />}
              <p>{e.summary}</p>
              {e.reviewer_note && <p className="text-xs text-orange-700">Note: {e.reviewer_note}</p>}
            </Card>
          ))}
          {canUpload && (
            <Card className="space-y-2 p-3">
              <p className="font-medium">Upload the clip (MP4, 10–20 s)</p>
              <input type="file" accept="video/mp4" onChange={(ev) => setFile(ev.target.files?.[0] ?? null)} />
              <select className={inputClass + ' rounded-full'} value={result} onChange={(e) => setResult(e.target.value)} aria-label="Result">
                <option value="fit">It fits</option><option value="does_not_fit">It does not fit</option><option value="inconclusive">Inconclusive</option>
              </select>
              <input className={inputClass + ' rounded-full'} placeholder="What the clip shows" value={summary} onChange={(e) => setSummary(e.target.value)} />
              <input className={inputClass + ' rounded-full'} placeholder="Conditions (e.g. lens hood reversed)" value={conditions} onChange={(e) => setConditions(e.target.value)} />
              <label className="flex items-center gap-2"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> Filmed the exact setup and OK to publish</label>
              <Button leftIcon={Upload} loading={submit.isPending} disabled={!file || !summary.trim() || !conditions.trim() || !consent} onClick={() => submit.mutate()}>Submit clip</Button>
            </Card>
          )}
          {latest && latest.status === 'submitted' && (
            <div className="space-y-2">
              <div className="flex gap-2">
                <Button leftIcon={CheckCircle2} loading={review.isPending} onClick={() => review.mutate({ evidence: latest, action: 'approve' })}>Approve clip</Button>
              </div>
              <input className={inputClass + ' rounded-full'} placeholder="What should change?" value={note} onChange={(e) => setNote(e.target.value)} />
              <Button variant="secondary" disabled={!note.trim() || review.isPending} onClick={() => review.mutate({ evidence: latest, action: 'request_revision' })}>Request changes</Button>
            </div>
          )}
          {latest && latest.status === 'approved' && (
            <Button leftIcon={Sparkles} loading={review.isPending} onClick={() => review.mutate({ evidence: latest, action: 'publish' })}>Publish answer</Button>
          )}
          {(answer?.slug) && (
            <a href={`/answers/${answer.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-medium text-blue-600 hover:underline">
              Open the public answer <ExternalLink className="size-4" />
            </a>
          )}
        </div>
      )}
    </Drawer>
  )
}
