// /legal/terms, /legal/creator, /legal/brand, /legal/privacy (Phase 10 card 5): the DRAFTS for
// the lawyer, with the draft banner on top. UI rules: full width (a 360px side column with
// the documents, the text beside it), card rule, no small print.
import { Link } from '@tanstack/react-router'
import { FileText, TriangleAlert } from 'lucide-react'
import Markdown from 'react-markdown'
import { cn } from '@/lib/utils'
import { BRAND_SCHEDULE, DRAFT_BANNER, LEGAL_DOCS } from '@/legal/legal'
import { LegalAcceptCard } from './LegalAccept'

const CARD = 'rounded-card border border-white/80 bg-white/90 p-5 shadow-sm sm:p-6'
const ORDER = ['terms', 'privacy', 'creator', 'brand']

// Markdown without extra plugins: GFM tables (the privacy policy has them) are split out and
// drawn here; everything else goes through react-markdown (no raw HTML).
// react-markdown hands every component its hast `node`: drop it so it never lands on the DOM.
const MD = {
  h1: ({ node: _n, ...p }) => <h2 className="mt-8 text-[26px] font-semibold tracking-tight text-neutral-950 first:mt-0" {...p} />,
  h2: ({ node: _n, ...p }) => <h3 className="mt-8 text-[22px] font-semibold tracking-tight text-neutral-950 first:mt-0" {...p} />,
  h3: ({ node: _n, ...p }) => <h4 className="mt-6 text-[18px] font-semibold text-neutral-950 first:mt-0" {...p} />,
  h4: ({ node: _n, ...p }) => <h5 className="mt-5 text-[17px] font-semibold text-neutral-950 first:mt-0" {...p} />,
  p: ({ node: _n, ...p }) => <p className="mt-3 text-[16px] leading-relaxed text-neutral-800 first:mt-0" {...p} />,
  ul: ({ node: _n, ...p }) => <ul className="mt-3 list-disc space-y-1.5 pl-6 text-[16px] leading-relaxed text-neutral-800" {...p} />,
  ol: ({ node: _n, ...p }) => <ol className="mt-3 list-decimal space-y-1.5 pl-6 text-[16px] leading-relaxed text-neutral-800" {...p} />,
  blockquote: ({ node: _n, ...p }) => <blockquote className="mt-4 rounded-inner border-l-4 border-amber-400 bg-amber-50/80 px-4 py-3 text-neutral-800" {...p} />,
  code: ({ node: _n, ...p }) => <code className="rounded-thumb bg-neutral-100 px-1.5 py-0.5 font-mono text-[14px]" {...p} />,
  hr: () => <hr className="my-6 border-neutral-200" />,
  a: ({ node: _n, href, ...p }) => <a href={href} className="font-medium text-blue-700 underline underline-offset-2" target={href?.startsWith('/') ? undefined : '_blank'} rel="noopener noreferrer" {...p} />,
}
const INLINE = { ...MD, p: ({ node: _n, ...p }) => <span {...p} /> }

const isRow = (line) => /^\s*\|.*\|\s*$/.test(line)
const cellsOf = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'))

export function splitTables(text) {
  const lines = String(text ?? '').split('\n')
  const blocks = []
  let buf = []
  const flush = () => {
    if (buf.length) blocks.push({ kind: 'md', text: buf.join('\n') })
    buf = []
  }
  for (let i = 0; i < lines.length; i++) {
    if (isRow(lines[i]) && isRow(lines[i + 1] ?? '') && /^[\s|:-]+$/.test(lines[i + 1])) {
      flush()
      const head = cellsOf(lines[i])
      const rows = []
      i += 2
      while (i < lines.length && isRow(lines[i])) rows.push(cellsOf(lines[i++]))
      i--
      blocks.push({ kind: 'table', head, rows })
    } else buf.push(lines[i])
  }
  flush()
  return blocks
}

function DocText({ text }) {
  return splitTables(text).map((b, i) =>
    b.kind === 'md' ? (
      <Markdown key={i} components={MD}>
        {b.text}
      </Markdown>
    ) : (
      <div key={i} className="mt-4 overflow-x-auto rounded-inner border border-neutral-200">
        <table className="w-full border-collapse text-left text-[15px]">
          <thead className="bg-neutral-50">
            <tr>{b.head.map((h, j) => <th key={j} className="border-b border-neutral-200 px-4 py-3 font-semibold text-neutral-950"><Markdown components={INLINE}>{h}</Markdown></th>)}</tr>
          </thead>
          <tbody>
            {b.rows.map((r, j) => (
              <tr key={j} className="align-top">
                {r.map((c, k) => <td key={k} className="border-b border-neutral-100 px-4 py-3 text-neutral-800"><Markdown components={INLINE}>{c}</Markdown></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ),
  )
}

// The text without its own banner line: the page shows the banner itself.
const body = (text) => String(text ?? '').replace(/^#\s*DRAFT FOR LAWYER REVIEW[^\n]*\n/, '')

// text: the draft (the route loads it with loadLegalText), or null when it isn't written yet.
export function LegalPage({ doc, text }) {
  const d = LEGAL_DOCS[doc]
  return (
    <div className="grid gap-4 px-5 py-8 sm:px-8 lg:grid-cols-[360px_minmax(0,1fr)] lg:px-12">
      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <nav aria-label="Legal documents" className={cn(CARD, 'space-y-2')}>
          {ORDER.map((k) => (
            <Link
              key={k}
              to="/legal/$doc"
              params={{ doc: k }}
              className="flex h-11 items-center gap-3 rounded-full px-4 text-[15px] text-neutral-700 hover:bg-neutral-100"
              activeProps={{ className: 'bg-neutral-950 font-medium text-white hover:bg-neutral-900' }}
            >
              <FileText className="size-4 shrink-0" aria-hidden /> {LEGAL_DOCS[k].title}
            </Link>
          ))}
        </nav>
        <LegalAcceptCard documents={['terms', 'privacy']} />
      </aside>
      <div className="min-w-0 space-y-4">
        <div role="note" className="flex items-center gap-3 rounded-card border border-amber-300 bg-amber-100 p-5 text-amber-950 sm:p-6">
          <TriangleAlert className="size-6 shrink-0" aria-hidden />
          <p className="text-[17px] font-semibold">{DRAFT_BANNER}</p>
        </div>
        <article className={CARD}>
          <h1 className="text-[32px] font-medium leading-tight tracking-tight text-neutral-950">{d.title}</h1>
          <p className="mt-2 font-mono text-[16px] text-neutral-700">{d.version}</p>
          <div className="mt-6">{text ? <DocText text={body(text)} /> : <p className="text-[17px] text-neutral-800">This draft isn’t ready yet.</p>}</div>
        </article>
        {doc === 'brand' && (
          <article className={CARD}>
            <h2 className="text-[26px] font-medium tracking-tight text-neutral-950">{BRAND_SCHEDULE.title}</h2>
            <p className="mt-2 font-mono text-[16px] text-neutral-700">{BRAND_SCHEDULE.version}</p>
            <div className="mt-6">
              <DocText text={BRAND_SCHEDULE.text} />
            </div>
          </article>
        )}
      </div>
    </div>
  )
}
