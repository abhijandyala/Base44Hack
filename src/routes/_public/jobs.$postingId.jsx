import { createFileRoute } from '@tanstack/react-router'
import { JobPage } from '@/components/creatory/public/Jobs'

export const Route = createFileRoute('/_public/jobs/$postingId')({
  component: JobPage,
})
