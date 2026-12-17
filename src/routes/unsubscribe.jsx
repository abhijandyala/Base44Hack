import { createFileRoute } from '@tanstack/react-router'
import Unsubscribe from '@/components/creatory/public/Unsubscribe'

// Opened from the unsubscribe link in a digest email: /unsubscribe?token=… (signed out is fine).
export const Route = createFileRoute('/unsubscribe')({
  ssr: false,
  validateSearch: (s) => ({ token: typeof s.token === 'string' ? s.token : '' }),
  head: () => ({
    meta: [
      { title: 'Email settings · Creatory' },
      { name: 'referrer', content: 'no-referrer' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: Unsubscribe,
})
