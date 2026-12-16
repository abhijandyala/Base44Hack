import { createFileRoute } from '@tanstack/react-router'
import BrandWallet from '@/components/creatory/brand/Wallet'

export const Route = createFileRoute('/brand/wallet')({
  component: RouteComponent,
})

function RouteComponent() {
  return <BrandWallet />
}
