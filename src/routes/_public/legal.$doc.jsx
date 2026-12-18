import { createFileRoute, notFound } from '@tanstack/react-router'
import { LegalPage } from '@/components/creatory/legal/LegalPage'
import { LEGAL_DOCS, loadLegalText } from '@/legal/legal'

// /legal/terms, /legal/privacy, /legal/creator, /legal/brand: the DRAFTS for the lawyer
// (Phase 10 card 5), linked from the footers and from every acceptance prompt.
export const Route = createFileRoute('/_public/legal/$doc')({
  beforeLoad: ({ params }) => {
    if (!Object.hasOwn(LEGAL_DOCS, params.doc)) throw notFound()
  },
  loader: ({ params }) => loadLegalText(params.doc),
  head: ({ params }) => ({ meta: [{ title: `${LEGAL_DOCS[params.doc]?.title ?? 'Legal'} (draft) · Creatory` }, { name: 'robots', content: 'noindex' }] }),
  component: LegalRoute,
})

function LegalRoute() {
  const { doc } = Route.useParams()
  const text = Route.useLoaderData()
  return <LegalPage doc={doc} text={text} />
}
