import { createFileRoute } from '@tanstack/react-router'
import CreatorHome from '@/components/creatory/creator/Home'

export const Route = createFileRoute('/creator/')({
  component: RouteComponent,
})

function RouteComponent() {
  return <CreatorHome />
}
