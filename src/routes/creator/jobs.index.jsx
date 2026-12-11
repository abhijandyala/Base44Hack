import { createFileRoute } from '@tanstack/react-router'
import Jobs from '@/components/creatory/creator/Jobs'

export const Route = createFileRoute('/creator/jobs/')({
  component: RouteComponent,
})

function RouteComponent() {
  return <Jobs />
}
