import { createFileRoute } from '@tanstack/react-router'
import MyStuff from '@/components/creatory/creator/MyStuff'

export const Route = createFileRoute('/creator/stuff')({
  component: RouteComponent,
})

function RouteComponent() {
  return <MyStuff />
}
