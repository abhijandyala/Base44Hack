import { createFileRoute } from '@tanstack/react-router'
import InboxPage from '@/components/creatory/inbox/InboxPage'

export const Route = createFileRoute('/creator/inbox')({
  head: () => ({ meta: [{ title: 'Inbox · Creatory' }] }),
  component: InboxPage,
})
