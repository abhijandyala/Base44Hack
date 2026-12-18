import { createFileRoute } from '@tanstack/react-router'
import AcceptInvite from '@/components/creatory/join/AcceptInvite'

// Opened from a brand team invite email: /invite?token=…
export const Route = createFileRoute('/invite')({
  ssr: false,
  validateSearch: (s) => ({ token: typeof s.token === 'string' ? s.token : '' }),
  head: () => ({ meta: [{ title: 'Join your team · Creatory' }, { name: 'referrer', content: 'no-referrer' }] }),
  component: AcceptInvite,
})
