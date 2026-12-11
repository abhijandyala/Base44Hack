import { createFileRoute } from '@tanstack/react-router'
import MessagesPage from '@/components/creatory/messages/MessagesPage'

export const Route = createFileRoute('/brand/messages')({
  validateSearch: (s) => ({ conversation: typeof s.conversation === 'string' ? s.conversation : undefined, creator: typeof s.creator === 'string' ? s.creator : undefined }),
  component: RouteComponent,
})

function RouteComponent() {
  return <MessagesPage role="brand" />
}
