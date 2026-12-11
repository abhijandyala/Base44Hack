import { createFileRoute } from '@tanstack/react-router'
import AnswerPage from '@/components/creatory/public/AnswerPage'

// Public answer page for one published proof clip (signed out).
export const Route = createFileRoute('/answers/$slug')({
  ssr: false,
  head: () => ({ meta: [{ title: 'Answer · Creatory' }] }),
  component: RouteComponent,
})

function RouteComponent() {
  const { slug } = Route.useParams()
  return <AnswerPage slug={slug} />
}
