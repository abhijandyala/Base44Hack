import { createFileRoute } from '@tanstack/react-router'
import CreatorProfile from '@/components/creatory/public/CreatorProfile'

export const Route = createFileRoute('/_public/creators/$creatorId')({
  validateSearch: (s) => (typeof s.posting === 'string' && /^[0-9a-f]{24}$/i.test(s.posting) ? { posting: s.posting } : {}),
  component: RouteComponent,
})

function RouteComponent() {
  return <CreatorProfile />
}
