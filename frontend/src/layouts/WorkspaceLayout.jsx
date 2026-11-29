import ActivityBar from '../components/ActivityBar.jsx'
import StatusBar from '../components/StatusBar.jsx'
import FileExplorer from '../explorer/FileExplorer.jsx'
import EditorPane from '../editor/EditorPane.jsx'
import ChatPanel from '../ai-chat/ChatPanel.jsx'
import BottomPanel from '../workspace/BottomPanel.jsx'
import { SearchPanel, GitPanel, TasksPanel, ProblemsPanel } from '../workspace/SidePanels.jsx'
import { PanelRightClose, PanelRightOpen } from 'lucide-react'
import { useStudio } from '../services/store'

const VIEWS = {
  files: FileExplorer,
  search: SearchPanel,
  git: GitPanel,
  tasks: TasksPanel,
  problems: ProblemsPanel,
}

function Toast() {
  const { toast } = useStudio()
  if (!toast) return null
  return (
    <div className={`fixed bottom-10 right-4 z-50 px-3 py-2 rounded text-sm shadow-xl border ${
      toast.kind === 'error' ? 'bg-red-950 border-red-700 text-red-200' : 'bg-ink-800 border-ink-600 text-ink-200'
    }`}>
      {toast.message}
    </div>
  )
}

export default function WorkspaceLayout() {
  const { sidebarView, agentPanelOpen, setAgentPanelOpen } = useStudio()
  const SideView = VIEWS[sidebarView] || FileExplorer

  return (
    <div className="h-full flex flex-col">
      <div className="flex-1 flex min-h-0">
        <ActivityBar />
        <div className="w-64 bg-ink-900 border-r border-ink-700 min-w-0">
          <SideView />
        </div>
        <div className="flex-1 flex flex-col min-w-0">
          <div className="flex-1 min-h-0"><EditorPane /></div>
          <BottomPanel />
        </div>
        <div className={`border-l border-ink-700 flex flex-col bg-ink-900 ${agentPanelOpen ? 'w-[420px]' : 'w-0'}`}>
          {agentPanelOpen && <ChatPanel />}
        </div>
        <button
          onClick={() => setAgentPanelOpen(!agentPanelOpen)}
          title={agentPanelOpen ? 'Hide AI panel' : 'Show AI panel'}
          className="w-8 bg-ink-900 border-l border-ink-700 flex items-center justify-center text-ink-400 hover:text-accent"
        >
          {agentPanelOpen ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}
        </button>
      </div>
      <StatusBar />
      <Toast />
    </div>
  )
}
