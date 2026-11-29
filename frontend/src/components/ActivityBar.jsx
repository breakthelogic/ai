import {
  Files, Search, GitBranch, Bot, TerminalSquare, Globe,
  ListChecks, ChevronDown, ChevronUp, Bug, UserPlus, Trash2,
} from 'lucide-react'
import { useState } from 'react'
import { useStudio } from '../services/store'
import { api } from '../services/api'

function SidebarButton({ icon: Icon, label, active, onClick }) {
  return (
    <button
      onClick={onClick}
      title={label}
      className={`w-11 h-11 flex items-center justify-center border-l-2 transition-colors ${
        active
          ? 'text-accent border-accent bg-ink-850'
          : 'text-ink-400 border-transparent hover:text-ink-300 hover:bg-ink-850'
      }`}
    >
      <Icon size={20} strokeWidth={1.6} />
    </button>
  )
}

export default function ActivityBar() {
  const {
    sidebarView, setSidebarView, bottomTab, setBottomTab, bottomOpen, setBottomOpen,
    project, refreshProjects, selectProject, createProject, notify,
  } = useStudio()
  const [projectMenu, setProjectMenu] = useState(false)
  const [newName, setNewName] = useState('')
  const [newPath, setNewPath] = useState('')

  const openBottom = (tab) => {
    setBottomTab(tab)
    setBottomOpen(true)
  }

  const handleCreate = async () => {
    if (!newName.trim()) return
    await createProject(newName.trim(), newPath.trim() || undefined)
    setNewName('')
    setNewPath('')
    setProjectMenu(false)
  }

  return (
    <div className="w-12 bg-ink-900 border-r border-ink-700 flex flex-col justify-between items-center">
      <div className="flex flex-col">
        <SidebarButton icon={Files} label="Explorer" active={sidebarView === 'files'} onClick={() => setSidebarView('files')} />
        <SidebarButton icon={Search} label="Search" active={sidebarView === 'search'} onClick={() => setSidebarView('search')} />
        <SidebarButton icon={GitBranch} label="Git" active={sidebarView === 'git'} onClick={() => setSidebarView('git')} />
        <SidebarButton icon={ListChecks} label="Agent Tasks" active={sidebarView === 'tasks'} onClick={() => setSidebarView('tasks')} />
        <SidebarButton icon={Bug} label="Problems" active={sidebarView === 'problems'} onClick={() => setSidebarView('problems')} />
      </div>
      <div className="flex flex-col relative">
        <SidebarButton icon={TerminalSquare} label="Terminal" active={bottomOpen && bottomTab === 'terminal'} onClick={() => openBottom('terminal')} />
        <SidebarButton icon={Globe} label="Browser Preview" active={bottomOpen && bottomTab === 'browser'} onClick={() => openBottom('browser')} />
        <SidebarButton
          icon={bottomOpen ? ChevronDown : ChevronUp}
          label={bottomOpen ? 'Hide panel' : 'Show panel'}
          onClick={() => setBottomOpen(!bottomOpen)}
        />
        <SidebarButton icon={UserPlus} label="Projects" active={projectMenu} onClick={() => setProjectMenu(!projectMenu)} />
        {projectMenu && (
          <div className="absolute bottom-0 left-12 w-72 bg-ink-800 border border-ink-600 rounded shadow-xl p-3 space-y-2 z-50">
            <div className="text-xs uppercase tracking-wide text-ink-400">Projects</div>
            <div className="max-h-40 overflow-y-auto space-y-1">
              {project && (
                <div className="flex items-center justify-between bg-ink-850 rounded px-2 py-1 text-sm">
                  <span className="text-accent">{project.name}</span>
                  <button
                    title="Remove from studio (files stay on disk)"
                    onClick={async () => {
                      await api.deleteProject(project.id)
                      await refreshProjects()
                      selectProject(null)
                    }}
                    className="text-ink-400 hover:text-red-400"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              )}
            </div>
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New project name"
              className="w-full bg-ink-900 border border-ink-600 rounded px-2 py-1.5 text-sm focus:border-accent"
            />
            <input
              value={newPath}
              onChange={(e) => setNewPath(e.target.value)}
              placeholder="Existing folder path (optional)"
              className="w-full bg-ink-900 border border-ink-600 rounded px-2 py-1.5 text-sm focus:border-accent"
            />
            <button onClick={handleCreate} className="w-full bg-accent-dim hover:bg-accent text-ink-950 font-medium rounded px-2 py-1.5 text-sm">
              Create / Register Project
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
