import { createFileRoute } from '@tanstack/react-router'
import Jobs from '@/components/creatory/public/Jobs'

export const Route = createFileRoute('/creator/marketplace/')({
  validateSearch: (s) => ({
    q: typeof s.q === 'string' ? s.q : undefined,
    category: typeof s.category === 'string' ? s.category : undefined,
    mine: s.mine === true || s.mine === 'true' ? true : undefined,
  }),
  component: RouteComponent,
})

function RouteComponent() {
  return <Jobs creator />
}
