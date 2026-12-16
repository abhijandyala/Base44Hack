import { createFileRoute, redirect } from '@tanstack/react-router'

// Retired in Phase 6: the old campaign applicants page. Brands review videos on a posting now.
export const Route = createFileRoute('/brand/applicants')({
  beforeLoad: () => {
    throw redirect({ to: '/brand/postings', replace: true })
  },
})
