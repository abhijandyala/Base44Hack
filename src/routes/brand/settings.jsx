import { createFileRoute } from '@tanstack/react-router'
import Settings from '@/components/creatory/brand/Settings'

export const Route = createFileRoute('/brand/settings')({
  component: RouteComponent,
})

function RouteComponent() {
  return <Settings />
}
