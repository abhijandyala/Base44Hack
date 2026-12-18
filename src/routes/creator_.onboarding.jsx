import { createFileRoute, redirect } from '@tanstack/react-router'

// Creator onboarding lives at /join?side=creator (Phase 4). Old links land there.
export const Route = createFileRoute('/creator_/onboarding')({
  beforeLoad: () => {
    throw redirect({ to: '/join', search: { side: 'creator' }, replace: true })
  },
})
