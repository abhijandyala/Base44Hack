// /unsubscribe?token=… — opened from the unsubscribe link in a digest email (new shopper
// questions, new job matches). Works signed out: the signed token is the only proof
// (email_unsubscribe). Nothing changes until the button is pressed, so a mail scanner that
// opens the link turns nothing off.
import { useMutation } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { api } from '@/lib/creatory/api'
import { unsubscribeErrorText, unsubscribeTokenFrom } from '@/lib/creatory/email-prefs'
import { Logo } from '../shell'
import { Button } from '../ui'

const H1 = 'text-[40px] font-medium leading-[1.08] tracking-tight text-neutral-950 sm:text-[56px]'

export default function Unsubscribe() {
  const { token: raw } = useSearch({ strict: false })
  const token = unsubscribeTokenFrom(raw)
  const navigate = useNavigate()
  const stop = useMutation({ mutationFn: () => api.emailUnsubscribe({ token }) })
  const home = (
    <Button variant="black" size="lg" onClick={() => navigate({ to: '/' })}>
      Go to Creatory
    </Button>
  )

  return (
    <div className="creatory-bg flex min-h-screen flex-col text-neutral-900">
      <header className="flex h-[72px] items-center px-5 sm:px-8 lg:px-12">
        <Logo />
      </header>
      <main id="main" className="flex flex-1 flex-col justify-center gap-6 px-5 pb-24 sm:px-8 lg:px-12">
        {!token ? (
          <>
            <h1 className={H1}>{unsubscribeErrorText({ reason: 'link_invalid' })}</h1>
            <div>{home}</div>
          </>
        ) : stop.isSuccess ? (
          <>
            <h1 className={H1}>Done. Those emails are off.</h1>
            <div>{home}</div>
          </>
        ) : stop.isError ? (
          <>
            <h1 className={H1}>{unsubscribeErrorText(stop.error)}</h1>
            <div>{home}</div>
          </>
        ) : (
          <>
            <h1 className={H1}>Stop emails about new questions and job matches?</h1>
            <div>
              <Button variant="black" size="lg" loading={stop.isPending} onClick={() => stop.mutate()}>
                Stop these emails
              </Button>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
