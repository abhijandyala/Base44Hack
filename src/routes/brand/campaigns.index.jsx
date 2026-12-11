import { createFileRoute } from '@tanstack/react-router'
import Campaigns from '@/components/creatory/brand/Campaigns'

export const Route = createFileRoute('/brand/campaigns/')({
  component: RouteComponent,
})

function RouteComponent() {
  return <Campaigns />
}
