import { useState } from 'react'
import { Check, Copy } from 'lucide-react'

function CodeBlock({ code, lang }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch { /* clipboard unavailable */ }
  }
  return (
    <div className="my-2 rounded-lg border border-ink-700 bg-ink-950 overflow-hidden">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-ink-800 bg-ink-900">
        <span className="text-[11px] font-mono text-ink-400">{lang || 'code'}</span>
        <button onClick={copy} className="flex items-center gap-1 text-[11px] text-ink-400 hover:text-ink-200">
          {copied ? <Check size={12} className="text-green-400" /> : <Copy size={12} />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-xs font-mono text-ink-300 whitespace-pre">{code}</pre>
    </div>
  )
}

export default function Markdown({ text }) {
  if (!text) return null
  const parts = String(text).split(/```(\w*)\n?([\s\S]*?)```/g)
  const nodes = []
  for (let i = 0; i < parts.length; i += 3) {
    const prose = parts[i]
    const lang = parts[i + 1]
    const code = parts[i + 2]
    if (prose) {
      nodes.push(
        <div key={`p${i}`} className="whitespace-pre-wrap leading-relaxed">
          {prose.replace(/\n{3,}/g, '\n\n')}
        </div>
      )
    }
    if (code !== undefined) nodes.push(<CodeBlock key={`c${i}`} code={code.replace(/\n$/, '')} lang={lang} />)
  }
  return <div className="space-y-1">{nodes}</div>
}
