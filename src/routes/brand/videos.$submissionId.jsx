import { createFileRoute } from '@tanstack/react-router'
import VideoReview from '@/components/creatory/brand/VideoReview'

export const Route = createFileRoute('/brand/videos/$submissionId')({
  component: RouteComponent,
})

function RouteComponent() {
  return <VideoReview />
}
