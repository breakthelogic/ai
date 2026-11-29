import { useState } from 'react'
import {
  Check, FolderOpen, MessageSquare, Pencil, SquarePen, Terminal, Trash2,
} from 'lucide-react'
import { api } from '../services/api'
import { useStudio } from '../services/store'

function ProviderStatus() {
  const { providers, selectedProvider, setSelectedProvider } = useStudio()
  return (
    <div className="border-t border-ink-800 px-3 py-3">
      <div className="text-[11px] uppercase tracking-wider text-ink-600 mb-2">AI Providers</div>
      <div className="space-y-1">
        <button
          onClick={() => setSelectedProvider('')}
          className={`w-full flex items-center justify-between text-xs rounded px-2 py-1.5 ${!selectedProvider ? 'bg-ink-800 text-accent' : 'text-ink-300 hover:bg-ink-800'}`}
        >
          <span>Auto (free fallback)</span>
          {!selectedProvider && <Check size={13} />}
        </button>
        {providers.map((p) => {
          const active = selectedProvider.split('::')[0] === p.id
          const dot = !p.configured ? 'bg-ink-600'
            : p.status === 'ok' ? 'bg-green-500'
            : p.status === 'cooldown' ? 'bg-yellow-500' : 'bg-ink-600'
          return (
            <button
              key={p.id}
              disabled={!p.configured}
              onClick={() => setSelectedProvider(p.id)}
              className={`w-full flex items-center justify-between text-xs rounded px-2 py-1.5 ${active ? 'bg-ink-800 text-accent' : 'text-ink-300 hover:bg-ink-800'} ${!p.configured ? 'opacity-40' : ''}`}
              title={p.last_error || p.status}
            >
              <span className="flex items-center gap-2 min-w-0">
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dot}`} />
                <span className="truncate">{p.name}</span>
              </span>
              <span className="text-[10px] text-ink-600">{p.configured ? p.status : 'no key'}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function ProjectPicker() {
  const { projects, project, selectProject, createProject } = useStudio()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  return (
    <div className="px-3 pt-3">
      <div className="text-[11px] uppercase tracking-wider text-ink-600 mb-2">Project</div>
      <div className="relative">
        <button
          onClick={() => setOpen(!open)}
          className="w-full flex items-center gap-2 text-sm bg-ink-850 border border-ink-700 hover:border-ink-600 rounded-lg px-2.5 py-2"
        >
          <FolderOpen size={14} className="text-accent shrink-0" />
          <span className="truncate flex-1 text-left">{project ? project.name : 'No project'}</span>
        </button>
        {open && (
          <div className="absolute left-0 right-0 top-full mt-1 bg-ink-800 border border-ink-700 rounded-lg shadow-xl z-30 py-1 text-sm">
            {projects.map((p) => (
              <button
                key={p.id}
                onClick={() => { selectProject(p); setOpen(false) }}
                className={`w-full text-left px-3 py-1.5 hover:bg-ink-700 truncate ${project?.id === p.id ? 'text-accent' : ''}`}
              >
                {p.name}
              </button>
            ))}
            <div className="border-t border-ink-700 p-2 flex gap-1.5">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && name.trim()) {
                    createProject(name.trim())
                    setName('')
                    setOpen(false)
                  }
                }}
                placeholder="New project name"
                className="flex-1 min-w-0 bg-ink-850 border border-ink-600 rounded px-2 py-1 text-xs"
              />
              <button
                onClick={() => { if (name.trim()) { createProject(name.trim()); setName(''); setOpen(false) } }}
                className="bg-accent-dim hover:bg-accent text-ink-950 rounded px-2 text-xs font-medium"
              >
                Add
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default function Sidebar({ onOpenWorkspace }) {
  const {
    conversations, setConversations, conversationId, setConversationId,
    setMessages, setEvents, setRunning, setCurrentTask, notify,
  } = useStudio()
  const [renaming, setRenaming] = useState(null)
  const [renameValue, setRenameValue] = useState('')

  const newChat = () => {
    setConversationId(null)
    setMessages([])
    setEvents([])
    setRunning(false)
    setCurrentTask(null)
  }

  const openConversation = async (id) => {
    try {
      const data = await api.getConversation(id)
      setConversationId(id)
      setMessages(data.messages)
      setEvents([])
      setRunning(false)
      setCurrentTask(null)
    } catch (e) {
      notify(`Cannot open conversation: ${e.message}`, 'error')
    }
  }

  const removeConversation = async (id) => {
    try {
      await api.deleteConversation(id)
      setConversations((prev) => prev.filter((c) => c.id !== id))
      if (conversationId === id) newChat()
    } catch (e) {
      notify(`Delete failed: ${e.message}`, 'error')
    }
  }

  const submitRename = async (id) => {
    const title = renameValue.trim()
    setRenaming(null)
    if (!title) return
    try {
      await api.renameConversation(id, title)
      setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, title } : c)))
    } catch (e) {
      notify(`Rename failed: ${e.message}`, 'error')
    }
  }

  return (
    <div className="h-full flex flex-col bg-ink-900">
      <div className="p-3">
        <button
          onClick={newChat}
          className="w-full flex items-center gap-2 bg-accent-dim hover:bg-accent text-ink-950 font-medium text-sm rounded-lg px-3 py-2"
        >
          <SquarePen size={15} /> New chat
        </button>
      </div>
      <ProjectPicker />
      <div className="flex-1 overflow-y-auto px-3 py-3 min-h-0">
        <div className="text-[11px] uppercase tracking-wider text-ink-600 mb-2">Recent</div>
        {conversations.length === 0 && (
          <div className="text-xs text-ink-600">No conversations yet.</div>
        )}
        <div className="space-y-0.5">
          {conversations.map((c) => (
            <div
              key={c.id}
              className={`group flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm cursor-pointer ${
                conversationId === c.id ? 'bg-ink-800 text-ink-100' : 'text-ink-300 hover:bg-ink-850'
              }`}
              onClick={() => openConversation(c.id)}
            >
              <MessageSquare size={13} className="shrink-0 text-ink-600" />
              {renaming === c.id ? (
                <input
                  autoFocus
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') submitRename(c.id)
                    if (e.key === 'Escape') setRenaming(null)
                  }}
                  className="flex-1 min-w-0 bg-ink-950 border border-ink-600 rounded px-1 text-xs"
                />
              ) : (
                <span className="flex-1 truncate">{c.title}</span>
              )}
              <button
                onClick={(e) => { e.stopPropagation(); setRenaming(c.id); setRenameValue(c.title) }}
                className="hidden group-hover:block text-ink-500 hover:text-ink-200"
                title="Rename"
              >
                <Pencil size={12} />
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); removeConversation(c.id) }}
                className="hidden group-hover:block text-ink-500 hover:text-red-400"
                title="Delete"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
      </div>
      <ProviderStatus />
      <div className="border-t border-ink-800 px-3 py-3">
        <button
          onClick={onOpenWorkspace}
          className="w-full flex items-center gap-2 text-xs text-ink-400 hover:text-ink-200 rounded-lg px-2 py-1.5 hover:bg-ink-800"
          title="Open the advanced workspace (file editor, terminal, git)"
        >
          <Terminal size={13} /> Advanced workspace
        </button>
      </div>
    </div>
  )
}
