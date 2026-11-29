import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MessageCircle } from 'lucide-react'
import { StudioContext } from './services/store'
import { api, agentSocket } from './services/api'
import ChatApp from './chat/ChatApp.jsx'
import WorkspaceLayout from './layouts/WorkspaceLayout.jsx'

export default function App() {
  const [backendOk, setBackendOk] = useState(false)
  const [projects, setProjects] = useState([])
  const [project, setProject] = useState(null)
  const [tree, setTree] = useState([])
  const [tabs, setTabs] = useState([])
  const [activeTab, setActiveTab] = useState(null)
  const [conversations, setConversations] = useState([])
  const [conversationId, setConversationId] = useState(null)
  const [messages, setMessages] = useState([])
  const [providers, setProviders] = useState([])
  const [selectedProvider, setSelectedProvider] = useState('')
  const [sidebarView, setSidebarView] = useState('files')
  const [bottomTab, setBottomTab] = useState('terminal')
  const [bottomOpen, setBottomOpen] = useState(true)
  const [agentPanelOpen, setAgentPanelOpen] = useState(true)
  const [toast, setToast] = useState(null)

  // chat-first UI state
  const [view, setView] = useState('chat')
  const [mode, setMode] = useState('agent')
  const [input, setInput] = useState('')
  const [events, setEvents] = useState([])
  const [running, setRunning] = useState(false)
  const [pendingApproval, setPendingApproval] = useState(null)
  const [plan, setPlan] = useState([])
  const [step, setStep] = useState(0)
  const [currentTask, setCurrentTask] = useState(null)
  const [attachments, setAttachments] = useState([])
  const [filesOpen, setFilesOpen] = useState(false)
  const [newFileCount, setNewFileCount] = useState(0)
  const wsRef = useRef(null)
  const providerRef = useRef('')
  providerRef.current = selectedProvider

  const notify = useCallback((message, kind = 'info') => {
    setToast({ message, kind, id: Date.now() })
    setTimeout(() => setToast(null), 4000)
  }, [])

  const refreshTree = useCallback(async (pid) => {
    const id = pid || project?.id
    if (!id) return
    try {
      const data = await api.tree(id)
      setTree(data.tree)
    } catch (e) {
      notify(`Tree refresh failed: ${e.message}`, 'error')
    }
  }, [project, notify])

  const refreshProjects = useCallback(async () => {
    try {
      const data = await api.listProjects()
      setProjects(data.projects)
      return data.projects
    } catch (e) {
      notify(`Cannot reach backend: ${e.message}`, 'error')
      return []
    }
  }, [notify])

  const refreshProviders = useCallback(async () => {
    try {
      const data = await api.providers()
      setProviders(data.providers)
    } catch { /* backend unreachable */ }
  }, [])

  const refreshConversations = useCallback(async (pid) => {
    const id = pid || project?.id
    if (!id) { setConversations([]); return }
    try {
      const data = await api.conversations(id)
      setConversations(data.conversations)
    } catch { /* ignore */ }
  }, [project])

  useEffect(() => {
    (async () => {
      try {
        await api.health()
        setBackendOk(true)
        const list = await refreshProjects()
        if (list.length > 0) setProject(list[0])
        await refreshProviders()
      } catch (e) {
        notify(`Backend unreachable: ${e.message}`, 'error')
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (project) {
      refreshTree(project.id)
      refreshConversations(project.id)
    }
  }, [project, refreshTree, refreshConversations])

  const openFile = useCallback(async (path) => {
    if (!project) return
    const existing = tabs.find((t) => t.path === path)
    if (existing) { setActiveTab(path); return }
    try {
      const { content } = await api.readFile(project.id, path)
      setTabs((prev) => [...prev, { path, content, saved: content, dirty: false }])
      setActiveTab(path)
    } catch (e) {
      notify(`Cannot open ${path}: ${e.message}`, 'error')
    }
  }, [project, tabs, notify])

  const closeTab = useCallback((path) => {
    setTabs((prev) => prev.filter((t) => t.path !== path))
    setActiveTab((cur) => {
      if (cur !== path) return cur
      const remaining = tabs.filter((t) => t.path !== path)
      return remaining.length ? remaining[remaining.length - 1].path : null
    })
  }, [tabs])

  const updateTab = useCallback((path, content) => {
    setTabs((prev) => prev.map((t) => (t.path === path ? { ...t, content, dirty: content !== t.saved } : t)))
  }, [])

  const saveTab = useCallback(async (path, content) => {
    if (!project) return
    try {
      await api.writeFile(project.id, path, content)
      setTabs((prev) => prev.map((t) => (t.path === path ? { ...t, saved: content, dirty: false } : t)))
      refreshTree()
      notify(`Saved ${path}`)
    } catch (e) {
      notify(`Save failed: ${e.message}`, 'error')
    }
  }, [project, refreshTree, notify])

  const selectProject = useCallback(async (p) => {
    setProject(p)
    setTabs([])
    setActiveTab(null)
    setConversationId(null)
    setConversations([])
    setMessages([])
    setEvents([])
    setRunning(false)
    setCurrentTask(null)
    setAttachments([])
    setNewFileCount(0)
  }, [])

  const createProject = useCallback(async (name, path) => {
    try {
      const { project: p } = await api.createProject(name, path)
      await refreshProjects()
      selectProject(p)
      notify(`Project '${p.name}' ready`)
    } catch (e) {
      notify(`Create failed: ${e.message}`, 'error')
    }
  }, [refreshProjects, selectProject, notify])

  // ---------- chat send / stream ----------

  const detachStream = useCallback(() => {
    wsRef.current?.close()
    wsRef.current = null
    setRunning(false)
  }, [])

  const push = useCallback((ev) => {
    if (ev.type === 'plan') { setPlan(ev.steps || []); setStep(0) }
    if (ev.type === 'approval_required') setPendingApproval(ev)
    if (ev.type === 'tool_use') setStep(ev.step || 0)
    if (['write_file', 'delete_file', 'rename'].includes(ev.action) && ev.type === 'tool_result' && ev.ok) {
      setNewFileCount((n) => n + 1)
      setFilesOpen(true)
      refreshTree()
    }
    if (['finish', 'paused', 'cancelled', 'error'].includes(ev.type)) setRunning(false)
    setEvents((prev) => [...prev, ev])
  }, [refreshTree])

  const send = useCallback(async () => {
    if (!project || !input.trim() || running) return
    const instruction = input.trim()
    const notes = attachments.length ? `\n\n[Attached files: ${attachments.join(', ')}]` : ''
    setInput('')
    setAttachments([])
    setPlan([])
    setStep(0)
    setPendingApproval(null)

    try {
      let cid = conversationId
      if (!cid) {
        const { conversation } = await api.createConversation(project.id, instruction.slice(0, 60))
        cid = conversation.id
        setConversationId(cid)
      }

      if (mode === 'chat') {
        setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', content: instruction }])
        setRunning(true)
        try {
          const res = await api.directChat(cid, instruction + notes, providerRef.current || undefined)
          setMessages((prev) => [...prev, { id: `a-${Date.now()}`, role: 'assistant', content: res.content }])
        } catch (e) {
          setEvents((prev) => [...prev, { type: 'error', message: e.message }])
        }
        setRunning(false)
        refreshConversations(project.id)
        return
      }

      const { task, conversation_id } = await api.runAgent(
        project.id, instruction + notes, conversationId, providerRef.current || undefined
      )
      setConversationId(conversation_id)
      setCurrentTask(task)
      setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', content: instruction }])
      setEvents([])
      setRunning(true)
      wsRef.current?.close()
      wsRef.current = agentSocket(task.id, push, () => setRunning(false))
      refreshConversations(project.id)
    } catch (e) {
      notify(e.message, 'error')
    }
  }, [project, input, running, mode, conversationId, attachments, push, notify, refreshConversations])

  const stop = useCallback(async () => {
    wsRef.current?.close()
    setRunning(false)
    if (currentTask?.id) {
      try { await api.cancelTask(currentTask.id) } catch { /* already stopped */ }
      setCurrentTask((prev) => (prev ? { ...prev, status: 'cancelled' } : prev))
    }
    setEvents((prev) => [...prev, { type: 'info', message: 'Task stopped. You can resume it or send a new message.' }])
  }, [currentTask])

  const resume = useCallback(async () => {
    if (!project || !currentTask?.id || running) return
    let cpStep = null
    try {
      const { checkpoint } = await api.checkpoint(currentTask.id)
      cpStep = checkpoint?.step ?? null
    } catch { /* no checkpoint */ }
    const instruction = `Resume your previous task "${currentTask.instruction}"` +
      (cpStep ? ` from checkpoint step ${cpStep}` : '') +
      '. Continue where you left off and complete it.'
    try {
      const { task } = await api.runAgent(
        project.id, instruction, conversationId, providerRef.current || undefined
      )
      setCurrentTask(task)
      setEvents([])
      setStep(0)
      setRunning(true)
      wsRef.current?.close()
      wsRef.current = agentSocket(task.id, push, () => setRunning(false))
    } catch (e) {
      notify(e.message, 'error')
    }
  }, [project, currentTask, running, conversationId, push, notify])

  const approve = useCallback(async (approved) => {
    if (!pendingApproval) return
    try { await api.approve(pendingApproval.task_id, approved) } catch (e) { notify(e.message, 'error') }
    setEvents((prev) => [...prev, { type: 'info', message: approved ? 'Approved.' : 'Rejected.' }])
    setPendingApproval(null)
  }, [pendingApproval, notify])

  const value = useMemo(() => ({
    backendOk, projects, project, tree, tabs, activeTab,
    conversations, conversationId, messages,
    providers, selectedProvider,
    sidebarView, bottomTab, bottomOpen, agentPanelOpen, toast,
    view, mode, input, events, running, pendingApproval, plan, step, currentTask,
    attachments, filesOpen, newFileCount,
    setSidebarView, setBottomTab, setBottomOpen, setAgentPanelOpen,
    setConversationId, setConversations, setMessages, setSelectedProvider,
    setView, setMode, setInput, setEvents, setRunning, setPlan, setStep,
    setCurrentTask, setAttachments, setFilesOpen, setNewFileCount,
    notify, refreshTree, refreshProviders, refreshProjects, refreshConversations,
    openFile, closeTab, updateTab, saveTab, selectProject, createProject, setProject, setActiveTab,
    send, stop, resume, approve, detachStream,
  }), [
    backendOk, projects, project, tree, tabs, activeTab, conversations, conversationId, messages,
    providers, selectedProvider, sidebarView, bottomTab, bottomOpen, agentPanelOpen, toast,
    view, mode, input, events, running, pendingApproval, plan, step, currentTask,
    attachments, filesOpen, newFileCount,
    notify, refreshTree, refreshProviders, refreshProjects, refreshConversations,
    openFile, closeTab, updateTab, saveTab, selectProject, createProject,
    send, stop, resume, approve, detachStream,
  ])

  return (
    <StudioContext.Provider value={value}>
      {view === 'chat' ? (
        <ChatApp onOpenWorkspace={() => setView('workspace')} />
      ) : (
        <>
          <WorkspaceLayout />
          <button
            onClick={() => setView('chat')}
            className="fixed bottom-10 left-4 z-50 flex items-center gap-1.5 bg-accent-dim hover:bg-accent text-ink-950 text-xs font-medium rounded-full px-3 py-2 shadow-xl"
            title="Back to chat"
          >
            <MessageCircle size={13} /> Back to chat
          </button>
        </>
      )}
    </StudioContext.Provider>
  )
}
