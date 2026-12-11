import { createFileRoute } from '@tanstack/react-router'
import SignIn from '@/components/creatory/public/SignIn'

// Two ways in: earn as a creator, or hire creators as a brand.
export const Route = createFileRoute('/sign-in')({
  ssr: false,
  validateSearch: (s) => ({
    role: s.role === 'brand' || s.role === 'creator' ? s.role : undefined,
    // Same-origin path to return to after sign-in (checked again before use).
    redirect: typeof s.redirect === 'string' && s.redirect.startsWith('/') && !s.redirect.startsWith('//') ? s.redirect : undefined,
  }),
  head: () => ({ meta: [{ title: 'Sign in · Creatory' }] }),
  component: SignIn,
})
