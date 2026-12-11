import { createFileRoute } from '@tanstack/react-router'
import { RequireRole } from '@/components/creatory/shell'
import BrandOnboarding from '@/components/creatory/onboarding/BrandOnboarding'

// Full-screen flow (no sidebar).
export const Route = createFileRoute('/brand_/onboarding/')({
  ssr: false,
  component: RouteComponent,
})

function RouteComponent() {
  return (
    <RequireRole role="brand" requireOnboarded={false}>
      <BrandOnboarding />
    </RequireRole>
  )
}
