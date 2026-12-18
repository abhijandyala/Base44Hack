import { createFileRoute } from '@tanstack/react-router'
import Products from '@/components/creatory/brand/Products'

export const Route = createFileRoute('/brand/products')({
  component: RouteComponent,
})

function RouteComponent() {
  return <Products />
}
