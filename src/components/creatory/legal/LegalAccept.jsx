// Accepting the legal DRAFTS (Phase 10 card 5): the card shown where acceptance is needed
// (adding money, applying with a video) and the one-time prompt after sign-in. Every link
// opens the document in a new tab so nothing in progress is lost. The server keeps the record
// (accept_terms) and refuses top-ups and uploads without it (terms_outdated).
import { useMutation } from '@tanstack/react-query'
import { useRouterState } from '@tanstack/react-router'
import { FileText } from 'lucide-react'
import { useState } from 'react'
import { api } from '@/lib/creatory/api'
import { useSession } from '@/lib/creatory/session'
import { cn } from '@/lib/utils'
import { acceptInput, LEGAL_DOCS, missingDocs, staleDocs } from '@/legal/legal'
import { Button, Modal } from '../ui'

const CARD = 'rounded-card border border-white/80 bg-white/90 p-6 shadow-sm'

export function LegalLinks({ documents, className }) {
  return (
    <div className={cn('flex flex-wrap gap-2', className)}>
      {documents.map((d) => (
        <a
          key={d}
          href={`/legal/${d}`}
          target="_blank"
          rel="noopener"
          className="inline-flex h-10 items-center gap-2 rounded-full border border-neutral-300/70 bg-white/70 px-4 text-[15px] font-medium text-neutral-900 hover:bg-white"
        >
          <FileText className="size-4" aria-hidden /> {LEGAL_DOCS[d].title}
        </a>
      ))}
    </div>
  )
}

// Saves the acceptance, then reloads get_me so every screen sees it.
export function useAcceptLegal() {
  const { user, refresh } = useSession()
  return useMutation({
    mutationFn: ({ documents, brand_id }) => api.acceptTerms(acceptInput(documents, brand_id)),
    onSuccess: () => refresh(user?.role),
  })
}

const reloadPage = () => window.location.reload()

// The site and the server disagree on a version: accepting can't work until the page reloads.
function ReloadNote({ nested, className }) {
  return (
    <div className={cn(nested ? 'rounded-inner bg-neutral-900/5 p-4' : CARD, 'space-y-4', className)}>
      <h2 className="text-lg font-semibold text-neutral-950">These terms were just updated. Reload the page to read the new version.</h2>
      <Button className="w-full" size="lg" onClick={reloadPage}>
        Reload
      </Button>
    </div>
  )
}

const listOf = (documents) => {
  const names = documents.map((d) => LEGAL_DOCS[d].title.toLowerCase())
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]
}

// Shown in place of an action until this login accepted what it needs. Renders nothing once
// everything is accepted (or for demo sessions), so callers can always place it.
// nested: inside another card (an inner surface rather than a card of its own).
export function LegalAcceptCard({ documents, brand_id, heading, nested = false, className }) {
  const { user } = useSession()
  const accept = useAcceptLegal()
  const missing = missingDocs(user, documents, { brand_id })
  if (missing.length === 0) return null
  if (staleDocs(user, missing).length) return <ReloadNote nested={nested} className={className} />
  return (
    <div className={cn(nested ? 'rounded-inner bg-neutral-900/5 p-4' : CARD, 'space-y-4', className)}>
      <h2 className="text-lg font-semibold text-neutral-950">{heading ?? `Accept the ${listOf(missing)}`}</h2>
      <LegalLinks documents={missing} />
      {accept.isError && <p className="rounded-inner bg-red-50 px-4 py-3 text-[15px] font-medium text-red-700">{accept.error?.message}</p>}
      <Button className="w-full" size="lg" loading={accept.isPending} onClick={() => accept.mutate({ documents: missing, brand_id })}>
        {`I accept the ${listOf(missing)}`}
      </Button>
    </div>
  )
}

// The one-time prompt: any signed-in (non-demo) login that hasn't accepted the current terms
// and privacy policy. Not on the legal pages themselves, so they stay readable.
export function TermsPrompt() {
  const { user, ready } = useSession()
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const accept = useAcceptLegal()
  const [later, setLater] = useState(false)
  const missing = ready ? missingDocs(user, ['terms', 'privacy']) : []
  const open = missing.length > 0 && !later && !pathname.startsWith('/legal')
  const stale = staleDocs(user, missing).length > 0
  if (stale) {
    return (
      <Modal
        open={open}
        onClose={() => setLater(true)}
        title="The terms were just updated: reload the page to read them"
        footer={
          <>
            <Button variant="outline" onClick={() => setLater(true)}>
              Not now
            </Button>
            <Button onClick={reloadPage}>Reload</Button>
          </>
        }
      />
    )
  }
  return (
    <Modal
      open={open}
      onClose={() => setLater(true)}
      title={`Accept the ${listOf(missing.length ? missing : ['terms', 'privacy'])}`}
      footer={
        <>
          <Button variant="outline" onClick={() => setLater(true)}>
            Not now
          </Button>
          <Button loading={accept.isPending} onClick={() => accept.mutate({ documents: missing })}>
            I accept
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <LegalLinks documents={missing} />
        {accept.isError && <p className="rounded-inner bg-red-50 px-4 py-3 text-[15px] font-medium text-red-700">{accept.error?.message}</p>}
      </div>
    </Modal>
  )
}
