// Brand Products (Phase 3 card 2): add products from page links, connect a Shopify store
// and a review app (Judge.me, Phase 9, for the question finder),
// and keep the list tidy (rename, archive, restore). Demo sessions see the seeded demo
// products read-only. UI rules: full width, only main text and visuals, card rule.
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Archive, ArchiveRestore, Check, Link2, Package, Pencil, Star, Store, X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/creatory/api'
import { useSession } from '@/lib/creatory/session'
import { cn } from '@/lib/utils'
import { AppPage } from '../shell'
import { Button, Chip, ErrorState, Field, inputClass, Skeleton } from '../ui'

const CARD = 'rounded-card border border-white/80 bg-white/90 p-6 shadow-sm'

const money = (price) =>
  price?.amount_cents
    ? new Intl.NumberFormat(undefined, { style: 'currency', currency: price.currency || 'USD', maximumFractionDigits: price.amount_cents % 100 ? 2 : 0 }).format(price.amount_cents / 100)
    : null

const linesOf = (text) =>
  text
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean)

export default function BrandProducts() {
  const { user } = useSession()
  const brand_id = user.brand_id
  const isDemo = user.method === 'demo'
  const canAdmin = !isDemo && (user.brands?.find((b) => b.brand_id === brand_id)?.role ?? 'member') !== 'member'
  const [status, setStatus] = useState('active')

  const q = useInfiniteQuery({
    queryKey: ['brand-products', { brand_id, status }],
    queryFn: ({ pageParam }) => api.listBrandProducts({ brand_id, status, ...(pageParam ? { cursor: pageParam } : {}) }),
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: !!brand_id,
  })
  const items = q.data?.pages.flatMap((p) => p.items) ?? []
  const shopify = q.data?.pages[0]?.shopify ?? null
  const reviewSource = q.data?.pages[0]?.review_source ?? null

  return (
    <AppPage title="Products">
      <div className="space-y-4 pb-10">
        {!isDemo && (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
            <AddLinks brand_id={brand_id} />
            {canAdmin ? (
              <div className="space-y-4 self-start">
                <ShopifyCard brand_id={brand_id} shopify={shopify} />
                <ReviewsCard brand_id={brand_id} shopify={shopify} source={reviewSource} />
              </div>
            ) : (
              <div className="hidden lg:block" />
            )}
          </div>
        )}

        <div role="tablist" aria-label="Product status" className="flex gap-2">
          {[
            { value: 'active', label: 'Active' },
            { value: 'archived', label: 'Archived' },
          ].map((t) => (
            <Chip key={t.value} role="tab" aria-selected={status === t.value} selected={status === t.value} onClick={() => setStatus(t.value)} className="h-10 px-5 text-sm shadow-sm">
              {t.label}
            </Chip>
          ))}
        </div>

        {q.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-80 rounded-card bg-white/70" />
            ))}
          </div>
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : items.length === 0 ? (
          <div className={cn(CARD, 'flex flex-col items-center gap-4 py-16')}>
            <Package className="size-12 text-[#1269C1]/40" aria-hidden />
            <p className="text-[22px] font-medium tracking-tight text-neutral-950">{status === 'active' ? 'No products yet' : 'Nothing archived'}</p>
          </div>
        ) : (
          <>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {items.map((p) => (
                <ProductCard key={p.id} product={p} readOnly={isDemo} />
              ))}
            </ul>
            {q.hasNextPage && (
              <div className="flex justify-center">
                <Button variant="outline" loading={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>
                  Show more
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </AppPage>
  )
}

function AddLinks({ brand_id }) {
  const qc = useQueryClient()
  const [text, setText] = useState('')
  const [failed, setFailed] = useState([])
  const urls = linesOf(text)
  const add = useMutation({
    mutationFn: () => api.addProducts({ brand_id, urls }),
    onSuccess: ({ added, failed }) => {
      setFailed(failed)
      setText(failed.map((f) => f.url).join('\n'))
      if (added.length) toast.success(added.length === 1 ? 'Added 1 product' : `Added ${added.length} products`)
      qc.invalidateQueries({ queryKey: ['brand-products'] })
    },
    onError: (err) => toast.error(err.field_errors?.urls ?? err.message),
  })
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        add.mutate()
      }}
      noValidate
      className={cn(CARD, 'space-y-4')}
    >
      <h2 className="flex items-center gap-2 text-[20px] font-medium tracking-tight text-neutral-950">
        <Link2 className="size-5 text-[#1269C1]" aria-hidden />
        Add from links
      </h2>
      <Field label="Product page links">
        {(p) => (
          <textarea
            {...p}
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={'https://yourstore.com/products/rain-jacket\nhttps://yourstore.com/products/weekender-bag'}
            className={cn(inputClass, 'resize-y rounded-inner font-mono text-[14px]')}
          />
        )}
      </Field>
      {failed.length > 0 && (
        <ul className="space-y-2" aria-label="Links that didn't work">
          {failed.map((f) => (
            <li key={f.url} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-inner bg-red-50 px-4 py-3 text-[15px]">
              <X className="size-4 shrink-0 text-red-600" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-neutral-950">{f.url}</span>
              <span className="font-medium text-red-700">{f.message}</span>
            </li>
          ))}
        </ul>
      )}
      <Button type="submit" variant="black" size="lg" loading={add.isPending} disabled={urls.length === 0 || urls.length > 50}>
        {urls.length > 1 ? `Add ${urls.length} products` : 'Add product'}
      </Button>
    </form>
  )
}

function ShopifyCard({ brand_id, shopify }) {
  const qc = useQueryClient()
  const [open, setOpen] = useState(!shopify)
  const [shop, setShop] = useState(shopify?.shop_domain ?? '')
  const [token, setToken] = useState('')
  const [error, setError] = useState(null)
  const connect = useMutation({
    mutationFn: () => api.connectShopify({ brand_id, shop_domain: shop.trim(), admin_token: token.trim() }),
    onSuccess: ({ imported, updated, shop_domain }) => {
      setToken('')
      setError(null)
      setOpen(false)
      setShop(shop_domain)
      toast.success(`${shop_domain} connected: ${imported} new, ${updated} updated`)
      qc.invalidateQueries({ queryKey: ['brand-products'] })
    },
    onError: (err) => {
      setToken('')
      setError(err)
    },
  })
  return (
    <section className={cn(CARD, 'space-y-4')}>
      <h2 className="flex items-center gap-2 text-[20px] font-medium tracking-tight text-neutral-950">
        <Store className="size-5 text-[#1269C1]" aria-hidden />
        Shopify
      </h2>
      {shopify && !open ? (
        <>
          <p className="flex items-center gap-2 text-[17px] font-medium text-neutral-950">
            <Check className="size-5 text-emerald-600" aria-hidden />
            {shopify.shop_domain}
          </p>
          <Button variant="outline" className="w-full" onClick={() => setOpen(true)}>
            Sync again
          </Button>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            connect.mutate()
          }}
          noValidate
          className="space-y-4"
          autoComplete="off"
        >
          <Field label="Store address" error={error?.field_errors?.shop_domain}>
            {(p) => <input {...p} value={shop} onChange={(e) => setShop(e.target.value)} placeholder="yourstore.myshopify.com" className={cn(inputClass, 'rounded-full')} />}
          </Field>
          <Field label="Admin API access token" error={error?.field_errors?.admin_token}>
            {(p) => <input {...p} type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="new-password" spellCheck={false} className={cn(inputClass, 'rounded-full')} />}
          </Field>
          {error && !Object.keys(error.field_errors ?? {}).length && <p className="text-[15px] text-red-600">{error.message}</p>}
          <Button type="submit" variant="primary" className="w-full" loading={connect.isPending} disabled={!shop.trim() || !token.trim()}>
            {shopify ? 'Sync products' : 'Connect store'}
          </Button>
        </form>
      )}
    </section>
  )
}

// Judge.me reviews feed the question finder. The key goes to Railway and is never shown again.
function ReviewsCard({ brand_id, shopify, source }) {
  const qc = useQueryClient()
  const [open, setOpen] = useState(!source)
  const [shop, setShop] = useState(source?.shop_domain ?? shopify?.shop_domain ?? '')
  const [key, setKey] = useState('')
  const [error, setError] = useState(null)
  const connect = useMutation({
    mutationFn: () => api.connectReviewSource({ brand_id, kind: 'judgeme', shop_domain: shop.trim(), api_key: key.trim() }),
    onSuccess: ({ shop_domain }) => {
      setKey('')
      setError(null)
      setOpen(false)
      toast.success(`Judge.me connected for ${shop_domain}`)
      qc.invalidateQueries({ queryKey: ['brand-products'] })
    },
    onError: (err) => {
      setKey('')
      setError(err)
    },
  })
  return (
    <section className={cn(CARD, 'space-y-4')}>
      <h2 className="flex items-center gap-2 text-[20px] font-medium tracking-tight text-neutral-950">
        <Star className="size-5 text-[#1269C1]" aria-hidden />
        Judge.me reviews
      </h2>
      {source && !open ? (
        <>
          <p className="flex items-center gap-2 text-[17px] font-medium text-neutral-950">
            <Check className="size-5 text-emerald-600" aria-hidden />
            {source.shop_domain}
          </p>
          <Button variant="outline" className="w-full" onClick={() => setOpen(true)}>
            Change key
          </Button>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            connect.mutate()
          }}
          noValidate
          className="space-y-4"
          autoComplete="off"
        >
          <Field label="Store address" error={error?.field_errors?.shop_domain}>
            {(p) => <input {...p} value={shop} onChange={(e) => setShop(e.target.value)} placeholder="yourstore.myshopify.com" className={cn(inputClass, 'rounded-full')} />}
          </Field>
          <Field label="Judge.me private API token" error={error?.field_errors?.api_key}>
            {(p) => <input {...p} type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="new-password" spellCheck={false} className={cn(inputClass, 'rounded-full')} />}
          </Field>
          {error && !Object.keys(error.field_errors ?? {}).length && <p className="text-[15px] text-red-600">{error.message}</p>}
          <Button type="submit" variant="primary" className="w-full" loading={connect.isPending} disabled={!shop.trim() || !key.trim()}>
            Connect reviews
          </Button>
        </form>
      )}
    </section>
  )
}

function ProductCard({ product, readOnly }) {
  const qc = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(product.title)
  const update = useMutation({
    mutationFn: (patch) => api.updateProduct({ product_id: product.id, ...patch }),
    onSuccess: () => {
      setEditing(false)
      qc.invalidateQueries({ queryKey: ['brand-products'] })
    },
    onError: (err) => toast.error(err.field_errors?.title ?? err.message),
  })
  const price = money(product.price)
  const archived = product.status === 'archived'
  return (
    <li className="flex flex-col overflow-hidden rounded-card border border-white/80 bg-white/90 shadow-sm">
      <div className="p-4 pb-0">
        {product.image_url ? (
          <img src={product.image_url} alt="" loading="lazy" className="aspect-square w-full rounded-inner bg-neutral-50 object-cover" />
        ) : (
          <div className="grid aspect-square w-full place-items-center rounded-inner bg-[#1269C1]/5">
            <Package className="size-10 text-[#1269C1]/40" aria-hidden />
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-6 pt-4">
        {editing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              update.mutate({ title })
            }}
            className="flex gap-2"
          >
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} autoFocus aria-label="Product name" className={cn(inputClass, 'h-10 rounded-full')} />
            <Button type="submit" size="sm" variant="primary" loading={update.isPending} disabled={title.trim().length < 2}>
              Save
            </Button>
          </form>
        ) : (
          <p className="line-clamp-2 text-[17px] font-medium leading-snug text-neutral-950">{product.title}</p>
        )}
        {price && <p className="text-[17px] text-neutral-950">{price}</p>}
        {product.variants.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {product.variants.slice(0, 6).map((v) => (
              <span key={v.id} className="rounded-full bg-neutral-900/5 px-3 py-1 text-[14px] text-neutral-800">
                {v.label}
              </span>
            ))}
            {product.variants.length > 6 && <span className="rounded-full bg-neutral-900/5 px-3 py-1 text-[14px] text-neutral-800">+{product.variants.length - 6}</span>}
          </div>
        )}
        {!readOnly && (
          <div className="mt-auto flex flex-wrap gap-2 pt-2">
            {!editing && !archived && (
              <Button size="sm" variant="ghost" leftIcon={Pencil} onClick={() => setEditing(true)}>
                Rename
              </Button>
            )}
            <Button size="sm" variant="ghost" leftIcon={archived ? ArchiveRestore : Archive} loading={update.isPending && !editing} onClick={() => update.mutate({ status: archived ? 'active' : 'archived' })}>
              {archived ? 'Restore' : 'Archive'}
            </Button>
          </div>
        )}
      </div>
    </li>
  )
}
