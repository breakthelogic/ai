import { useState } from 'react'
import { RefreshCw, ArrowRight } from 'lucide-react'
import { api } from '../services/api'
import { useStudio } from '../services/store'

export default function BrowserPanel() {
  const { notify } = useStudio()
  const [url, setUrl] = useState('')
  const [frameUrl, setFrameUrl] = useState('')
  const [status, setStatus] = useState(null)

  const navigate = async (target = url) => {
    const u = target.trim()
    if (!u) return
    const normalized = u.startsWith('http') ? u : `http://localhost:${u.replace(/^:/, '')}`
    setUrl(normalized)
    try {
      const check = await api.previewCheck(normalized)
      setStatus(check)
      if (check.ok) setFrameUrl(normalized)
      else notify(`Preview unreachable (status ${check.status}${check.error ? `: ${check.error}` : ''})`, 'error')
    } catch (e) {
      notify(e.message, 'error')
    }
  }

  return (
    <div className="h-full flex flex-col bg-ink-950">
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-ink-700">
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') navigate() }}
          placeholder="http://localhost:3000 (localhost only)"
          className="flex-1 bg-ink-850 border border-ink-600 rounded px-2 py-1 text-sm focus:border-accent"
        />
        <button onClick={() => navigate()} title="Go" className="text-ink-400 hover:text-accent"><ArrowRight size={15} /></button>
        <button onClick={() => setFrameUrl((u) => u)} title="Refresh" className="text-ink-400 hover:text-accent"><RefreshCw size={14} /></button>
      </div>
      {status && (
        <div className={`text-xs px-3 py-1 ${status.ok ? 'text-green-400' : 'text-red-400'}`}>
          {status.ok ? `200 OK · ${status.content_type || 'unknown type'}` : `Unreachable (${status.status}${status.error ? ` · ${status.error}` : ''})`}
        </div>
      )}
      <div className="flex-1">
        {frameUrl ? (
          <iframe key={frameUrl + String(status)} title="preview" src={frameUrl} className="w-full h-full bg-white" sandbox="allow-scripts allow-forms allow-same-origin" />
        ) : (
          <div className="h-full flex items-center justify-center text-ink-600 text-sm">
            Preview local dev servers (e.g. start an app in the Terminal, then open its localhost URL).
          </div>
        )}
      </div>
    </div>
  )
}
