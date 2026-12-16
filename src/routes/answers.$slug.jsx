import { createFileRoute } from '@tanstack/react-router'
import AnswerPage from '@/components/creatory/public/AnswerPage'
import AnswerView from '@/components/creatory/public/AnswerView'

// Public answer pages (signed out). A record id is a v1 owner answer (Phase 7);
// anything else is an Oasis proof clip's slug (Oasis is unchanged in v1).
export const Route = createFileRoute('/answers/$slug')({
  ssr: false,
  head: () => ({ meta: [{ title: 'Answer · Creatory' }] }),
  component: RouteComponent,
})

function RouteComponent() {
  const { slug } = Route.useParams()
  return /^[0-9a-f]{24}$/i.test(slug) ? <AnswerView answerId={slug} /> : <AnswerPage slug={slug} />
}
