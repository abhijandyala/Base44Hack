import { createFileRoute } from '@tanstack/react-router'
import AdminProofs from '@/components/creatory/admin/Proofs'

export const Route = createFileRoute('/admin/proofs')({
  ssr: false,
  component: AdminProofs,
})
