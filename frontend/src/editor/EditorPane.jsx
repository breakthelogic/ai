import { useEffect, useRef } from 'react'
import { X, Circle } from 'lucide-react'
import { useStudio } from '../services/store'

const LANG_BY_EXT = {
  js: 'JavaScript', jsx: 'JavaScript', py: 'Python', html: 'HTML', css: 'CSS',
  json: 'JSON', md: 'Markdown', yaml: 'YAML', yml: 'YAML', sh: 'Shell', txt: 'Text',
}

function Gutter({ content }) {
  const lines = content.split('\n').length
  return (
    <div className="gutter select-none text-right pr-2 pl-3 py-2 text-ink-600 font-mono text-[13px] leading-5 overflow-hidden">
      {Array.from({ length: lines }, (_, i) => <div key={i}>{i + 1}</div>)}
    </div>
  )
}

export default function EditorPane() {
  const { tabs, activeTab, updateTab, saveTab, closeTab, setActiveTab } = useStudio()
  const taRef = useRef(null)
  const gutterRef = useRef(null)
  const active = tabs.find((t) => t.path === activeTab)

  useEffect(() => {
    const ta = taRef.current
    if (!ta) return
    const sync = () => { if (gutterRef.current) gutterRef.current.scrollTop = ta.scrollTop }
    ta.addEventListener('scroll', sync)
    return () => ta.removeEventListener('scroll', sync)
  }, [activeTab])

  const handleKey = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault()
      if (active) saveTab(active.path, active.content)
    }
    if (e.key === 'Tab') {
      e.preventDefault()
      const ta = e.target
      const start = ta.selectionStart
      const next = active.content.slice(0, start) + '  ' + active.content.slice(ta.selectionEnd)
      updateTab(active.path, next)
      requestAnimationFrame(() => { ta.selectionStart = ta.selectionEnd = start + 2 })
    }
  }

  return (
    <div className="h-full flex flex-col bg-ink-950">
      <div className="h-9 flex items-stretch bg-ink-900 border-b border-ink-700 overflow-x-auto">
        {tabs.length === 0 && <div className="flex items-center px-3 text-xs text-ink-600">No file open</div>}
        {tabs.map((t) => (
          <div
            key={t.path}
            onClick={() => setActiveTab(t.path)}
            className={`group flex items-center gap-1.5 pl-3 pr-2 text-sm cursor-pointer border-r border-ink-700 whitespace-nowrap ${
              activeTab === t.path ? 'bg-ink-950 text-ink-100 border-t-2 border-t-accent' : 'text-ink-400 hover:text-ink-200'
            }`}
          >
            <span className="text-[11px] text-ink-600">{LANG_BY_EXT[t.path.split('.').pop()] || ''}</span>
            {t.path.split('/').pop()}
            {t.dirty ? <Circle size={7} fill="currentColor" className="text-accent" /> : null}
            <button className="text-ink-600 hover:text-ink-200 ml-1" onClick={(e) => { e.stopPropagation(); closeTab(t.path) }}>
              <X size={13} />
            </button>
          </div>
        ))}
      </div>
      {active ? (
        <div className="flex-1 flex overflow-hidden">
          <Gutter content={active.content} />
          <textarea
            ref={taRef}
            value={active.content}
            spellCheck={false}
            onChange={(e) => updateTab(active.path, e.target.value)}
            onKeyDown={handleKey}
            className="flex-1 bg-transparent resize-none font-mono text-[13px] leading-5 py-2 pr-4 text-ink-200 whitespace-pre"
          />
        </div>
      ) : (
        <div className="flex-1 flex items-center justify-center text-ink-600 text-sm">
          Open a file from the Explorer to start editing. Ctrl+S saves.
        </div>
      )}
      {active && (
        <div className="h-6 px-3 flex items-center justify-between text-[11px] text-ink-600 border-t border-ink-800">
          <span>{active.path}{active.dirty ? ' • modified' : ''}</span>
          <button
            onClick={() => saveTab(active.path, active.content)}
            className={`px-2 py-0.5 rounded ${active.dirty ? 'bg-accent-dim text-ink-950 font-medium hover:bg-accent' : 'text-ink-600'}`}
          >
            Save (Ctrl+S)
          </button>
        </div>
      )}
    </div>
  )
}
