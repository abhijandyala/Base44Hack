import { createFileRoute } from '@tanstack/react-router'
import Marketplace from '@/components/creatory/public/Marketplace'

export const Route = createFileRoute('/creator/marketplace/')({
  validateSearch: (s) => ({ q: typeof s.q === 'string' ? s.q : undefined, category: typeof s.category === 'string' ? s.category : undefined }),
  component: RouteComponent,
})

function RouteComponent() {
  return <Marketplace embedded />
}
