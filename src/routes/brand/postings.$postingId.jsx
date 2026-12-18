import { createFileRoute } from '@tanstack/react-router'
import PostingDetail from '@/components/creatory/brand/PostingDetail'

export const Route = createFileRoute('/brand/postings/$postingId')({
  component: RouteComponent,
})

function RouteComponent() {
  return <PostingDetail />
}
