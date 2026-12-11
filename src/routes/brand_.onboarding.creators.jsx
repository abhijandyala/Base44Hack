import { createFileRoute } from '@tanstack/react-router'
import { RequireRole } from '@/components/creatory/shell'
import CreatorDeck from '@/components/creatory/onboarding/CreatorDeck'

// Full-screen flow (no sidebar).
export const Route = createFileRoute('/brand_/onboarding/creators')({
  ssr: false,
  validateSearch: (s) => ({ draft: typeof s.draft === 'string' ? s.draft : undefined }),
  component: RouteComponent,
})

function RouteComponent() {
  return (
    <RequireRole role="brand" requireOnboarded={false}>
      <CreatorDeck />
    </RequireRole>
  )
}
