import { createFileRoute } from '@tanstack/react-router'
import JoinPage from '@/components/creatory/join/JoinPage'

// Set up the brand or creator side of a real account (Phase 2, smallest version).
export const Route = createFileRoute('/join')({
  ssr: false,
  validateSearch: (s) => ({ side: s.side === 'brand' ? 'brand' : 'creator' }),
  head: () => ({ meta: [{ title: 'Set up · Creatory' }] }),
  component: JoinPage,
})
