import { createFileRoute } from '@tanstack/react-router'
import { RequireRole } from '@/components/creatory/shell'
import Launch from '@/components/creatory/onboarding/Launch'

// Full-screen flow (no sidebar).
export const Route = createFileRoute('/brand_/onboarding/launch')({
  ssr: false,
  validateSearch: (s) => ({ draft: typeof s.draft === 'string' ? s.draft : undefined }),
  component: RouteComponent,
})

function RouteComponent() {
  return (
    <RequireRole role="brand" requireOnboarded={false}>
      <Launch />
    </RequireRole>
  )
}
