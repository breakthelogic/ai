import TerminalPanel from '../terminal/TerminalPanel.jsx'
import BrowserPanel from '../browser/BrowserPanel.jsx'
import { useStudio } from '../services/store'

const TABS = [
  { id: 'terminal', label: 'Terminal' },
  { id: 'browser', label: 'Preview' },
]

export default function BottomPanel() {
  const { bottomTab, setBottomTab, bottomOpen, setBottomOpen } = useStudio()
  if (!bottomOpen) return null
  return (
    <div className="h-64 border-t border-ink-700 flex flex-col bg-ink-950">
      <div className="h-8 flex items-center px-2 gap-1 border-b border-ink-700 bg-ink-900">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setBottomTab(t.id)}
            className={`px-3 py-1 text-xs uppercase tracking-wide rounded ${bottomTab === t.id ? 'bg-ink-800 text-accent' : 'text-ink-400 hover:text-ink-200'}`}
          >
            {t.label}
          </button>
        ))}
        <button onClick={() => setBottomOpen(false)} className="ml-auto text-ink-400 hover:text-ink-200 text-xs px-2">✕</button>
      </div>
      <div className="flex-1 overflow-hidden">
        {bottomTab === 'terminal' ? <TerminalPanel /> : <BrowserPanel />}
      </div>
    </div>
  )
}
