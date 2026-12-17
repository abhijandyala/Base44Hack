// The Emails setting (Phase 10 card 6 change 8), on brand Settings and the creator's own
// profile: one switch for the digest emails (update_me email_prefs.digests). Transactional
// emails (approvals, payouts, invites, alerts) can't be turned off, so they aren't listed.
import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api } from '@/lib/creatory/api'
import { digestLabel, emailPrefsFrom } from '@/lib/creatory/email-prefs'
import { useSession } from '@/lib/creatory/session'
import { cn } from '@/lib/utils'
import { Switch } from './ui'

export function EmailPrefsCard({ side, className }) {
  const { user, updateUser } = useSession()
  const prefs = emailPrefsFrom(user?.email_prefs)
  const save = useMutation({
    mutationFn: (digests) => api.updateMe({ email_prefs: { digests } }),
    onMutate: (digests) => {
      const before = prefs
      updateUser({ email_prefs: { ...before, digests } })
      return { before }
    },
    onSuccess: (out) => {
      if (out?.user?.email_prefs) updateUser({ email_prefs: emailPrefsFrom(out.user.email_prefs) })
      toast.success(out?.user?.email_prefs?.digests === false ? 'Those emails are off' : 'Those emails are on')
    },
    onError: (err, _digests, ctx) => {
      if (ctx?.before) updateUser({ email_prefs: ctx.before })
      toast.error(err.message)
    },
  })
  if (!user || user.method === 'demo') return null
  return (
    <section aria-label="Emails" className={cn('space-y-4 rounded-card border border-white/80 bg-white/90 p-6 shadow-sm', className)}>
      <h2 className="text-[20px] font-medium tracking-tight text-neutral-950">Emails</h2>
      <Switch
        checked={prefs.digests}
        onChange={(digests) => {
          if (!save.isPending) save.mutate(digests)
        }}
        label={<span className="flex-1">{digestLabel(side)}</span>}
        className="flex w-full justify-between gap-4 rounded-inner bg-neutral-50 p-4 text-[17px] font-medium text-neutral-950"
      />
    </section>
  )
}
