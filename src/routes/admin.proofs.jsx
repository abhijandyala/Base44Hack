import { createFileRoute, redirect } from '@tanstack/react-router'

// Moved in Phase 10 card 1: ownership photos are the Ownership tab of /admin.
export const Route = createFileRoute('/admin/proofs')({
  beforeLoad: () => {
    throw redirect({ to: '/admin', search: { tab: 'ownership' }, replace: true })
  },
})
