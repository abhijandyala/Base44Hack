import { Alert } from './ui'

export default function ImportResult({ result }) {
  if (!result) return null
  const { accepted_count, duplicate_count, rejected_count, row_errors = [] } = result
  return (
    <Alert tone={rejected_count ? 'warning' : 'success'} title="Import finished">
      <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
        {[
          ['Accepted', accepted_count],
          ['Duplicates', duplicate_count],
          ['Rejected', rejected_count],
        ].map(([label, value]) => (
          <div key={label} className="rounded-md bg-white/70 px-2 py-2">
            <dt className="text-xs font-medium text-stone-600">{label}</dt>
            <dd className="text-lg font-bold text-stone-900">{value}</dd>
          </div>
        ))}
      </dl>
      {row_errors.length > 0 && (
        <ul className="mt-3 space-y-1" aria-label="Row feedback">
          {row_errors.map((rowError, index) => (
            <li key={index} className="text-sm">
              <span className="font-semibold">Row {rowError.row}</span>
              {rowError.field && <span className="font-mono text-xs"> · {rowError.field}</span>}: {rowError.message}
            </li>
          ))}
        </ul>
      )}
    </Alert>
  )
}
