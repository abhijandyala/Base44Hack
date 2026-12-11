import { useId, useState } from 'react'
import { useParams } from '@tanstack/react-router'
import { Alert, Button, ErrorAlert, Field, LoadingBlock, Spinner, inputClass } from '@/components/product-proof/ui'
import { useAsyncData, useOperation } from '@/lib/product-proof/hooks'
import { productProofApi } from '@/lib/productProofApi'

const HEADLINES = {
  fit: 'Yes, it fits.',
  does_not_fit: 'No, it doesn’t fit.',
  inconclusive: 'Not confirmed yet.',
}

const NOT_SURE = '__not_sure'
const OTHER = '__other'

// Signed-out, mobile-first page. Shows only the public answer view model.
export default function PublicAnswer() {
  const { slug } = useParams({ strict: false })
  const page = useAsyncData(() => productProofApi.getPublicAnswer({ slug }), [slug])

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-xl items-center gap-2 px-4 py-3 text-sm font-bold">
          <span aria-hidden="true" className="grid size-6 place-items-center rounded bg-teal-700 text-xs text-white">
            ▶
          </span>
          Product Proof
          <span className="font-normal text-stone-500">· Verified by a real owner</span>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-xl px-4 py-6">
        {!page.data && page.loading && <LoadingBlock label="Loading answer…" />}
        {!page.data && page.error && <Unavailable error={page.error} onRetry={page.reload} />}
        {page.data && <AnswerView answer={page.data.answer} />}
      </main>
    </div>
  )
}

function Unavailable({ error, onRetry }) {
  if (error.code === 'not_found') {
    return (
      <div className="rounded-xl border border-stone-200 bg-white p-6 text-center">
        <h1 className="text-xl font-bold">This answer isn’t available</h1>
        <p className="mt-2 text-sm text-stone-600">The brand may have withdrawn it, or the link is incomplete. Check the product page for the latest answers.</p>
      </div>
    )
  }
  return <ErrorAlert error={error} onRetry={onRetry} />
}

function AnswerBody({ answer, headingLevel = 1 }) {
  const descriptionId = useId()
  const Heading = `h${headingLevel}`
  return (
    <article className="space-y-5">
      <div>
        <p className="text-sm font-semibold text-teal-800">Answer for {answer.display_name}</p>
        <Heading className="mt-1 text-3xl font-bold tracking-tight">{HEADLINES[answer.observed_result] ?? answer.summary}</Heading>
        <p className="mt-2 text-lg text-stone-800">{answer.summary}</p>
      </div>

      <dl className="grid grid-cols-1 gap-3 rounded-xl border border-teal-200 bg-teal-50/60 p-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-teal-800">Exact model</dt>
          <dd className="mt-0.5 font-semibold">
            {answer.display_name} <span className="font-mono font-normal">({answer.variant_key})</span>
          </dd>
        </div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-teal-800">Tested with</dt>
          <dd className="mt-0.5">{answer.conditions}</dd>
        </div>
      </dl>

      {answer.video_url ? (
        <video
          src={answer.video_url}
          controls
          playsInline
          preload="metadata"
          aria-describedby={descriptionId}
          className="aspect-video w-full rounded-xl bg-black"
        />
      ) : (
        <div className="grid aspect-video place-items-center rounded-xl bg-stone-200 p-4 text-center text-sm text-stone-700">
          The video can’t be played right now. The description below covers what it shows.
        </div>
      )}
      <div>
        <h2 className="text-sm font-semibold text-stone-700">What the video shows</h2>
        <p id={descriptionId} className="mt-1 text-sm text-stone-800">
          {answer.video_description}
        </p>
      </div>
    </article>
  )
}

function AnswerView({ answer }) {
  return (
    <div className="space-y-8">
      <AnswerBody answer={answer} />
      <AskAboutSetup answer={answer} />
    </div>
  )
}

function AskAboutSetup({ answer }) {
  const [variantChoice, setVariantChoice] = useState(answer.variant_key)
  const [otherVariant, setOtherVariant] = useState('')
  const [question, setQuestion] = useState('')
  const [fieldError, setFieldError] = useState('')
  const [result, setResult] = useState(null)
  const { run, running, error } = useOperation()

  const variantKey = variantChoice === NOT_SURE ? undefined : variantChoice === OTHER ? otherVariant.trim().toLowerCase() || undefined : variantChoice

  const ask = async (event) => {
    event.preventDefault()
    if (!question.trim()) return setFieldError('Type your question.')
    setFieldError('')
    setResult(null)
    const response = await run('lookup', () =>
      productProofApi.lookupAnswer({ product_key: answer.product_key, variant_key: variantKey, question_text: question.trim() }),
    )
    if (!response.ok) return
    const data = response.data
    // Never show a clip unless it is for exactly the setup that was asked about.
    const exact = data.status === 'matched' && data.answer && data.answer.product_key === answer.product_key && data.answer.variant_key === variantKey
    setResult(exact ? data : data.status === 'matched' ? { status: 'untested', reason: 'We haven’t tested this setup.' } : data)
  }

  return (
    <section aria-labelledby="ask-heading" className="rounded-xl border border-stone-200 bg-white p-4">
      <h2 id="ask-heading" className="font-semibold">
        Have a different setup?
      </h2>
      <form onSubmit={ask} noValidate className="mt-3 space-y-3">
        <Field label="Version on your label">
          {(props) => (
            <select {...props} value={variantChoice} onChange={(e) => setVariantChoice(e.target.value)} className={inputClass}>
              <option value={answer.variant_key}>
                {answer.display_name} ({answer.variant_key})
              </option>
              <option value={OTHER}>A different version</option>
              <option value={NOT_SURE}>Not sure</option>
            </select>
          )}
        </Field>
        {variantChoice === OTHER && (
          <Field label="Which version?" hint="As printed on the model label, for example gen-1.">
            {(props) => <input {...props} value={otherVariant} onChange={(e) => setOtherVariant(e.target.value)} className={inputClass} />}
          </Field>
        )}
        <Field label="Your question" error={fieldError} required>
          {(props) => (
            <input {...props} value={question} onChange={(e) => setQuestion(e.target.value)} className={inputClass} placeholder="Will my camera fit with the lens attached?" />
          )}
        </Field>
        <Button type="submit" variant="primary" busy={running === 'lookup'} className="w-full">
          Check
        </Button>
      </form>

      <div aria-live="polite" className="mt-4 space-y-3">
        {running && (
          <p className="flex items-center gap-2 text-sm text-stone-600">
            <Spinner /> Checking tested answers…
          </p>
        )}
        <ErrorAlert error={error} />
        {result?.status === 'untested' && (
          <Alert tone="warning" title="We haven’t tested this setup">
            {result.reason && result.reason !== 'We haven’t tested this setup.' ? result.reason : 'No owner has filmed this exact setup yet, so we won’t guess.'}
          </Alert>
        )}
        {result?.status === 'needs_details' && <Alert tone="info" title="We need one more detail">{result.reason}</Alert>}
        {result?.status === 'matched' && (
          <div className="border-t border-stone-200 pt-4">
            <AnswerBody answer={result.answer} headingLevel={3} />
          </div>
        )}
      </div>
    </section>
  )
}
