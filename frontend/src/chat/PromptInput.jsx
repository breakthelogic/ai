import { useRef, useState } from 'react'
import { ArrowUp, Bot, FileText, MessageSquare, Paperclip, Square, X } from 'lucide-react'
import { api } from '../services/api'
import { useStudio } from '../services/store'

export default function PromptInput() {
  const {
    project, input, setInput, running, stop, send, attachments, setAttachments,
    mode, setMode, providers, selectedProvider, notify,
  } = useStudio()
  const fileInputRef = useRef(null)
  const [uploading, setUploading] = useState(false)

  const current = providers.find((p) => p.id === selectedProvider.split('::')[0])

  const pickFiles = async (files) => {
    if (!project || !files?.length) return
    setUploading(true)
    const uploaded = []
    for (const f of files) {
      try {
        const { path } = await api.uploadFile(project.id, f)
        uploaded.push(path)
      } catch (e) {
        notify(`Upload failed (${f.name}): ${e.message}`, 'error')
      }
    }
    if (uploaded.length) setAttachments((prev) => [...prev, ...uploaded])
    setUploading(false)
  }

  return (
    <div className="border-t border-ink-800 bg-ink-900">
      <div className="max-w-3xl mx-auto px-4 py-3">
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-2">
            {attachments.map((a, i) => (
              <span key={`${a}-${i}`} className="flex items-center gap-1 text-xs bg-ink-850 border border-ink-700 rounded-lg px-2 py-1">
                <FileText size={11} className="text-accent" />
                <span className="font-mono">{a}</span>
                <button
                  onClick={() => setAttachments((prev) => prev.filter((_, j) => j !== i))}
                  className="text-ink-500 hover:text-ink-200"
                >
                  <X size={11} />
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="rounded-2xl border border-ink-600 bg-ink-850 focus-within:border-accent/70 transition-colors">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                send()
              }
            }}
            rows={3}
            placeholder={
              project
                ? 'Describe what you want to build… (Enter to send, Shift+Enter for newline)'
                : 'Create or select a project first'
            }
            disabled={!project || uploading}
            className="w-full bg-transparent px-4 pt-3 pb-1 text-sm resize-none placeholder:text-ink-600 disabled:opacity-50"
          />
          <div className="flex items-center justify-between px-2.5 pb-2.5">
            <div className="flex items-center gap-1">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                hidden
                onChange={(e) => { pickFiles(e.target.files); e.target.value = '' }}
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={!project || uploading}
                className="p-1.5 rounded-lg text-ink-400 hover:text-ink-200 hover:bg-ink-800 disabled:opacity-40"
                title="Attach files"
              >
                <Paperclip size={15} />
              </button>
              <div className="flex rounded-lg border border-ink-700 overflow-hidden text-[11px]">
                <button
                  onClick={() => setMode('agent')}
                  className={`flex items-center gap-1 px-2 py-1 ${mode === 'agent' ? 'bg-ink-700 text-accent' : 'text-ink-400 hover:text-ink-200'}`}
                  title="Autonomous: creates files, runs commands, tests"
                >
                  <Bot size={11} /> Agent
                </button>
                <button
                  onClick={() => setMode('chat')}
                  className={`flex items-center gap-1 px-2 py-1 ${mode === 'chat' ? 'bg-ink-700 text-accent' : 'text-ink-400 hover:text-ink-200'}`}
                  title="Quick question — answer only, no tools"
                >
                  <MessageSquare size={11} /> Chat
                </button>
              </div>
              <span className="text-[11px] text-ink-600 ml-1 truncate max-w-[160px]">
                {current ? current.name : 'Auto'}
              </span>
            </div>
            {running ? (
              <button
                onClick={stop}
                className="p-2 rounded-xl bg-red-900/60 border border-red-700 text-red-200 hover:bg-red-800"
                title="Stop the current task"
              >
                <Square size={14} />
              </button>
            ) : (
              <button
                onClick={send}
                disabled={!project || !input.trim() || uploading}
                className="p-2 rounded-xl bg-accent-dim hover:bg-accent text-ink-950 disabled:opacity-40"
                title="Send"
              >
                <ArrowUp size={15} />
              </button>
            )}
          </div>
        </div>
        <div className="text-[10px] text-ink-600 text-center mt-1.5">
          SAIKOT AI works on real project files — free providers only, approval for dangerous commands.
        </div>
      </div>
    </div>
  )
}
