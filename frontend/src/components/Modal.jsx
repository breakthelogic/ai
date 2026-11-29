import { useState } from 'react'

export function ConfirmDialog({ open, title, message, danger, onConfirm, onCancel }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
      <div className="bg-ink-800 border border-ink-600 rounded-lg shadow-2xl w-96 p-4">
        <div className="font-medium text-ink-100 mb-2">{title}</div>
        <div className="text-sm text-ink-300 mb-4 whitespace-pre-wrap">{message}</div>
        <div className="flex justify-end gap-2">
          <button onClick={onCancel} className="px-3 py-1.5 text-sm rounded bg-ink-700 hover:bg-ink-600">Cancel</button>
          <button
            onClick={onConfirm}
            className={`px-3 py-1.5 text-sm rounded font-medium ${danger ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-accent-dim hover:bg-accent text-ink-950'}`}
          >
            Confirm
          </button>
        </div>
      </div>
    </div>
  )
}

export function PromptDialog({ open, title, placeholder, onSubmit, onCancel }) {
  const [value, setValue] = useState('')
  if (!open) return null
  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
      <div className="bg-ink-800 border border-ink-600 rounded-lg shadow-2xl w-96 p-4">
        <div className="font-medium text-ink-100 mb-2">{title}</div>
        <input
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && value.trim()) { onSubmit(value.trim()); setValue('') }
            if (e.key === 'Escape') onCancel()
          }}
          placeholder={placeholder}
          className="w-full bg-ink-900 border border-ink-600 rounded px-2 py-1.5 text-sm focus:border-accent mb-4"
        />
        <div className="flex justify-end gap-2">
          <button onClick={onCancel} className="px-3 py-1.5 text-sm rounded bg-ink-700 hover:bg-ink-600">Cancel</button>
          <button
            onClick={() => { if (value.trim()) { onSubmit(value.trim()); setValue('') } }}
            className="px-3 py-1.5 text-sm rounded bg-accent-dim hover:bg-accent text-ink-950 font-medium"
          >
            OK
          </button>
        </div>
      </div>
    </div>
  )
}
