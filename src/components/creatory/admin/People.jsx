// People tab: find a user by email or id (admin_list_queue queue people with q) and see
// their creator profiles, brand seats and brands. Suspend or unsuspend them
// (admin_set_user_status), hold a creator's payouts (admin_set_payout_hold) and approve a
// brand for real money (admin_set_brand_money, the pilot allowlist). Every change asks
// for a reason and says what will happen first.
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Ban, BadgeDollarSign, Hand, Search, UserCheck, UserRound } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/creatory/api'
import { brandMoneyConfirm, brandMoneyPayload, holdConfirm, holdPayload, holdsFailedText, REASON_MAX, userStatusConfirm, userStatusDone, userStatusPayload } from '@/lib/creatory/admin'
import { cn } from '@/lib/utils'
import { Avatar, Button, EmptyState, inputClass, Pill } from '../ui'
import { CARD, ConfirmModal, INNER, QueueList, useAdminQueue, useConfirm } from './shared'

export default function PeopleTab() {
  const [text, setText] = useState('')
  const [q, setQ] = useState('')
  const query = useAdminQueue('people', { q, enabled: !!q })
  return (
    <div className="space-y-4">
      <form
        className={cn(CARD, 'flex flex-wrap gap-3')}
        onSubmit={(e) => {
          e.preventDefault()
          setQ(text.trim())
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder="Email or user id" aria-label="Email or user id" className={cn(inputClass, 'flex-1 text-[16px]')} />
        <Button type="submit" leftIcon={Search} disabled={!text.trim()}>
          Find
        </Button>
      </form>
      {!q ? (
        <EmptyState icon={UserRound} title="Find someone by email or id" />
      ) : (
        <QueueList query={query} emptyIcon={UserRound} emptyTitle="No one found" className="xl:grid-cols-2">
          {(person) => <PersonCard key={person.user.id} person={person} />}
        </QueueList>
      )}
    </div>
  )
}

export function PersonCard({ person }) {
  const qc = useQueryClient()
  const { confirm, ask, close } = useConfirm()
  // Creator profiles whose payout hold failed while suspending (details.holds_failed): they
  // can still be paid, so the warning stays on the card until each one is held by hand.
  const [holdsFailed, setHoldsFailed] = useState([])
  const refresh = () => {
    close()
    qc.invalidateQueries({ queryKey: ['admin-queue'] })
    qc.invalidateQueries({ queryKey: ['admin-money'] })
  }
  const onSuccess = (message) => () => {
    toast.success(message)
    refresh()
  }
  const onError = (err) => toast.error(err.message)
  const status = useMutation({
    mutationFn: (p) => api.adminSetUserStatus(p),
    onSuccess: (out, p) => {
      const done = userStatusDone(person, p.status, out)
      setHoldsFailed(done.failed)
      if (done.tone === 'warning') toast.warning(done.message)
      else toast.success(done.message)
      refresh()
    },
    onError,
  })
  const hold = useMutation({
    mutationFn: (p) => api.adminSetPayoutHold(p),
    onSuccess: (_out, p) => {
      if (p.hold) setHoldsFailed((ids) => ids.filter((id) => id !== p.creator_id))
      toast.success('Payout hold saved')
      refresh()
    },
    onError,
  })
  const brandMoney = useMutation({ mutationFn: (p) => api.adminSetBrandMoney(p), onSuccess: onSuccess('Brand saved'), onError })
  const busy = status.isPending || hold.isPending || brandMoney.isPending

  // findPeople: { user, creator_profiles, memberships, brands }.
  const { user } = person
  const suspended = !!user.suspended
  const name = user.full_name || user.email || user.id
  const profiles = person.creator_profiles ?? []
  const seats = person.memberships ?? []
  const brands = person.brands ?? []

  return (
    <li className={cn(CARD, 'space-y-4')}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={name} size={44} />
          <div className="min-w-0">
            <p className="truncate text-[18px] font-medium text-neutral-950">{name}</p>
            {user.email && user.email !== name && <p className="truncate text-[16px] text-neutral-700">{user.email}</p>}
          </div>
          {suspended && <Pill tone="red" className="px-3 py-1 text-[15px]">Suspended</Pill>}
        </div>
        <Button
          variant={suspended ? 'outline' : 'danger'}
          leftIcon={suspended ? UserCheck : Ban}
          disabled={busy}
          onClick={() =>
            ask({
              title: suspended ? `Unsuspend ${name}?` : `Suspend ${name}?`,
              what: userStatusConfirm(person, suspended ? 'active' : 'suspended'),
              label: suspended ? 'Unsuspend' : 'Suspend',
              needsNote: true,
              run: (note) => status.mutate(userStatusPayload(user.id, suspended ? 'active' : 'suspended', note)),
            })
          }
        >
          {suspended ? 'Unsuspend' : 'Suspend'}
        </Button>
      </div>

      {holdsFailed.length > 0 && (
        <p role="alert" className={cn(INNER, 'bg-amber-50 text-[17px] font-medium text-amber-900')}>
          {holdsFailedText(person, holdsFailed)}
        </p>
      )}

      {profiles.length > 0 && (
        <ul className="space-y-3">
          {profiles.map((c) => {
            // A profile whose hold failed keeps its Hold payouts button, whatever it shows.
            const held = c.payout_status === 'on_hold' && !holdsFailed.includes(c.id)
            return (
              <li key={c.id} className={cn(INNER, 'flex flex-wrap items-center justify-between gap-3')}>
                <div className="flex min-w-0 flex-wrap items-center gap-3">
                  <p className="text-[17px] font-medium text-neutral-950">Creator {c.first_name ?? ''}</p>
                  <Pill tone={c.status === 'suspended' ? 'red' : 'neutral'} className="px-3 py-1 text-[15px] capitalize">{c.status ?? 'unknown'}</Pill>
                  {held && <Pill tone="orange" className="px-3 py-1 text-[15px]">Payouts held</Pill>}
                </div>
                <Button
                  variant={held ? 'outline' : 'danger'}
                  leftIcon={Hand}
                  disabled={busy}
                  onClick={() =>
                    ask({
                      title: held ? 'Release payouts?' : 'Hold payouts?',
                      what: holdConfirm(c.first_name, !held),
                      label: held ? 'Release' : 'Hold payouts',
                      needsNote: true,
                      noteMax: REASON_MAX,
                      run: (reason) => hold.mutate(holdPayload(c.id, !held, reason)),
                    })
                  }
                >
                  {held ? 'Release payouts' : 'Hold payouts'}
                </Button>
              </li>
            )
          })}
        </ul>
      )}

      {seats.length > 0 && (
        <ul className="space-y-3">
          {seats.map((s) => (
            <li key={s.id} className={cn(INNER, 'flex flex-wrap items-center gap-3')}>
              <p className="text-[17px] font-medium text-neutral-950">{s.brand_name ?? s.brand_id}</p>
              <Pill className="px-3 py-1 text-[15px] capitalize">{s.role}</Pill>
              <Pill tone={s.status === 'suspended' ? 'red' : 'neutral'} className="px-3 py-1 text-[15px] capitalize">{s.status}</Pill>
            </li>
          ))}
        </ul>
      )}

      {brands.length > 0 && (
        <ul className="space-y-3">
          {brands.map((b) => {
            const approved = !!b.money_approved
            return (
              <li key={b.id} className={cn(INNER, 'flex flex-wrap items-center justify-between gap-3')}>
                <div className="flex min-w-0 flex-wrap items-center gap-3">
                  <p className="text-[17px] font-medium text-neutral-950">{b.name ?? b.id}</p>
                  <Pill tone={b.status === 'suspended' ? 'red' : 'neutral'} className="px-3 py-1 text-[15px] capitalize">{b.status}</Pill>
                  {approved && <Pill tone="green" className="px-3 py-1 text-[15px]">Approved for money</Pill>}
                </div>
                <Button
                  variant={approved ? 'danger' : 'outline'}
                  leftIcon={BadgeDollarSign}
                  disabled={busy}
                  onClick={() =>
                    ask({
                      title: approved ? `Remove money approval for ${b.name ?? 'this brand'}?` : `Approve ${b.name ?? 'this brand'} for money?`,
                      what: brandMoneyConfirm(b, !approved),
                      label: approved ? 'Remove approval' : 'Approve',
                      needsNote: true,
                      run: (note) => brandMoney.mutate(brandMoneyPayload(b.id, !approved, note)),
                    })
                  }
                >
                  {approved ? 'Remove approval' : 'Approve for money'}
                </Button>
              </li>
            )
          })}
        </ul>
      )}

      <ConfirmModal confirm={confirm} onClose={close} loading={busy} />
    </li>
  )
}
