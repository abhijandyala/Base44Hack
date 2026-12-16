// Public › Answer: the proof clip for one exact product setup, plus an honest lookup.
// Signed out. Shows only the published answer's public fields; a lookup returns
// the clip only for the exact tested variant ("untested" otherwise, never a
// neighbouring variant's video).
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CheckCircle2, HelpCircle, Search, ShieldQuestion, XCircle } from 'lucide-react'
import { useState } from 'react'
import { oasis } from '@/lib/creatory/oasisApi'
import { Logo } from '@/components/creatory/shell'
import { Button, Card, EmptyState, Pill, Skeleton, inputClass } from '@/components/creatory/ui'

const RESULT = {
  fit: { icon: CheckCircle2, tone: 'green', label: 'Yes, it fits' },
  does_not_fit: { icon: XCircle, tone: 'orange', label: 'No, it doesn’t fit' },
  inconclusive: { icon: HelpCircle, tone: 'neutral', label: 'Not conclusive' },
}

export default function AnswerPage({ slug }) {
  const q = useQuery({ queryKey: ['answer', slug], queryFn: () => oasis.publicAnswer(slug), retry: false })
  const a = q.data?.answer

  return (
    <div className="min-h-dvh bg-zinc-50">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <Logo />
          <Link to="/marketplace" className="text-sm text-neutral-500 hover:text-neutral-900">Marketplace</Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-5 px-4 py-6">
        {q.isLoading && <Skeleton className="h-96" />}
        {q.error && <EmptyState icon={ShieldQuestion} title="This answer isn’t available" description="It may have been withdrawn, or the link is wrong." />}
        {a && <Answer a={a} />}
        {a && <Lookup productKey={a.product_key} />}
      </main>
    </div>
  )
}

function Answer({ a }) {
  const r = RESULT[a.observed_result] ?? RESULT.inconclusive
  const Icon = r.icon
  return (
    <Card className="overflow-hidden">
      <div className="space-y-3 p-5">
        <p className="text-sm text-neutral-500">{a.display_name}</p>
        <h1 className="text-xl font-semibold">“{a.question}”</h1>
        <div className="flex items-center gap-2"><Icon className="size-5" /><Pill tone={r.tone}>{r.label}</Pill></div>
        <p>{a.summary}</p>
        <p className="text-sm text-neutral-600"><span className="font-medium">Tested setup:</span> {a.conditions}</p>
      </div>
      {a.video_url && <video src={a.video_url} controls playsInline className="aspect-[9/16] max-h-[70vh] w-full bg-black" />}
      {a.video_description && <p className="p-5 text-sm text-neutral-600"><span className="font-medium">What the video shows:</span> {a.video_description}</p>}
      <p className="px-5 pb-5 text-xs text-neutral-400">Filmed by a creator for this exact product and variant · published {new Date(a.published_at).toLocaleDateString('en-US', { timeZone: 'America/New_York' })}</p>
    </Card>
  )
}

function Lookup({ productKey }) {
  const [variant, setVariant] = useState('')
  const [question, setQuestion] = useState('')
  const [options, setOptions] = useState([])
  const look = useMutation({
    mutationFn: () => oasis.lookup({ product_key: productKey, question_text: question, ...(variant ? { variant_key: variant } : {}) }),
    onSuccess: (r) => { if (r.variant_options) setOptions(r.variant_options) },
  })
  const res = look.data
  return (
    <Card className="space-y-3 p-5">
      <h2 className="text-base font-semibold">Ask about your setup</h2>
      <div className="grid gap-2 sm:grid-cols-[180px_1fr_auto]">
        <select aria-label="Your variant" className={inputClass} value={variant} onChange={(e) => setVariant(e.target.value)}>
          <option value="">Which version?</option>
          {options.map((o) => <option key={o.variant_key} value={o.variant_key}>{o.display_name}</option>)}
          {!options.length && <option value="22l-standard-insert">22L, standard insert</option>}
          {!options.length && <option value="18l-compact-insert">18L, compact insert</option>}
        </select>
        <input aria-label="Your question" className={inputClass} placeholder="e.g. Will my camera fit with a 24-70 attached?" value={question} onChange={(e) => setQuestion(e.target.value)} />
        <Button leftIcon={Search} loading={look.isPending} disabled={!question.trim()} onClick={() => look.mutate()}>Check</Button>
      </div>
      {look.error && <p className="text-sm text-orange-600">{look.error.message}</p>}
      {res && res.status === 'matched' && (
        <div className="space-y-2 rounded-xl bg-green-50 p-3 text-sm">
          <p className="font-medium text-green-800">Tested: {RESULT[res.answer.observed_result]?.label ?? res.answer.observed_result}</p>
          <p>{res.answer.summary}</p>
          {res.answer.video_url && <video src={res.answer.video_url} controls playsInline className="aspect-[9/16] max-h-80 rounded-lg bg-black" />}
        </div>
      )}
      {res && res.status !== 'matched' && (
        <div className={`rounded-xl p-3 text-sm ${res.status === 'untested' ? 'bg-zinc-100' : 'bg-blue-50'}`}>
          <p className="font-medium">{res.status === 'untested' ? 'We haven’t tested this setup' : 'Tell us a bit more'}</p>
          <p className="text-neutral-600">{res.message}</p>
        </div>
      )}
    </Card>
  )
}
