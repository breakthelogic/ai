import { useState } from 'react'
import { Search as SearchIcon, GitBranch, ListChecks, Bug, RefreshCw } from 'lucide-react'
import { api } from '../services/api'
import { useStudio } from '../services/store'

export function SearchPanel() {
  const { project, notify, openFile } = useStudio()
  const [pattern, setPattern] = useState('')
  const [results, setResults] = useState(null)

  const run = async () => {
    if (!project || !pattern.trim()) return
    try {
      const { results: r } = await api.searchFiles(project.id, pattern)
      setResults(r)
    } catch (e) { notify(e.message, 'error') }
  }

  return (
    <div className="h-full flex flex-col">
      <div className="px-3 h-9 flex items-center border-b border-ink-700 text-xs uppercase tracking-wider text-ink-400">Search</div>
      <div className="p-3 space-y-2">
        <input
          value={pattern}
          onChange={(e) => setPattern(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') run() }}
          placeholder="Regex or text"
          className="w-full bg-ink-850 border border-ink-600 rounded px-2 py-1.5 text-sm focus:border-accent"
        />
        <button onClick={run} className="flex items-center gap-1.5 text-xs bg-accent-dim hover:bg-accent text-ink-950 font-medium rounded px-2.5 py-1.5">
          <SearchIcon size={12} /> Search files
        </button>
      </div>
      <div className="flex-1 overflow-y-auto text-xs font-mono">
        {results?.map((r, i) => (
          <button key={i} onClick={() => openFile(r.path)} className="w-full text-left px-3 py-1 hover:bg-ink-800 block">
            <span className="text-accent">{r.path}:{r.line}</span>
            <div className="text-ink-400 truncate">{r.text}</div>
          </button>
        ))}
        {results && results.length === 0 && <div className="text-ink-600 px-3 py-2">No matches.</div>}
      </div>
    </div>
  )
}

export function GitPanel() {
  const { project, notify, refreshTree } = useStudio()
  const [status, setStatus] = useState(null)
  const [diff, setDiff] = useState('')
  const [message, setMessage] = useState('')

  const refresh = async () => {
    if (!project) return
    try {
      const s = await api.gitStatus(project.id)
      setStatus(s)
      const d = await api.gitDiff(project.id)
      setDiff(d.diff)
    } catch (e) { notify(e.message, 'error') }
  }

  return (
    <div className="h-full flex flex-col">
      <div className="px-3 h-9 flex items-center justify-between border-b border-ink-700">
        <span className="text-xs uppercase tracking-wider text-ink-400 flex items-center gap-1.5"><GitBranch size={12} /> Git</span>
        <button onClick={refresh} className="text-ink-400 hover:text-accent"><RefreshCw size={13} /></button>
      </div>
      {!project ? (
        <div className="text-sm text-ink-400 p-3">No project selected.</div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3 space-y-2 text-sm">
          <button
            onClick={async () => { await api.gitInit(project.id); await refresh(); notify('Repository initialized') }}
            className="w-full text-xs bg-ink-800 hover:bg-ink-700 border border-ink-600 rounded px-2 py-1.5"
          >
            Initialize repository
          </button>
          {status && (
            <pre className="text-xs font-mono whitespace-pre-wrap text-ink-300 bg-ink-850 rounded p-2">{status.initialized ? status.status : 'Not a git repository'}</pre>
          )}
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={2} placeholder="Commit message"
            className="w-full bg-ink-850 border border-ink-600 rounded px-2 py-1.5 text-sm focus:border-accent" />
          <button
            onClick={async () => {
              if (!message.trim()) { notify('Commit message required', 'error'); return }
              const r = await api.gitCommit(project.id, message.trim())
              notify(r.ok ? 'Committed' : `Commit failed: ${r.output}`, r.ok ? 'info' : 'error')
              setMessage('')
              refresh()
            }}
            className="w-full text-xs bg-accent-dim hover:bg-accent text-ink-950 font-medium rounded px-2 py-1.5"
          >
            Commit all changes
          </button>
          {diff && <pre className="text-[11px] font-mono whitespace-pre-wrap text-ink-400 bg-ink-850 rounded p-2 max-h-60 overflow-auto">{diff}</pre>}
        </div>
      )}
    </div>
  )
}

export function TasksPanel() {
  const { project } = useStudio()
  const [tasks, setTasks] = useState([])
  const [pid, setPid] = useState(null)

  if (project && project.id !== pid) {
    setPid(project.id)
    api.tasks(project.id).then((d) => setTasks(d.tasks)).catch(() => {})
  }

  const color = { running: 'text-accent', completed: 'text-green-400', paused: 'text-yellow-400', failed: 'text-red-400', cancelled: 'text-ink-400' }

  return (
    <div className="h-full flex flex-col">
      <div className="px-3 h-9 flex items-center border-b border-ink-700 text-xs uppercase tracking-wider text-ink-400">Agent Tasks</div>
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {tasks.length === 0 && <div className="text-sm text-ink-600">No agent tasks yet.</div>}
        {tasks.map((t) => (
          <div key={t.id} className="bg-ink-850 border border-ink-700 rounded p-2 text-xs">
            <div className="flex items-center justify-between">
              <span className={`uppercase ${color[t.status] || 'text-ink-300'}`}>{t.status}</span>
              <span className="text-ink-600">{new Date(t.created_at * 1000).toLocaleTimeString()}</span>
            </div>
            <div className="text-ink-200 mt-1">{t.instruction}</div>
            {t.plan && <div className="text-ink-500 mt-1">Plan: {t.plan}</div>}
            {t.error && <div className="text-red-300 mt-1">{t.error}</div>}
          </div>
        ))}
      </div>
    </div>
  )
}

export function ProblemsPanel() {
  return (
    <div className="h-full flex flex-col">
      <div className="px-3 h-9 flex items-center border-b border-ink-700 text-xs uppercase tracking-wider text-ink-400">Problems</div>
      <div className="p-3 text-xs text-ink-600 flex items-center gap-2">
        <Bug size={13} /> Problems view: agent errors and failed commands appear here. Run tests via the Agent or Terminal; failures are reported in the task stream.
      </div>
    </div>
  )
}
