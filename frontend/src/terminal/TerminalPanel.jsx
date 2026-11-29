import { useCallback, useEffect, useRef, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { terminalSocket } from '../services/api'
import { useStudio } from '../services/store'

export default function TerminalPanel() {
  const { project, notify } = useStudio()
  const [lines, setLines] = useState([])
  const [input, setInput] = useState('')
  const [history, setHistory] = useState([])
  const [histIdx, setHistIdx] = useState(-1)
  const wsRef = useRef(null)
  const scrollRef = useRef(null)
  const projectRef = useRef(null)
  projectRef.current = project

  useEffect(() => {
    const ws = terminalSocket((ev) => {
      if (ev.type === 'command') setLines((l) => [...l, { kind: 'cmd', data: `$ ${ev.data}` }])
      else if (ev.type === 'stdout' || ev.type === 'stderr' || ev.type === 'error' || ev.type === 'approval_required' || ev.type === 'exit')
        setLines((l) => [...l, ev])
    })
    wsRef.current = ws
    return () => ws.close()
  }, [])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight })
  }, [lines])

  const send = useCallback((command, approved = false) => {
    const p = projectRef.current
    if (!p) { notify('Select a project first', 'error'); return }
    if (!wsRef.current || wsRef.current.readyState !== 1) { notify('Terminal socket not connected', 'error'); return }
    wsRef.current.send(JSON.stringify({ project_id: p.id, command, approved }))
  }, [notify])

  const submit = () => {
    const command = input.trim()
    if (!command) return
    setHistory((h) => [...h, command])
    setHistIdx(-1)
    setInput('')
    send(command)
  }

  return (
    <div className="h-full flex flex-col bg-ink-950">
      <div className="flex-1 overflow-y-auto font-mono text-[12.5px] leading-5 px-3 py-2" ref={scrollRef}>
        {lines.length === 0 && (
          <div className="text-ink-600">Controlled terminal — allowlisted commands only, cwd locked to the project. Dangerous commands require approval.</div>
        )}
        {lines.map((l, i) => (
          <div key={i} className={`whitespace-pre-wrap ${
            l.kind === 'cmd' ? 'text-accent font-medium'
              : l.type === 'stderr' || l.type === 'error' ? 'text-red-300'
                : l.type === 'approval_required' ? 'text-yellow-300'
                  : l.type === 'exit' ? 'text-ink-600 italic'
                    : 'text-ink-300'
          }`}>
            {l.data ?? (l.type === 'exit' ? `[exit code: ${l.code}]` : JSON.stringify(l))}
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2 border-t border-ink-700 px-3 py-2 font-mono text-sm">
        <span className="text-accent">$</span>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit()
            if (e.key === 'ArrowUp') {
              e.preventDefault()
              const idx = histIdx < 0 ? history.length - 1 : Math.max(0, histIdx - 1)
              if (history[idx] !== undefined) { setInput(history[idx]); setHistIdx(idx) }
            }
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              const idx = histIdx < 0 ? -1 : histIdx + 1
              if (idx >= history.length) { setInput(''); setHistIdx(-1) }
              else { setInput(history[idx]); setHistIdx(idx) }
            }
          }}
          placeholder={project ? `run a command in ${project.name}…` : 'select a project first'}
          disabled={!project}
          className="flex-1 bg-transparent text-ink-200 disabled:opacity-50"
        />
        <button title="Clear" onClick={() => setLines([])} className="text-ink-400 hover:text-red-400"><Trash2 size={14} /></button>
      </div>
    </div>
  )
}
