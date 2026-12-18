// /join?side=brand|creator — setup for a real account.
// Brand (Phase 3): BrandSetup — website → confirm the basics → invite the team.
// Creator (Phase 4): CreatorSetup — what you own → a few details → photo.
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useEffect } from 'react'
import { homeFor, useSession } from '@/lib/creatory/session'
import { Logo, SideSwitcher } from '../shell'
import { Spinner } from '../ui'
import BrandSetup from './BrandSetup'
import CreatorSetup from './CreatorSetup'

export default function JoinPage() {
  const search = useSearch({ strict: false })
  const side = search.side === 'brand' ? 'brand' : 'creator'
  const { user, ready, refresh, signInWithBase44 } = useSession()
  const navigate = useNavigate()

  useEffect(() => {
    if (!ready) return
    if (!user) signInWithBase44(side)
    else if (user.method === 'demo') navigate({ to: homeFor(user), replace: true })
    else if (user.role === side && user.onboarded) navigate({ to: homeFor(user), replace: true })
  }, [ready, user, side, navigate, signInWithBase44])

  const done = async () => {
    const next = await refresh(side)
    navigate({ to: homeFor(next ?? user) })
  }

  if (!ready || !user || user.method === 'demo') {
    return (
      <div className="creatory-bg grid min-h-screen place-items-center">
        <Spinner className="size-6" />
      </div>
    )
  }

  return (
    <div className="creatory-bg flex min-h-screen flex-col text-neutral-900">
      <header className="flex h-[72px] items-center justify-between px-5 sm:px-8 lg:px-12">
        <Logo />
        <SideSwitcher />
      </header>
      <main id="main" className="flex flex-1 flex-col px-5 pb-16 pt-6 sm:px-8 lg:px-12">
        {side === 'brand' ? (
          <BrandSetup existing={user.brands?.find((b) => b.status === 'onboarding') ?? null} onDone={done} />
        ) : (
          <CreatorSetup user={user} onDone={done} />
        )}
      </main>
    </div>
  )
}
