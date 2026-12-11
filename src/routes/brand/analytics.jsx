import { createFileRoute } from '@tanstack/react-router'
import Analytics from '@/components/creatory/brand/Analytics'

export const Route = createFileRoute('/brand/analytics')({
  component: RouteComponent,
})

function RouteComponent() {
  return <Analytics />
}
