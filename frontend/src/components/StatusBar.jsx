import { Circle, Cpu, Folder } from 'lucide-react'
import { useStudio } from '../services/store'

export default function StatusBar() {
  const { backendOk, project, providers, selectedProvider, notify } = useStudio()
  const current = providers.find((p) => p.id === selectedProvider.split('::')[0])
  const statusColor = current
    ? current.status === 'ok' ? 'text-green-400'
      : current.status === 'cooldown' ? 'text-yellow-400'
        : current.status === 'unknown' ? 'text-ink-400'
          : 'text-red-400'
    : 'text-ink-400'

  return (
    <div className="h-6 bg-ink-900 border-t border-ink-700 flex items-center justify-between px-3 text-xs">
      <div className="flex items-center gap-4">
        <span className={`flex items-center gap-1.5 ${backendOk ? 'text-ink-300' : 'text-red-400'}`}>
          <Circle size={8} fill="currentColor" /> Backend {backendOk ? 'ready' : 'offline'}
        </span>
        {project && (
          <span className="flex items-center gap-1.5 text-ink-400">
            <Folder size={12} /> {project.name}
          </span>
        )}
      </div>
      <div className="flex items-center gap-4">
        <button
          className="flex items-center gap-1.5 hover:text-ink-100"
          onClick={() => notify('Switch provider from the AI panel dropdown', 'info')}
        >
          <Cpu size={12} />
          <span className={statusColor}>{current ? `${current.name}` : 'No provider selected'}</span>
          <span className="text-ink-400">— free tiers only</span>
        </button>
      </div>
    </div>
  )
}
