import { createFileRoute } from '@tanstack/react-router'
import BrandPostings from '@/components/creatory/brand/Postings'

export const Route = createFileRoute('/brand/postings/')({
  component: RouteComponent,
})

function RouteComponent() {
  return <BrandPostings />
}
