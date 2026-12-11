import { createFileRoute } from '@tanstack/react-router'
import BrandHome from '@/components/creatory/brand/Home'

export const Route = createFileRoute('/brand/')({
  component: RouteComponent,
})

function RouteComponent() {
  return <BrandHome />
}
