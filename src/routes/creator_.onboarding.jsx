import { createFileRoute } from '@tanstack/react-router'
import { RequireRole } from '@/components/creatory/shell'
import CreatorOnboarding from '@/components/creatory/creator/CreatorOnboarding'

// Full-screen flow (no sidebar).
export const Route = createFileRoute('/creator_/onboarding')({
  ssr: false,
  component: RouteComponent,
})

function RouteComponent() {
  return (
    <RequireRole role="creator" requireOnboarded={false}>
      <CreatorOnboarding />
    </RequireRole>
  )
}
