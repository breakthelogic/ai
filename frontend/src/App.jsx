import { useCallback, useEffect, useMemo, useState } from 'react'
import { StudioContext } from './services/store'
import { api } from './services/api'
import WorkspaceLayout from './layouts/WorkspaceLayout.jsx'

export default function App() {
  const [backendOk, setBackendOk] = useState(false)
  const [projects, setProjects] = useState([])
  const [project, setProject] = useState(null)
  const [tree, setTree] = useState([])
  const [tabs, setTabs] = useState([])
  const [activeTab, setActiveTab] = useState(null)
  const [proversations, setConversations] = useState([])
  const [conversationId, setConversationId] = useState(null)
  const [providers, setProviders] = useState([])
  const [selectedProvider, setSelectedProvider] = useState('')
  const [sidebarView, setSidebarView] = useState('files')
  const [bottomTab, setBottomTab] = useState('terminal')
  const [bottomOpen, setBottomOpen] = useState(true)
  const [agentPanelOpen, setAgentPanelOpen] = useState(true)
  const [toast, setToast] = useState(null)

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
      if (!selectedProvider) setSelectedProvider(data.selected || '')
    } catch { /* backend unreachable */ }
  }, [selectedProvider])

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
    if (project) refreshTree(project.id)
  }, [project, refreshTree])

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

  const value = useMemo(() => ({
    backendOk, projects, project, tree, tabs, activeTab,
    conversations: proversations, conversationId,
    providers, selectedProvider,
    sidebarView, bottomTab, bottomOpen, agentPanelOpen, toast,
    setSidebarView, setBottomTab, setBottomOpen, setAgentPanelOpen,
    setConversationId, setConversations, setSelectedProvider,
    notify, refreshTree, refreshProviders, refreshProjects,
    openFile, closeTab, updateTab, saveTab, selectProject, createProject, setProject, setActiveTab,
  }), [
    backendOk, projects, project, tree, tabs, activeTab, proversations, conversationId,
    providers, selectedProvider, sidebarView, bottomTab, bottomOpen, agentPanelOpen, toast,
    notify, refreshTree, refreshProviders, refreshProjects, openFile, closeTab, updateTab, saveTab, selectProject, createProject,
  ])

  return (
    <StudioContext.Provider value={value}>
      <WorkspaceLayout />
    </StudioContext.Provider>
  )
}
