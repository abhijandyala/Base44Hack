import { createFileRoute } from '@tanstack/react-router'
import PostingBuilder from '@/components/creatory/brand/PostingBuilder'

export const Route = createFileRoute('/brand/postings/$postingId')({
  component: RouteComponent,
})

function RouteComponent() {
  return <PostingBuilder />
}
