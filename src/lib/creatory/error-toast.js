import { toast } from 'sonner'

// An error toast; when the brand's wallet is short, it offers a way to add money.
export function errorToast(err, prefix = '') {
  const message = `${prefix}${err?.message ?? 'Something went wrong. Try again.'}`
  if (err?.reason === 'insufficient_funds') {
    return toast.error(message, { action: { label: 'Add money', onClick: () => window.location.assign('/brand/wallet') } })
  }
  return toast.error(message)
}
