import { useCallback, useEffect, useRef, useState } from 'react'
import { Bot, MessageSquare, Send, Square, ShieldAlert, Cpu, ChevronDown } from 'lucide-react'
import { api, agentSocket } from '../services/api'
import { useStudio } from '../services/store'

function ProviderSelector() {
  const { providers, selectedProvider, setSelectedProvider } = useStudio()
  const [open, setOpen] = useState(false)
  const current = providers.find((p) => p.id === selectedProvider.split('::')[0])
  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1.5 text-xs bg-ink-800 border border-ink-600 rounded px-2 py-1 hover:border-accent"
      >
        <Cpu size={12} className="text-accent" />
        <span>{current ? current.name : 'Auto (free fallback)'}</span>
        <ChevronDown size={12} />
      </button>
      {open && (
        <div className="absolute right-0 top-8 w-72 bg-ink-800 border border-ink-600 rounded shadow-xl z-40 text-xs">
          <button
            className="w-full text-left px-3 py-2 hover:bg-ink-700"
            onClick={() => { setSelectedProvider(''); setOpen(false) }}
          >
            Auto — free provider fallback chain
          </button>
          {providers.map((p) => (
            <div key={p.id} className="border-t border-ink-700">
              <button
                className={`w-full text-left px-3 py-2 hover:bg-ink-700 ${!p.configured ? 'opacity-40' : ''}`}
                disabled={!p.configured}
                onClick={() => { setSelectedProvider(p.id); setOpen(false) }}
              >
                <div className="flex items-center justify-between">
                  <span>{p.name}</span>
                  <span className={p.status === 'ok' ? 'text-green-400' : p.status === 'cooldown' ? 'text-yellow-400' : 'text-ink-400'}>
                    {p.configured ? p.status : 'no key'}
                  </span>
                </div>
                {p.last_error && <div className="text-ink-600 truncate">{p.last_error}</div>}
              </button>
              {selectedProvider === p.id && p.models.length > 0 && (
                <div className="pb-2">
                  {p.models.map((m) => (
                    <button
                      key={m}
                      className={`w-full text-left px-6 py-1 hover:bg-ink-700 ${selectedProvider === `${p.id}::${m}` ? 'text-accent' : 'text-ink-400'}`}
                      onClick={() => { setSelectedProvider(`${p.id}::${m}`); setOpen(false) }}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default function ChatPanel() {
  const { project, conversationId, setConversationId, conversations, setConversations, notify, refreshTree, selectedProvider } = useStudio()
  const [mode, setMode] = useState('agent')
  const [input, setInput] = useState('')
  const [events, setEvents] = useState([])
  const [running, setRunning] = useState(false)
  const [pendingApproval, setPendingApproval] = useState(null)
  const [providerInfo, setProviderInfo] = useState(null)
  const scrollRef = useRef(null)
  const wsRef = useRef(null)

  useEffect(() => {
    if (!project) return
    api.conversations(project.id).then((d) => setConversations(d.conversations)).catch(() => {})
  }, [project, setConversations])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight })
  }, [events])

  const push = useCallback((ev) => {
    if (ev.type === 'approval_required') setPendingApproval(ev)
    if (ev.type === 'provider_used') setProviderInfo(`${ev.provider} / ${ev.model}`)
    if (ev.type === 'provider_fallback') setProviderInfo(`fallback after ${ev.provider} error`)
    if (ev.type === 'finish' || ev.type === 'paused' || ev.type === 'cancelled' || ev.type === 'error') setRunning(false)
    if (ev.type === 'finish' || ev.type === 'tool_result' && ['write_file', 'delete_file', 'rename'].includes(ev.action)) refreshTree()
    setEvents((prev) => [...prev, ev])
  }, [refreshTree])

  const send = async () => {
    if (!project || !input.trim() || running) return
    const instruction = input.trim()
    setInput('')
    setEvents([])
    setPendingApproval(null)
    if (mode === 'chat') {
      setEvents([{ type: 'user', message: instruction }])
      setRunning(true)
      try {
        let cid = conversationId
        if (!cid) {
          const { conversation } = await api.createConversation(project.id, instruction.slice(0, 60))
          cid = conversation.id
          setConversationId(cid)
        }
        const res = await api.directChat(cid, instruction, selectedProvider || undefined)
        setProviderInfo(`${res.provider} / ${res.model}`)
        setEvents((prev) => [...prev, { type: 'assistant', message: res.content }])
      } catch (e) {
        setEvents((prev) => [...prev, { type: 'error', message: e.message }])
      }
      setRunning(false)
      return
    }
    try {
      const { task, conversation_id } = await api.runAgent(project.id, instruction, conversationId, selectedProvider || undefined)
      setConversationId(conversation_id)
      setRunning(true)
      wsRef.current?.close()
      wsRef.current = agentSocket(task.id, push, () => setRunning(false))
    } catch (e) {
      notify(e.message, 'error')
    }
  }

  const decide = async (approved) => {
    if (!pendingApproval) return
    try { await api.approve(pendingApproval.task_id, approved) } catch (e) { notify(e.message, 'error') }
    setEvents((prev) => [...prev, { type: 'info', message: approved ? 'Approved.' : 'Rejected.' }])
    setPendingApproval(null)
  }

  const cancel = () => {
    wsRef.current?.close()
    setRunning(false)
    setEvents((prev) => [...prev, { type: 'info', message: 'Disconnected from stream (task keeps its state in memory).' }])
  }

  return (
    <div className="h-full flex flex-col bg-ink-900">
      <div className="h-9 flex items-center justify-between px-3 border-b border-ink-700">
        <div className="flex items-center gap-2">
          <button onClick={() => setMode('agent')} className={`flex items-center gap-1 text-xs px-2 py-1 rounded ${mode === 'agent' ? 'bg-ink-700 text-accent' : 'text-ink-400 hover:text-ink-200'}`}>
            <Bot size={13} /> Agent
          </button>
          <button onClick={() => setMode('chat')} className={`flex items-center gap-1 text-xs px-2 py-1 rounded ${mode === 'chat' ? 'bg-ink-700 text-accent' : 'text-ink-400 hover:text-ink-200'}`}>
            <MessageSquare size={13} /> Chat
          </button>
        </div>
        <ProviderSelector />
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-2.5 text-sm">
        {events.length === 0 && (
          <div className="text-ink-600 text-xs leading-5">
            {mode === 'agent'
              ? 'Agent mode: the AI plans and works directly on your project files — plan, edits, commands (with approval), tests, and a verified summary.'
              : 'Chat mode: quick questions answered by your selected free provider. No tools.'}
          </div>
        )}
        {events.map((ev, i) => {
          switch (ev.type) {
            case 'user': return <div key={i} className="text-ink-100 bg-ink-800 rounded px-3 py-2">{ev.message}</div>
            case 'assistant': return <div key={i} className="text-ink-200 whitespace-pre-wrap border-l-2 border-accent pl-3">{ev.message}</div>
            case 'plan': return (
              <div key={i} className="bg-ink-850 border border-ink-700 rounded p-2.5">
                <div className="text-accent text-xs uppercase tracking-wide mb-1.5">Plan</div>
                <ol className="list-decimal ml-4 space-y-0.5 text-ink-300">{ev.steps.map((s, j) => <li key={j}>{s}</li>)}</ol>
              </div>
            )
            case 'thought': return <div key={i} className="text-ink-400 italic text-xs">{ev.thought}</div>
            case 'tool_use': return (
              <div key={i} className="text-xs font-mono text-ink-300 bg-ink-850 rounded px-2 py-1">
                <span className="text-accent">{ev.action}</span> {JSON.stringify(ev.args)}
              </div>
            )
            case 'tool_result': return (
              <div key={i} className={`text-xs font-mono rounded px-2 py-1 max-h-32 overflow-y-auto whitespace-pre-wrap ${ev.ok ? 'text-ink-400 bg-ink-850' : 'text-red-300 bg-red-950/40'}`}>
                {ev.result}
              </div>
            )
            case 'provider_used': return <div key={i} className="text-[11px] text-ink-600">via {ev.provider} · {ev.model}</div>
            case 'provider_fallback': return <div key={i} className="text-[11px] text-yellow-400">{ev.provider}: {ev.error} — trying next free provider…</div>
            case 'approval_required': return (
              <div key={i} className="bg-yellow-950/40 border border-yellow-700 rounded p-2.5">
                <div className="flex items-center gap-1.5 text-yellow-300 text-xs font-medium mb-1"><ShieldAlert size={13} /> Approval required</div>
                <div className="font-mono text-xs text-ink-200 mb-1">{ev.command}</div>
                <div className="text-ink-400 text-xs mb-2">{ev.reason}</div>
                <div className="flex gap-2">
                  <button onClick={() => decide(true)} className="px-2.5 py-1 text-xs rounded bg-accent-dim hover:bg-accent text-ink-950 font-medium">Approve</button>
                  <button onClick={() => decide(false)} className="px-2.5 py-1 text-xs rounded bg-ink-700 hover:bg-ink-600">Reject</button>
                </div>
              </div>
            )
            case 'finish': return (
              <div key={i} className="bg-ink-850 border border-green-800 rounded p-2.5 whitespace-pre-wrap text-ink-200">
                <div className="text-green-400 text-xs uppercase tracking-wide mb-1">Done</div>{ev.summary}
              </div>
            )
            case 'paused': return (
              <div key={i} className="bg-ink-850 border border-yellow-700 rounded p-2.5 text-xs whitespace-pre-wrap">
                <div className="text-yellow-400 uppercase tracking-wide mb-1">Paused — no free provider available</div>{ev.reason}
              </div>
            )
            case 'error': return <div key={i} className="text-red-300 text-xs bg-red-950/40 rounded px-2 py-1">{ev.message}</div>
            case 'info': return <div key={i} className="text-ink-500 text-xs">{ev.message}</div>
            default: return null
          }
        })}
        {running && mode === 'agent' && (
          <div className="flex items-center gap-2 text-xs text-ink-500">
            <span className="animate-pulse text-accent">●</span> agent working… <button onClick={cancel} className="underline hover:text-ink-300">disconnect</button>
          </div>
        )}
      </div>

      <div className="p-3 border-t border-ink-700">
        {providerInfo && <div className="text-[11px] text-ink-600 mb-1.5">{providerInfo}</div>}
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
            rows={2}
            placeholder={project ? 'Describe a task… (Enter to send, Shift+Enter for newline)' : 'Select a project first'}
            disabled={!project || running}
            className="flex-1 bg-ink-850 border border-ink-600 rounded px-2.5 py-2 text-sm resize-none focus:border-accent disabled:opacity-50"
          />
          <button
            onClick={send}
            disabled={!project || running || !input.trim()}
            className="bg-accent-dim hover:bg-accent disabled:opacity-40 text-ink-950 rounded p-2 h-9 w-9 flex items-center justify-center"
            title="Send"
          >
            {running ? <Square size={14} /> : <Send size={15} />}
          </button>
        </div>
      </div>
    </div>
  )
}
