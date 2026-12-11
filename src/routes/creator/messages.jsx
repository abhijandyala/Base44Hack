import { createFileRoute } from '@tanstack/react-router'
import MessagesPage from '@/components/creatory/messages/MessagesPage'

export const Route = createFileRoute('/creator/messages')({
  validateSearch: (s) => ({ conversation: typeof s.conversation === 'string' ? s.conversation : undefined, brand: typeof s.brand === 'string' ? s.brand : undefined }),
  component: RouteComponent,
})

function RouteComponent() {
  return <MessagesPage role="creator" />
}
