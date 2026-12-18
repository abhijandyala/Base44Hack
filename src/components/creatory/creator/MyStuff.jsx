// My stuff (Phase 4 card 2): the creator's owned items. Each can be linked to a
// Creatory product (search by name or paste a product link) so matching works,
// or kept as a typed item when the brand isn't on Creatory yet.
// UI rules: main text and visuals only; card rule (12/8/6, 16px gaps, p-6).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BadgeCheck, Camera, Clock, Link2, Package, Pencil, Plus, Search, ShieldQuestion, Trash2, X } from 'lucide-react'
import { useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/creatory/api'
import { useSession } from '@/lib/creatory/session'
import { cn } from '@/lib/utils'
import { AppPage } from '../shell'
import { Button, EmptyState, ErrorState, IconButton, inputClass, Modal, Skeleton, Spinner } from '../ui'

const KEY = ['owned-items']
const thisMonth = () => new Date().toISOString().slice(0, 7)
const monthLabel = (ym) => (ym ? new Date(`${ym}-01T12:00:00Z`).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : null)

export default function MyStuff({ job } = {}) {
  const { user } = useSession()
  const asDemo = user?.method === 'demo' && user.creator_id ? { creator_id: user.creator_id } : {}
  const list = useQuery({ queryKey: [...KEY, asDemo.creator_id ?? 'me'], queryFn: () => api.listOwnedItems(asDemo) })
  const [editing, setEditing] = useState(null) // null | 'new' | item
  const items = list.data?.items ?? []
  const navigate = useNavigate()
  // Came from "I own this" on a job: open the add form with that job's product.
  const fromJob = useQuery({ queryKey: ['public-posting', job], queryFn: () => api.getPublicPosting({ posting_id: job }), enabled: !!job })
  const jobProduct = fromJob.data?.posting?.product ?? fromJob.data?.product ?? null
  const preset = jobProduct?.id ? { ...jobProduct, brand: fromJob.data?.posting?.brand ?? fromJob.data?.brand ?? null, variants: [] } : null
  const opened = useRef(false)
  useEffect(() => {
    if (opened.current || !preset || !list.data) return
    opened.current = true
    if (!items.some((i) => i.product?.id === preset.id)) setEditing('new')
  }, [preset, list.data, items])
  const closeEditor = (added) => {
    setEditing(null)
    if (added === true && job) navigate({ to: '/creator/marketplace/$campaignId', params: { campaignId: job } })
  }

  return (
    <AppPage
      title="My stuff"
      actions={
        <Button variant="dark" leftIcon={Plus} onClick={() => setEditing('new')}>
          Add something
        </Button>
      }
    >
      {list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : list.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-32 rounded-card" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState icon={Package} title="Add the things you own" action={<Button leftIcon={Plus} onClick={() => setEditing('new')}>Add something</Button>} />
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {items.map((item) => (
            <ItemCard key={item.id} item={item} onEdit={() => setEditing(item)} />
          ))}
        </ul>
      )}
      <ItemEditor item={editing === 'new' ? null : editing} preset={editing === 'new' ? preset : null} open={!!editing} onClose={closeEditor} />
    </AppPage>
  )
}

function ItemCard({ item, onEdit }) {
  const [proving, setProving] = useState(false)
  const qc = useQueryClient()
  const { refresh } = useSession()
  const remove = useMutation({
    mutationFn: () => api.removeOwnedItem({ ownership_id: item.id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEY })
      refresh()
      toast.success(`Removed ${item.item_label}`)
    },
    onError: (err) => toast.error(err.message),
  })
  const p = item.product
  const facts = [item.variant_label, monthLabel(item.owned_since)].filter(Boolean).join(' · ')
  return (
    <li className="flex min-w-0 gap-4 rounded-card border border-white/80 bg-white/90 p-5 shadow-sm sm:p-6">
      <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-thumb bg-neutral-100 sm:size-20">
        {p?.image_url ? <img src={p.image_url} alt="" className="size-full object-cover" /> : <Package className="size-8 text-neutral-400" aria-hidden />}
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <p className="line-clamp-2 break-words text-[18px] font-medium tracking-tight text-neutral-950">{item.item_label}</p>
        {facts && <p className="text-[16px] text-neutral-700">{facts}</p>}
        <div className="flex flex-wrap gap-2">
        <ProofBadge proof={item.proof} onVerify={() => setProving(true)} />
        {p ? (
          <span className="inline-flex items-center gap-2 rounded-full bg-[#1269C1]/10 px-3 py-1 text-[15px] font-medium text-[#1269C1]">
            {p.brand.logo_url ? <img src={p.brand.logo_url} alt="" className="size-4 rounded-full object-cover" /> : <Link2 className="size-4" aria-hidden />}
            {p.brand.name}
          </span>
        ) : (
          <button type="button" onClick={onEdit} className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-dashed border-neutral-300 px-3 py-1 text-[15px] font-medium text-neutral-700 hover:border-[#1269C1]/50">
            <Link2 className="size-4" aria-hidden /> Link a product
          </button>
        )}
        </div>
        {item.proof?.status === 'rejected' && item.proof.reason && <p className="text-[15px] text-neutral-700">{item.proof.reason}</p>}
      </div>
      <div className="flex shrink-0 flex-col gap-2">
        <IconButton icon={Pencil} label={`Edit ${item.item_label}`} onClick={onEdit} className="size-9" />
        <IconButton
          icon={remove.isPending ? Spinner : Trash2}
          label={item.in_use ? 'A video you sent uses this' : `Remove ${item.item_label}`}
          onClick={() => remove.mutate()}
          disabled={item.in_use || remove.isPending}
          className="size-9 disabled:opacity-40"
        />
      </div>
      <ProofDialog item={item} open={proving} onClose={() => setProving(false)} />
    </li>
  )
}

const pill = 'inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-1 text-[15px] font-medium'
function ProofBadge({ proof, onVerify }) {
  const status = proof?.status ?? 'none'
  if (status === 'verified') return <span className={cn(pill, 'bg-[#1269C1] text-white')}><BadgeCheck className="size-4" aria-hidden /> Verified</span>
  if (status === 'pending') return <span className={cn(pill, 'bg-neutral-100 text-neutral-800')}><Clock className="size-4" aria-hidden /> Checking</span>
  if (status === 'needs_admin') return <span className={cn(pill, 'bg-neutral-100 text-neutral-800')}><Clock className="size-4" aria-hidden /> We're checking it</span>
  return (
    <button type="button" onClick={onVerify} className={cn(pill, 'border border-[#1269C1]/40 text-[#1269C1] hover:bg-[#1269C1]/5')}>
      <ShieldQuestion className="size-4" aria-hidden /> {status === 'rejected' ? 'Try again' : 'Verify it'}
    </button>
  )
}

// Verify an item: get a code, write it on paper, photograph it next to the item.
function ProofDialog({ item, open, onClose }) {
  const qc = useQueryClient()
  const [code, setCode] = useState(null)
  const [photo, setPhoto] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)

  const start = useMutation({
    mutationFn: () => api.startOwnershipProof({ ownership_id: item.id }),
    onSuccess: (r) => setCode(r),
    onError: setError,
  })
  useEffect(() => {
    if (!open) return
    setCode(null)
    setPhoto(null)
    setError(null)
    setResult(null)
    start.mutate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const send = async (file) => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const { base44 } = await import('@/api/base44Client')
      const { file_url } = await base44.integrations.Core.UploadFile({ file })
      setPhoto(file_url)
      const r = await api.submitOwnershipProof({ ownership_id: item.id, photo_url: file_url })
      setResult(r.proof.status)
      qc.invalidateQueries({ queryKey: KEY })
    } catch (err) {
      setError(err?.message ? err : { message: "That photo didn't upload. Try again." })
    } finally {
      setBusy(false)
    }
  }
  const expired = error?.reason === 'code_expired'

  return (
    <Modal open={open} onClose={onClose} title={`Verify your ${item.item_label}`} size="md">
      {result ? (
        <div className="flex flex-col items-center gap-4 py-6 text-center">
          {photo && <img src={photo} alt="" className="size-28 rounded-inner object-cover" />}
          <p className="text-[22px] font-medium tracking-tight text-neutral-950">{result === 'pending' ? 'Checking your photo.' : "We'll check it by hand."}</p>
          <Button onClick={onClose}>Done</Button>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid place-items-center rounded-inner bg-neutral-50 py-8">
            {start.isPending || !code ? (
              <Spinner className="size-6" />
            ) : (
              <p className="font-mono text-[44px] font-semibold tracking-[0.25em] text-neutral-950" aria-label={`Your code is ${code.code.split('').join(' ')}`}>
                {code.code}
              </p>
            )}
          </div>
          <ol className="space-y-3 text-[17px] text-neutral-900">
            <li className="flex gap-3"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#1269C1] text-[14px] font-semibold text-white">1</span>Write this code on paper.</li>
            <li className="flex gap-3"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#1269C1] text-[14px] font-semibold text-white">2</span>Put it next to your {item.item_label}.</li>
            <li className="flex gap-3"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#1269C1] text-[14px] font-semibold text-white">3</span>Take one photo with both in it.</li>
          </ol>
          {error && <p className="text-[16px] text-red-600">{error.field_errors?.code ?? error.message}</p>}
          {expired ? (
            <Button className="w-full" onClick={() => { setError(null); start.mutate() }}>Get a new code</Button>
          ) : (
            <label className={cn('flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#1269C1] text-[16px] font-semibold text-white transition hover:bg-[#0f5aa6]', (busy || !code) && 'pointer-events-none opacity-60')}>
              {busy ? <Spinner className="size-5" /> : <Camera className="size-5" aria-hidden />}
              {busy ? 'Sending' : 'Take the photo'}
              <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={busy || !code} onChange={(e) => send(e.target.files?.[0])} />
            </label>
          )}
        </div>
      )}
    </Modal>
  )
}

function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

function ItemEditor({ item, preset, open, onClose }) {
  const qc = useQueryClient()
  const { refresh } = useSession()
  const [q, setQ] = useState('')
  const [product, setProduct] = useState(null)
  const [label, setLabel] = useState('')
  const [variant, setVariant] = useState('')
  const [since, setSince] = useState('')
  const [visibility, setVisibility] = useState('brands_applied')
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!open) return
    setQ('')
    setError(null)
    setProduct(item?.product ?? preset ?? null)
    setLabel(item?.item_label ?? preset?.title ?? '')
    setVariant(item?.variant_label ?? '')
    setSince(item?.owned_since ?? '')
    setVisibility(item?.visibility ?? 'brands_applied')
  }, [open, item, preset])

  const term = useDebounced(q.trim())
  const search = useQuery({ queryKey: ['search-products', term], queryFn: () => api.searchProducts({ q: term }), enabled: open && term.length >= 2 })

  const save = useMutation({
    mutationFn: () => {
      const body = { item_label: label.trim(), variant_label: variant.trim(), owned_since: since, visibility }
      if (item) return api.updateOwnedItem({ ownership_id: item.id, product_id: product?.id ?? null, ...body })
      return api.addOwnedItem(product ? { product_id: product.id, ...body, item_label: label.trim() || undefined } : body)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEY })
      refresh()
      toast.success(item ? 'Saved' : 'Added to My stuff')
      onClose(!item)
    },
    onError: setError,
  })

  const pick = (p) => {
    setProduct(p)
    setLabel(p.title)
    setVariant('')
    setQ('')
  }
  const fe = (f) => error?.field_errors?.find?.((e) => e.field === f)?.message ?? error?.field_errors?.[f]
  const results = search.data?.items ?? []
  const variants = product?.variants ?? []

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={item ? 'Edit item' : 'Add something you own'}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!product && label.trim().length < 2}>
            {item ? 'Save' : 'Add'}
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        {product ? (
          <div className="flex items-center gap-4 rounded-inner bg-[#1269C1]/[0.06] p-4">
            <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-thumb bg-white">
              {product.image_url ? <img src={product.image_url} alt="" className="size-full object-cover" /> : <Package className="size-6 text-neutral-400" aria-hidden />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[17px] font-medium text-neutral-950">{product.title}</p>
              <p className="truncate text-[16px] text-neutral-700">{product.brand?.name}</p>
            </div>
            <IconButton icon={X} label="Unlink product" onClick={() => setProduct(null)} className="size-8" />
          </div>
        ) : (
          <div className="space-y-3">
            <label className="relative block">
              <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-neutral-400" aria-hidden />
              <span className="sr-only">Search Creatory products or paste a product link</span>
              <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={300} placeholder="Search products or paste a link" className={cn(inputClass, 'h-12 pl-11')} autoFocus />
            </label>
            {term.length >= 2 && (
              <div className="space-y-1">
                {search.isFetching && results.length === 0 ? (
                  <div className="flex justify-center py-4">
                    <Spinner className="size-5" />
                  </div>
                ) : results.length === 0 ? (
                  <p className="px-1 py-2 text-[16px] text-neutral-700">Not on Creatory yet. Type it below.</p>
                ) : (
                  results.map((p) => (
                    <button key={p.id} type="button" onClick={() => pick(p)} className="flex w-full items-center gap-3 rounded-inner p-2 text-left transition hover:bg-neutral-100">
                      <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-thumb bg-neutral-100">
                        {p.image_url ? <img src={p.image_url} alt="" className="size-full object-cover" /> : <Package className="size-5 text-neutral-400" aria-hidden />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[16px] font-medium text-neutral-950">{p.title}</span>
                        <span className="block truncate text-[15px] text-neutral-700">{p.brand.name}</span>
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        <Labeled label="What it is" error={fe('item_label')}>
          <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} placeholder="Patagonia Torrentshell 3L" className={inputClass} />
        </Labeled>

        <Labeled label="Size or version" error={fe('variant_label')}>
          {variants.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {variants.map((v) => (
                <button key={v} type="button" onClick={() => setVariant(variant === v ? '' : v)} className={cn('h-10 rounded-full border px-4 text-[15px] font-medium transition', variant === v ? 'border-[#1269C1] bg-[#1269C1] text-white' : 'border-neutral-200 bg-neutral-50 text-neutral-800 hover:border-[#1269C1]/40')}>
                  {v}
                </button>
              ))}
            </div>
          ) : (
            <input value={variant} onChange={(e) => setVariant(e.target.value)} maxLength={40} placeholder="Men's L" className={inputClass} />
          )}
        </Labeled>

        <div className="grid gap-6 sm:grid-cols-2">
          <Labeled label="Owned since" error={fe('owned_since')}>
            <input type="month" value={since} max={thisMonth()} onChange={(e) => setSince(e.target.value)} className={inputClass} />
          </Labeled>
          <Labeled label="Who sees it" error={fe('visibility')}>
            <select value={visibility} onChange={(e) => setVisibility(e.target.value)} className={inputClass}>
              <option value="brands_applied">Brands I apply to</option>
              <option value="public">Public</option>
            </select>
          </Labeled>
        </div>

        {error && !error.field_errors && <p className="text-[16px] text-red-600">{error.message}</p>}
        {error?.reason === 'duplicate' && <p className="text-[16px] text-red-600">{error.message}</p>}
      </div>
    </Modal>
  )
}

function Labeled({ label, error, children }) {
  return (
    <div className="space-y-2">
      <p className="text-[16px] font-medium text-neutral-950">{label}</p>
      {children}
      {error && <p className="text-[15px] text-red-600">{error}</p>}
    </div>
  )
}
