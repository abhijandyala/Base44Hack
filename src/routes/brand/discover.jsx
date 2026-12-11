import { createFileRoute } from '@tanstack/react-router'
import Discover from '@/components/creatory/brand/Discover'

export const Route = createFileRoute('/brand/discover')({
  validateSearch: (s) => ({ q: typeof s.q === 'string' ? s.q : undefined }),
  component: RouteComponent,
})

function RouteComponent() {
  return <Discover />
}
