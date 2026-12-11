import { createFileRoute } from '@tanstack/react-router'
import CreatorProfile from '@/components/creatory/public/CreatorProfile'

export const Route = createFileRoute('/_public/creators/$creatorId')({
  component: RouteComponent,
})

function RouteComponent() {
  return <CreatorProfile />
}
