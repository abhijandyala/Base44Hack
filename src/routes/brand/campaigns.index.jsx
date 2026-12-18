import { createFileRoute, redirect } from '@tanstack/react-router'

// Campaigns became Postings in Phase 3.
export const Route = createFileRoute('/brand/campaigns/')({
  beforeLoad: () => {
    throw redirect({ to: '/brand/postings', replace: true })
  },
})
