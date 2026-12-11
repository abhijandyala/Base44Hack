import { useState } from 'react'
import { mapCsv } from '@/lib/product-proof/csv'
import { useOperation } from '@/lib/product-proof/hooks'
import { productProofApi } from '@/lib/productProofApi'
import { Alert, Button, ErrorAlert, Field, inputClass } from './ui'

export default function CsvImport({ onImported, onCancel }) {
  const [fileName, setFileName] = useState('')
  const [preview, setPreview] = useState(null)
  const [readError, setReadError] = useState('')
  const { run, running, error } = useOperation()

  const onFile = async (event) => {
    const file = event.target.files?.[0]
    setPreview(null)
    setReadError('')
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.csv')) return setReadError('Choose a .csv file.')
    setFileName(file.name)
    try {
      const parsed = mapCsv(await file.text())
      if (parsed.rows.length === 0) setReadError('The file has a header row but no questions.')
      setPreview(parsed)
    } catch {
      setReadError('We could not read that file. Save it as CSV (UTF-8) and try again.')
    }
  }

  const submit = async () => {
    const result = await run('import', (operation_id) =>
      productProofApi.importQuestions({ mode: 'csv', source_name: fileName, rows: preview.rows, operation_id }),
    )
    if (result.ok) onImported(result.data)
  }

  const canImport = preview && preview.missing.length === 0 && preview.rows.length > 0

  return (
    <div className="space-y-4 rounded-lg border border-stone-200 bg-stone-50 p-4">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold">Import CSV</h3>
        <Button variant="ghost" className="min-h-8 px-2" onClick={onCancel}>
          Close
        </Button>
      </div>
      <Field
        label="CSV file"
        hint="Required columns: product_key, question_text. Optional: variant_key, source, source_record_id, shopper_ref, asked_at, source_url."
        error={readError}
      >
        {(props) => <input {...props} type="file" accept=".csv,text/csv" onChange={onFile} className={inputClass} />}
      </Field>

      {preview && (
        <div className="space-y-3">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Column mapping</caption>
            <thead>
              <tr className="text-xs uppercase tracking-wide text-stone-500">
                <th className="py-1 font-semibold">Column</th>
                <th className="py-1 font-semibold">In file</th>
              </tr>
            </thead>
            <tbody>
              {preview.mapping.map((m) => (
                <tr key={m.name} className="border-t border-stone-200">
                  <td className="py-1 font-mono text-xs">
                    {m.name}
                    {m.required && <span className="text-red-700"> *</span>}
                  </td>
                  <td className="py-1">
                    {m.column !== -1 ? (
                      <span className="text-emerald-700">Found</span>
                    ) : m.required ? (
                      <span className="font-semibold text-red-700">Missing</span>
                    ) : (
                      <span className="text-stone-400">Not included</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {preview.ignored.length > 0 && (
            <p className="text-xs text-stone-600">Ignored columns: {preview.ignored.join(', ')}</p>
          )}
          {preview.missing.length > 0 ? (
            <Alert tone="error" title={`Add the missing column${preview.missing.length > 1 ? 's' : ''}: ${preview.missing.join(', ')}`} />
          ) : (
            <p className="text-sm text-stone-700">
              <strong>{preview.rows.length}</strong> row{preview.rows.length === 1 ? '' : 's'} ready. The server checks each row and reports
              duplicates and problems below.
            </p>
          )}
          <ErrorAlert error={error} onRetry={canImport ? submit : undefined} />
          <Button variant="primary" onClick={submit} busy={running === 'import'} disabled={!canImport}>
            Import {preview.rows.length} row{preview.rows.length === 1 ? '' : 's'}
          </Button>
        </div>
      )}
    </div>
  )
}
