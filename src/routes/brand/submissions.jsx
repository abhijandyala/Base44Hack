import { createFileRoute, redirect } from '@tanstack/react-router'

// Retired in Phase 6: the old campaign submissions page. Brands review videos on a posting now.
export const Route = createFileRoute('/brand/submissions')({
  beforeLoad: () => {
    throw redirect({ to: '/brand/postings', replace: true })
  },
})
