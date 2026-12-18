import { toast } from 'sonner'
import { blockedText } from './report-block'

// An error toast; when the brand's wallet is short, it offers a way to add money. A refusal
// because one side blocked the other (Phase 10) says so in plain words.
export function errorToast(err, prefix = '') {
  const message = `${prefix}${blockedText(err) ?? err?.message ?? 'Something went wrong. Try again.'}`
  if (err?.reason === 'insufficient_funds') {
    return toast.error(message, { action: { label: 'Add money', onClick: () => window.location.assign('/brand/wallet') } })
  }
  return toast.error(message)
}
