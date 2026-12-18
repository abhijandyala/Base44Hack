// /invite?token=… — a teammate accepts a brand invite. Signed out → sign in first, then
// come back here. Accepting makes them a member of that brand and opens the brand dashboard.
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { api } from '@/lib/creatory/api'
import { useSession } from '@/lib/creatory/session'
import { Logo } from '../shell'
import { Button, Spinner } from '../ui'

export default function AcceptInvite() {
  const { token } = useSearch({ strict: false })
  const { user, ready, refresh, signInWithBase44, signOut } = useSession()
  const navigate = useNavigate()
  const [error, setError] = useState(null)
  const started = useRef(false)

  useEffect(() => {
    if (!ready || started.current) return
    if (!user) {
      started.current = true
      signInWithBase44('brand')
      return
    }
    if (user.method === 'demo') return
    started.current = true
    api
      .acceptBrandInvite({ token })
      .then(async () => {
        const next = await refresh('brand')
        navigate({ to: next?.onboarded ? '/brand' : '/join', search: next?.onboarded ? undefined : { side: 'brand' }, replace: true })
      })
      .catch(setError)
  }, [ready, user, token, refresh, navigate, signInWithBase44])

  return (
    <div className="creatory-bg flex min-h-screen flex-col text-neutral-900">
      <header className="flex h-[72px] items-center px-5 sm:px-8 lg:px-12">
        <Logo />
      </header>
      <main id="main" className="flex flex-1 flex-col justify-center gap-6 px-5 pb-24 sm:px-8 lg:px-12">
        {user?.method === 'demo' ? (
          <>
            <h1 className="text-[40px] font-medium leading-[1.08] tracking-tight text-neutral-950 sm:text-[56px]">Leave the demo to accept this invite</h1>
            <div>
              <Button variant="black" size="lg" onClick={() => signOut()}>
                Leave the demo
              </Button>
            </div>
          </>
        ) : error ? (
          <>
            <h1 className="text-[40px] font-medium leading-[1.08] tracking-tight text-neutral-950 sm:text-[56px]">{error.message}</h1>
            <div>
              <Button variant="black" size="lg" onClick={() => navigate({ to: '/' })}>
                Go to Creatory
              </Button>
            </div>
          </>
        ) : (
          <div className="grid place-items-center">
            <Spinner className="size-8 text-[#1269C1]" />
          </div>
        )}
      </main>
    </div>
  )
}
