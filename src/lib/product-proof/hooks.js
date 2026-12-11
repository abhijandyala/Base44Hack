import { useCallback, useEffect, useRef, useState } from 'react'
import { newOperationId, productProofApi } from '@/lib/productProofApi'

// Loads data and keeps the last good result visible while reloading or after an error.
export function useAsyncData(load, deps) {
  const [state, setState] = useState({ data: null, error: null, loading: true })
  const loadRef = useRef(load)
  loadRef.current = load

  const reload = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }))
    try {
      const data = await loadRef.current()
      setState({ data, error: null, loading: false })
      return data
    } catch (error) {
      setState((s) => ({ ...s, error, loading: false }))
      return null
    }
  }, [])

  useEffect(() => {
    reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return { ...state, reload, setData: (data) => setState((s) => ({ ...s, data })) }
}

// Runs one mutation at a time. Keeps the same operation_id until the operation succeeds
// or fails for a non-retryable reason, so a manual "Try again" never applies it twice.
export function useOperation() {
  const operationIdRef = useRef(null)
  const runningRef = useRef(false)
  const [running, setRunning] = useState(null)
  const [error, setError] = useState(null)

  const run = useCallback(async (label, fn) => {
    if (runningRef.current) return { ok: false }
    runningRef.current = true
    setRunning(label)
    setError(null)
    operationIdRef.current ??= newOperationId()
    try {
      const data = await fn(operationIdRef.current)
      operationIdRef.current = null
      return { ok: true, data }
    } catch (e) {
      if (!e.retryable) operationIdRef.current = null
      setError(e)
      return { ok: false, error: e }
    } finally {
      runningRef.current = false
      setRunning(null)
    }
  }, [])

  return { run, running, error, clearError: () => setError(null) }
}

const oasisKey = (productId, batchId) => `product_proof.oasis.${productId}.${batchId}`

// Tracks the latest Oasis request for a product + batch. The request ID is persisted so a
// refresh resumes status checks. Polling stops at a terminal status or when the page unmounts.
export function useOasisRequest(productId, batchId, { onSucceeded } = {}) {
  const [request, setRequest] = useState(null)
  const [startError, setStartError] = useState(null)
  const [starting, setStarting] = useState(false)
  const pendingOperationRef = useRef(null)
  const onSucceededRef = useRef(onSucceeded)
  onSucceededRef.current = onSucceeded

  useEffect(() => {
    setStartError(null)
    if (!productId || !batchId) return setRequest(null)
    try {
      setRequest(JSON.parse(localStorage.getItem(oasisKey(productId, batchId))) || null)
    } catch {
      setRequest(null)
    }
  }, [productId, batchId])

  const remember = useCallback(
    (next) => {
      setRequest(next)
      if (productId && batchId) localStorage.setItem(oasisKey(productId, batchId), JSON.stringify(next))
    },
    [productId, batchId],
  )

  const requestId = request?.request_id
  const status = request?.status

  useEffect(() => {
    if (!requestId || status !== 'pending') return
    let cancelled = false
    let timer
    const check = async () => {
      try {
        const result = await productProofApi.getOasisStatus({ request_id: requestId })
        if (cancelled) return
        remember({ request_id: result.request_id, status: result.status, error_message: result.error_message })
        if (result.status === 'succeeded') onSucceededRef.current?.(result)
        if (result.status === 'pending') timer = setTimeout(check, 1500)
      } catch (error) {
        if (cancelled) return
        if (error.code === 'not_found') remember({ request_id: requestId, status: 'failed', error_message: 'We lost track of that draft. Start a new one.' })
        else timer = setTimeout(check, 3000)
      }
    }
    timer = setTimeout(check, 800)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [requestId, status, remember])

  const start = useCallback(async () => {
    if (starting || status === 'pending') return
    setStarting(true)
    setStartError(null)
    // A new attempt after a failed draft gets a new operation ID and points at the failed request.
    pendingOperationRef.current ??= newOperationId()
    try {
      const result = await productProofApi.startOasis({
        product_id: productId,
        batch_id: batchId,
        operation_id: pendingOperationRef.current,
        retry_of_request_id: status === 'failed' ? requestId : undefined,
      })
      pendingOperationRef.current = null
      remember({ request_id: result.request_id, status: result.status })
    } catch (error) {
      if (!error.retryable) pendingOperationRef.current = null
      setStartError(error)
    } finally {
      setStarting(false)
    }
  }, [starting, status, productId, batchId, requestId, remember])

  return { request, start, starting, startError }
}

export function useCopy() {
  const [copied, setCopied] = useState(false)
  const copy = useCallback(async (text) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard blocked: the URL is always shown next to the button, so it can be copied by hand.
      setCopied(false)
    }
  }, [])
  return { copy, copied }
}
