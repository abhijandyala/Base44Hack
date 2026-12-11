import { createFileRoute } from '@tanstack/react-router'
import Profile from '@/components/creatory/creator/Profile'

export const Route = createFileRoute('/creator/profile')({
  component: RouteComponent,
})

function RouteComponent() {
  return <Profile />
}
