import { createFileRoute } from '@tanstack/react-router'
import { PublicShell } from '@/components/creatory/shell'

// The marketplace is the base view: open to everyone, signed in or not.
export const Route = createFileRoute('/_public')({
  ssr: false,
  component: PublicShell,
})
