// Brand Settings → Install (Phase 7 cards 2 and 4): the one-line widget snippet for
// any site, and a Shopify Custom Liquid version that passes the product itself.
import { Check, Clipboard, Code2, ShoppingBag } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Button, EmptyState, SegmentedControl } from '@/components/creatory/ui'

const PANEL = 'rounded-card border border-white/80 bg-white/70 shadow-[0_10px_30px_-12px_rgba(40,30,80,0.12)] backdrop-blur-xl'

// Localhost demo mode has no real brand: show the snippet's shape with a stand-in key.
export function sampleWidget() {
  const script_url = `${window.location.origin}/widget.js`
  const key = 'yourWidgetKeyGoesHere234'
  return { key, script_url, snippet: `<script src="${script_url}" data-creatory-key="${key}" async></script>` }
}

// For a Shopify "Custom Liquid" block on the product template: Shopify fills in the
// product id, the selected variant, its SKU and the page address.
export function shopifySnippet(widget) {
  return [
    `{%- assign creatory_variant = product.selected_or_first_available_variant -%}`,
    `<script src="${widget.script_url}" data-creatory-key="${widget.key}"`,
    `  data-shopify-product-id="{{ product.id }}" data-variant-id="{{ creatory_variant.id }}"`,
    `  data-sku="{{ creatory_variant.sku | escape }}" data-product-url="{{ shop.url }}{{ product.url }}" async></script>`,
  ].join('\n')
}

const STEPS = {
  any: [
    'Paste it on your product page where the answers should go.',
    'Publish an approved answer from its posting.',
    "It shows on that product's page.",
  ],
  // Shopify: no app to install. A Custom Liquid block on the product template.
  shopify: [
    'In Shopify, open Online Store → Themes → Customize and switch to Products.',
    'Add a Custom Liquid block where the answers should go, paste this and save.',
    'Publish an approved answer. It shows on every matching product page.',
  ],
}

export default function InstallWidget({ widget }) {
  const [kind, setKind] = useState('any')
  const [copied, setCopied] = useState(false)
  if (!widget?.key) {
    return (
      <div className={PANEL}>
        <EmptyState icon={Code2} title="Finish brand setup to get your snippet" />
      </div>
    )
  }
  const snippet = kind === 'shopify' ? shopifySnippet(widget) : widget.snippet
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(snippet)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.error("Couldn't copy. Select the text and copy it yourself.")
    }
  }
  return (
    <section className={cn(PANEL, 'space-y-6 p-6')}>
      <h2 className="text-[22px] font-medium tracking-tight text-neutral-950">Put owner answers on your product pages</h2>
      <SegmentedControl
        value={kind}
        onChange={(v) => { setKind(v); setCopied(false) }}
        options={[
          { value: 'any', label: 'Any website', icon: Code2 },
          { value: 'shopify', label: 'Shopify', icon: ShoppingBag },
        ]}
      />
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <pre className="min-w-0 flex-1 overflow-x-auto whitespace-pre-wrap break-all rounded-inner bg-neutral-950 p-5 font-mono text-[15px] leading-relaxed text-white">{snippet}</pre>
        <Button variant="primary" leftIcon={copied ? Check : Clipboard} onClick={copy} className="shrink-0">
          {copied ? 'Copied' : 'Copy snippet'}
        </Button>
      </div>
      <ol className="grid gap-4 md:grid-cols-3">
        {STEPS[kind].map((text, i) => (
          <li key={text} className="flex items-start gap-3 rounded-inner bg-white p-5">
            <span className="grid size-9 shrink-0 place-items-center rounded-thumb bg-[#1269C1] text-[15px] font-semibold text-white">{i + 1}</span>
            <p className="text-[17px] leading-snug text-neutral-900">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}
