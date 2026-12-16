import { createFileRoute } from '@tanstack/react-router'
import Questions from '@/components/creatory/brand/Questions'

export const Route = createFileRoute('/brand/questions')({
  component: RouteComponent,
})

function RouteComponent() {
  return <Questions />
}
