import { createFileRoute } from '@tanstack/react-router'
import MyStuff from '@/components/creatory/creator/MyStuff'

const RECORD_ID = /^[a-f0-9]{24}$/

export const Route = createFileRoute('/creator/stuff')({
  // ?job=<posting id>: "I own this" on a job page opens the add form with its product.
  validateSearch: (s) => (typeof s.job === 'string' && RECORD_ID.test(s.job) ? { job: s.job } : {}),
  component: RouteComponent,
})

function RouteComponent() {
  const { job } = Route.useSearch()
  return <MyStuff job={job} />
}
