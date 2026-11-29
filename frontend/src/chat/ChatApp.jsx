import { Bot, FolderOpen, PanelLeft, PanelRight } from 'lucide-react'
import { useState } from 'react'
import Sidebar from './Sidebar.jsx'
import ChatView from './ChatView.jsx'
import PromptInput from './PromptInput.jsx'
import FilesDrawer from './FilesDrawer.jsx'
import { useStudio } from '../services/store'

export default function ChatApp({ onOpenWorkspace }) {
  const { project, filesOpen, setFilesOpen, newFileCount, setNewFileCount } = useStudio()
  const [sidebarOpen, setSidebarOpen] = useState(true)

  const openFiles = () => {
    setNewFileCount(0)
    setFilesOpen(!filesOpen)
  }

  return (
    <div className="h-full flex bg-ink-950">
      {sidebarOpen && (
        <div className="w-64 border-r border-ink-800 shrink-0">
          <Sidebar onOpenWorkspace={onOpenWorkspace} />
        </div>
      )}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="h-12 flex items-center justify-between px-3 border-b border-ink-800 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="p-1.5 rounded-lg text-ink-400 hover:text-ink-100 hover:bg-ink-800"
              title={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
            >
              <PanelLeft size={16} />
            </button>
            <div className="flex items-center gap-1.5 min-w-0">
              <Bot size={15} className="text-accent shrink-0" />
              <span className="text-sm font-medium text-ink-200">SAIKOT AI</span>
              {project && (
                <span className="flex items-center gap-1 text-[11px] text-ink-500 border border-ink-700 rounded-full px-2 py-0.5 min-w-0">
                  <FolderOpen size={10} className="shrink-0" />
                  <span className="truncate max-w-[140px]">{project.name}</span>
                </span>
              )}
            </div>
          </div>
          <button
            onClick={openFiles}
            className={`relative flex items-center gap-1.5 text-xs rounded-lg px-2.5 py-1.5 border ${
              filesOpen ? 'border-accent/60 text-accent bg-accent-dim/10' : 'border-ink-700 text-ink-300 hover:border-accent/60 hover:text-ink-100'
            }`}
            title="Generated files, ZIP download, website preview"
          >
            <PanelRight size={13} />
            Files
            {newFileCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 bg-accent text-ink-950 text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
                {newFileCount > 9 ? '9+' : newFileCount}
              </span>
            )}
          </button>
        </div>
        <div className="flex-1 flex min-h-0">
          <div className="flex-1 flex flex-col min-w-0">
            <ChatView />
            <PromptInput />
          </div>
          {filesOpen && <FilesDrawer onClose={() => setFilesOpen(false)} />}
        </div>
      </div>
    </div>
  )
}
