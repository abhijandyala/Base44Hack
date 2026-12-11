import { createFileRoute } from '@tanstack/react-router'
import Submissions from '@/components/creatory/brand/Submissions'

export const Route = createFileRoute('/brand/submissions')({
  validateSearch: (s) => ({ campaign: typeof s.campaign === 'string' ? s.campaign : undefined }),
  component: RouteComponent,
})

function RouteComponent() {
  return <Submissions />
}
