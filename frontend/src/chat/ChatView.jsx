import { useEffect, useRef } from 'react'
import {
  AlertTriangle, Bot, CheckCircle2, PauseCircle, Play, RefreshCw,
  ShieldAlert, Sparkles, User, FileCode2,
} from 'lucide-react'
import Markdown from './Markdown.jsx'
import { useStudio } from '../services/store'

const SUGGESTIONS = [
  'Build a personal portfolio website with HTML, CSS and JavaScript',
  'Create a FastAPI REST API with CRUD endpoints and tests',
  'Write a Python script that organizes files in a folder by type',
  'Make a responsive landing page with a dark theme',
]

function EventRow({ ev, onDecide }) {
  switch (ev.type) {
    case 'plan':
      return (
        <div className="rounded-xl border border-ink-700 bg-ink-850 p-3">
          <div className="flex items-center gap-1.5 text-accent text-xs uppercase tracking-wide mb-2">
            <Sparkles size={12} /> Plan
          </div>
          <ol className="list-decimal ml-4 space-y-0.5 text-sm text-ink-300">
            {ev.steps.map((s, j) => <li key={j}>{s}</li>)}
          </ol>
        </div>
      )
    case 'thought':
      return <div className="text-xs italic text-ink-500 pl-1">{ev.thought}</div>
    case 'tool_use':
      return (
        <div className="flex items-center gap-2 text-xs font-mono text-ink-400 bg-ink-850 rounded-lg px-2.5 py-1.5">
          <FileCode2 size={12} className="text-accent shrink-0" />
          <span className="text-accent">{ev.action}</span>
          <span className="truncate">{JSON.stringify(ev.args)}</span>
        </div>
      )
    case 'tool_result':
      return (
        <div className={`text-xs font-mono rounded-lg px-2.5 py-1.5 max-h-40 overflow-y-auto whitespace-pre-wrap ${
          ev.ok ? 'text-ink-400 bg-ink-850/60' : 'text-red-300 bg-red-950/40'
        }`}>
          {ev.result}
        </div>
      )
    case 'provider_used':
      return <div className="text-[11px] text-ink-600 pl-1">via {ev.provider} · {ev.model}</div>
    case 'provider_fallback':
      return (
        <div className="flex items-center gap-1.5 text-[11px] text-yellow-400 pl-1">
          <RefreshCw size={11} /> {ev.provider}: {ev.error} — trying next free provider…
        </div>
      )
    case 'approval_required':
      return (
        <div className="rounded-xl border border-yellow-700/70 bg-yellow-950/30 p-3">
          <div className="flex items-center gap-1.5 text-yellow-300 text-sm font-medium mb-1.5">
            <ShieldAlert size={14} /> Approval required
          </div>
          <div className="font-mono text-xs text-ink-200 mb-1 break-all">{ev.command}</div>
          <div className="text-ink-400 text-xs mb-2.5">{ev.reason}</div>
          <div className="flex gap-2">
            <button
              onClick={() => onDecide(true)}
              className="px-3 py-1.5 text-xs rounded-lg bg-accent-dim hover:bg-accent text-ink-950 font-medium"
            >
              Approve
            </button>
            <button
              onClick={() => onDecide(false)}
              className="px-3 py-1.5 text-xs rounded-lg bg-ink-700 hover:bg-ink-600"
            >
              Reject
            </button>
          </div>
        </div>
      )
    case 'paused':
      return (
        <div className="rounded-xl border border-yellow-700/70 bg-ink-850 p-3 text-sm whitespace-pre-wrap">
          <div className="flex items-center gap-1.5 text-yellow-400 text-xs uppercase tracking-wide mb-1">
            <PauseCircle size={13} /> Paused — no free provider available
          </div>
          {ev.reason}
        </div>
      )
    case 'error':
      return (
        <div className="flex items-start gap-1.5 text-sm text-red-300 bg-red-950/40 rounded-lg px-2.5 py-1.5">
          <AlertTriangle size={13} className="mt-0.5 shrink-0" /> {ev.message}
        </div>
      )
    case 'finish':
      return (
        <div className="rounded-xl border border-green-800/70 bg-ink-850 p-3 text-sm whitespace-pre-wrap">
          <div className="flex items-center gap-1.5 text-green-400 text-xs uppercase tracking-wide mb-1">
            <CheckCircle2 size={13} /> Done
          </div>
          {ev.summary}
        </div>
      )
    case 'cancelled':
      return (
        <div className="rounded-xl border border-yellow-700/70 bg-ink-850 p-3 text-sm">
          <div className="flex items-center gap-1.5 text-yellow-400 text-xs uppercase tracking-wide mb-1">
            <PauseCircle size={13} /> Task cancelled
          </div>
          You can resume this task or send a new message.
        </div>
      )
    case 'info':
      return <div className="text-xs text-ink-500 pl-1">{ev.message}</div>
    default:
      return null
  }
}

function MessageBubble({ role, content }) {
  const isUser = role === 'user'
  return (
    <div className={`flex gap-3 ${isUser ? 'justify-end' : ''}`}>
      {!isUser && (
        <div className="w-7 h-7 rounded-lg bg-accent-dim/30 border border-accent-dim flex items-center justify-center shrink-0 mt-0.5">
          <Bot size={15} className="text-accent" />
        </div>
      )}
      <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
        isUser ? 'bg-accent-dim/25 border border-accent-dim/40 text-ink-100' : 'bg-ink-850 border border-ink-700 text-ink-200'
      }`}>
        {isUser ? <div className="whitespace-pre-wrap">{content}</div> : <Markdown text={content} />}
      </div>
      {isUser && (
        <div className="w-7 h-7 rounded-lg bg-ink-700 flex items-center justify-center shrink-0 mt-0.5">
          <User size={14} className="text-ink-300" />
        </div>
      )}
    </div>
  )
}

function TaskProgress({ plan, step }) {
  const total = plan.length
  return (
    <div className="flex items-center gap-2 text-xs text-ink-400 pl-1">
      <span className="flex gap-1">
        <span className="w-1.5 h-1.5 rounded-full bg-accent animate-bounce" style={{ animationDelay: '0ms' }} />
        <span className="w-1.5 h-1.5 rounded-full bg-accent animate-bounce" style={{ animationDelay: '120ms' }} />
        <span className="w-1.5 h-1.5 rounded-full bg-accent animate-bounce" style={{ animationDelay: '240ms' }} />
      </span>
      <span>working{total ? ` · step ${step > total ? total : step}/${total}` : ''}</span>
    </div>
  )
}

export default function ChatView() {
  const {
    messages, events, running, pendingApproval, plan, step, currentTask,
    approve, resume, setInput,
  } = useStudio()
  const bottomRef = useRef(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, events, running])

  const showSuggestions = messages.length === 0 && events.length === 0 && !running

  return (
    <div className="flex-1 overflow-y-auto min-h-0">
      <div className="max-w-3xl mx-auto px-4 py-6 space-y-3">
        {showSuggestions && (
          <div className="pt-10 pb-4 text-center space-y-6">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-accent-dim/20 border border-accent-dim/50 flex items-center justify-center">
              <Bot size={28} className="text-accent" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-ink-100">What should we build today?</h2>
              <p className="text-sm text-ink-400 mt-1.5 max-w-md mx-auto">
                Describe a website, app, script, API or fix — SAIKOT AI plans, writes the files,
                runs and tests them, and hands you the finished project.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-left">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => setInput(s)}
                  className="text-xs text-ink-300 border border-ink-700 hover:border-accent/60 hover:text-ink-100 rounded-xl px-3 py-2.5 bg-ink-850/50"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => (
          <MessageBubble key={m.id} role={m.role} content={m.content} />
        ))}

        {events.map((ev, i) => <EventRow key={`e${i}`} ev={ev} onDecide={approve} />)}

        {running && <TaskProgress plan={plan} step={step} />}

        {!running && ['paused', 'cancelled', 'failed', 'max_steps_reached'].includes(currentTask?.status) && (
          <div className="flex justify-start">
            <button
              onClick={resume}
              className="flex items-center gap-1.5 text-xs rounded-lg border border-accent-dim text-accent hover:bg-accent-dim/20 px-3 py-1.5"
            >
              <Play size={12} /> Resume task{currentTask?.status === 'paused' ? ' (paused)' : ''}
            </button>
          </div>
        )}

        <div ref={bottomRef} />
      </div>
    </div>
  )
}
