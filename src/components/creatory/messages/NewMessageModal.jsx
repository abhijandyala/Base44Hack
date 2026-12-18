// "New message" for brands: the creators who sent the brand a video and have no thread yet.
import { useState } from 'react'
import { EmptyState, Modal } from '@/components/creatory/ui'
import { SearchField } from '@/components/creatory/brand/talent/parts'
import { PartyAvatar } from './parts'

export function NewMessageModal({ open, onClose, creators = [], onPick }) {
  const [text, setText] = useState('')
  const t = text.trim().toLowerCase()
  const shown = t ? creators.filter((c) => c.name.toLowerCase().includes(t)) : creators
  return (
    <Modal open={open} onClose={onClose} title="New message">
      {creators.length === 0 ? (
        <EmptyState className="py-8" title="Creators who send you a video show up here." />
      ) : (
        <div className="space-y-4">
          <SearchField value={text} onChange={setText} placeholder="Search" label="Search creators" />
          <ul className="max-h-[50vh] space-y-1 overflow-y-auto">
            {shown.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => onPick(c)} className="flex w-full items-center gap-4 rounded-inner px-3 py-3 text-left hover:bg-neutral-100">
                  <PartyAvatar party={c} size={40} />
                  <span className="truncate text-base font-medium text-neutral-950">{c.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  )
}
