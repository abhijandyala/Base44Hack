import { createFileRoute } from '@tanstack/react-router'
import Jobs from '@/components/creatory/public/Jobs'

// Public job listings: real open postings (Phase 3). Creators still apply to the
// old campaigns from /creator/marketplace until Phase 5.
export const Route = createFileRoute('/_public/marketplace')({
  validateSearch: (s) => ({ q: typeof s.q === 'string' ? s.q : undefined, category: typeof s.category === 'string' ? s.category : undefined }),
  component: Jobs,
})
