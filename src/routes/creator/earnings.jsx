import { createFileRoute } from '@tanstack/react-router'
import CreatorEarnings from '@/components/creatory/creator/Earnings'

export const Route = createFileRoute('/creator/earnings')({
  component: RouteComponent,
})

function RouteComponent() {
  return <CreatorEarnings />
}
