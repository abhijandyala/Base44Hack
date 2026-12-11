import { createFileRoute } from '@tanstack/react-router'
import Applicants from '@/components/creatory/brand/Applicants'

export const Route = createFileRoute('/brand/applicants')({
  validateSearch: (s) => ({ campaign: typeof s.campaign === 'string' ? s.campaign : undefined }),
  component: RouteComponent,
})

function RouteComponent() {
  return <Applicants />
}
