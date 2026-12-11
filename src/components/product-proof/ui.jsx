import { useId } from 'react'
import { useAuth } from '@/lib/AuthContext'

const cx = (...classes) => classes.filter(Boolean).join(' ')

const BUTTON_STYLES = {
  primary: 'bg-teal-700 text-white hover:bg-teal-800 disabled:bg-teal-700/50',
  secondary: 'bg-white text-stone-800 ring-1 ring-inset ring-stone-300 hover:bg-stone-50 disabled:text-stone-400',
  danger: 'bg-white text-red-700 ring-1 ring-inset ring-red-300 hover:bg-red-50 disabled:text-red-300',
  ghost: 'text-stone-700 hover:bg-stone-100 disabled:text-stone-400',
}

export function Button({ variant = 'secondary', busy = false, className, children, disabled, ...props }) {
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={cx(
        'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition disabled:cursor-not-allowed',
        BUTTON_STYLES[variant],
        className,
      )}
    >
      {busy && <Spinner />}
      {children}
    </button>
  )
}

export function Spinner({ className }) {
  return (
    <span
      aria-hidden="true"
      className={cx('inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent', className)}
    />
  )
}

export function Card({ as: Tag = 'section', className, children, ...props }) {
  return (
    <Tag {...props} className={cx('rounded-xl border border-stone-200 bg-white p-5 shadow-sm', className)}>
      {children}
    </Tag>
  )
}

const BADGE_TONES = {
  neutral: 'bg-stone-100 text-stone-700',
  info: 'bg-sky-50 text-sky-800 ring-1 ring-inset ring-sky-200',
  success: 'bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200',
  warning: 'bg-amber-50 text-amber-900 ring-1 ring-inset ring-amber-200',
  danger: 'bg-red-50 text-red-800 ring-1 ring-inset ring-red-200',
  accent: 'bg-teal-50 text-teal-800 ring-1 ring-inset ring-teal-200',
  demo: 'bg-violet-50 text-violet-800 ring-1 ring-inset ring-violet-200',
}

export function Badge({ tone = 'neutral', className, children }) {
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold', BADGE_TONES[tone], className)}>
      {children}
    </span>
  )
}

const STATUS_LABELS = {
  // groups
  suggested: ['Suggested', 'info'],
  reviewed: ['Reviewed', 'neutral'],
  resolved_existing: ['Used existing answer', 'neutral'],
  rejected: ['Rejected', 'danger'],
  task_approved: ['Task approved', 'success'],
  // tasks
  approved: ['Waiting for clip', 'info'],
  submitted: ['Clip submitted', 'warning'],
  revision_requested: ['Revision requested', 'warning'],
  evidence_approved: ['Clip approved', 'success'],
  // answers
  published: ['Published', 'success'],
  withdrawn: ['Withdrawn', 'neutral'],
  // oasis
  pending: ['Drafting…', 'info'],
  succeeded: ['Draft ready', 'success'],
  failed: ['Draft failed', 'danger'],
}

export function StatusBadge({ status }) {
  const [label, tone] = STATUS_LABELS[status] ?? [status, 'neutral']
  return <Badge tone={tone}>{label}</Badge>
}

const RESULT_LABELS = { fit: ['Fits', 'success'], does_not_fit: ['Does not fit', 'danger'], inconclusive: ['Inconclusive', 'warning'] }

export function ResultBadge({ result }) {
  const [label, tone] = RESULT_LABELS[result] ?? [result, 'neutral']
  return <Badge tone={tone}>{label}</Badge>
}

export const resultLabel = (result) => RESULT_LABELS[result]?.[0] ?? result

const ALERT_TONES = {
  error: 'border-red-200 bg-red-50 text-red-900',
  warning: 'border-amber-200 bg-amber-50 text-amber-950',
  info: 'border-sky-200 bg-sky-50 text-sky-950',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-950',
}

export function Alert({ tone = 'info', title, children, action, className }) {
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cx('rounded-lg border p-4 text-sm', ALERT_TONES[tone], className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {title && <p className="font-semibold">{title}</p>}
          {children && <div className={title ? 'mt-1' : ''}>{children}</div>}
        </div>
        {action}
      </div>
    </div>
  )
}

export function ErrorAlert({ error, onRetry, retryLabel = 'Try again', className }) {
  const { navigateToLogin } = useAuth()
  if (!error) return null
  const action =
    error.code === 'unauthorized' ? (
      <Button onClick={navigateToLogin}>Sign in</Button>
    ) : (
      onRetry && <Button onClick={onRetry}>{retryLabel}</Button>
    )
  return <Alert tone="error" className={className} title={error.message} action={action} />
}

// Label, hint and error wired up with ids so screen readers announce them.
export function Field({ label, hint, error, required, children, className }) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined
  return (
    <div className={cx('space-y-1.5', className)}>
      <label htmlFor={id} className="block text-sm font-semibold text-stone-800">
        {label}
        {required && <span className="text-red-700"> *</span>}
      </label>
      {hint && (
        <p id={hintId} className="text-sm text-stone-600">
          {hint}
        </p>
      )}
      {children({ id, 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined, required })}
      {error && (
        <p id={errorId} className="text-sm font-medium text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}

export const inputClass =
  'block w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm placeholder:text-stone-400 aria-[invalid=true]:border-red-500 disabled:bg-stone-100'

export function PageHeader({ title, description, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-stone-900">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-stone-600">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function EmptyState({ title, children, action }) {
  return (
    <div className="rounded-xl border border-dashed border-stone-300 bg-white px-6 py-10 text-center">
      <h2 className="text-base font-semibold text-stone-900">{title}</h2>
      {children && <div className="mx-auto mt-2 max-w-md text-sm text-stone-600">{children}</div>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  )
}

export function LoadingBlock({ label = 'Loading…' }) {
  return (
    <div role="status" className="flex items-center gap-2 py-10 text-sm text-stone-600">
      <Spinner /> {label}
    </div>
  )
}

// The exact product setup, shown the same way on retailer, contributor and shopper surfaces.
export function SetupPanel({ title = 'Exact setup', displayName, variantKey, setup, className }) {
  return (
    <div className={cx('rounded-lg border border-teal-200 bg-teal-50/60 p-4', className)}>
      <p className="text-xs font-semibold uppercase tracking-wide text-teal-800">{title}</p>
      {displayName && <p className="mt-1 font-semibold text-stone-900">{displayName}</p>}
      {variantKey && (
        <p className="mt-0.5 text-sm text-stone-700">
          Variant: <span className="font-mono font-semibold">{variantKey}</span>
        </p>
      )}
      {setup && <p className="mt-2 whitespace-pre-line text-sm text-stone-800">{setup}</p>}
    </div>
  )
}

export const formatCents = (cents) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`
