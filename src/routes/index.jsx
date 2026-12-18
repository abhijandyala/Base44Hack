import { createFileRoute } from '@tanstack/react-router'
import Landing from '@/components/creatory/landing/Landing'

// The landing page. The marketplace lives at /marketplace.
export const Route = createFileRoute('/')({
  ssr: false,
  head: () => ({
    meta: [
      { title: 'Creatory: short videos for small brands, side income for creators' },
      { name: 'description', content: 'Brands pay everyday people for short phone videos of products they already own. No followers needed.' },
    ],
    links: [
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossOrigin: 'anonymous' },
      { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&display=swap' },
    ],
  }),
  component: Landing,
})
