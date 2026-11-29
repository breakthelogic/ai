import { useCallback, useEffect, useState } from 'react'
import {
  ChevronDown, ChevronRight, Download, Eye, FileText, RefreshCw, X,
} from 'lucide-react'
import Markdown from './Markdown.jsx'
import { api } from '../services/api'
import { useStudio } from '../services/store'

function TreeNode({ node, depth, onOpen }) {
  const [open, setOpen] = useState(depth < 1)
  if (node.type === 'dir') {
    return (
      <div>
        <button
          onClick={() => setOpen(!open)}
          className="flex items-center gap-1 text-xs text-ink-300 hover:text-ink-100 py-0.5 w-full text-left"
          style={{ paddingLeft: depth * 12 }}
        >
          {open ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
          {node.name}
        </button>
        {open && node.children?.map((c) => (
          <TreeNode key={c.path} node={c} depth={depth + 1} onOpen={onOpen} />
        ))}
      </div>
    )
  }
  return (
    <button
      onClick={() => onOpen(node.path)}
      className="flex items-center gap-1 text-xs text-ink-400 hover:text-accent py-0.5 w-full text-left truncate"
      style={{ paddingLeft: depth * 12 + 14 }}
    >
      <FileText size={11} className="shrink-0" />
      <span className="truncate">{node.name}</span>
    </button>
  )
}

function PreviewModal({ onClose }) {
  const { project } = useStudio()
  const [url, setUrl] = useState(api.siteUrl(project.id))
  const [status, setStatus] = useState(null)
  const [checking, setChecking] = useState(false)

  const check = async () => {
    setChecking(true)
    try { setStatus(await api.previewCheck(window.location.origin + url)) } catch (e) { setStatus({ ok: false, error: e.message }) }
    setChecking(false)
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-6" onClick={onClose}>
      <div
        className="w-full max-w-5xl h-full max-h-[85vh] bg-ink-900 border border-ink-700 rounded-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 px-3 py-2 border-b border-ink-700">
          <Eye size={14} className="text-accent" />
          <span className="text-xs text-ink-400">Website preview</span>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="flex-1 bg-ink-850 border border-ink-600 rounded-lg px-2.5 py-1 text-xs font-mono"
          />
          <button onClick={check} className="text-xs px-2.5 py-1 rounded-lg bg-ink-700 hover:bg-ink-600">
            {checking ? 'Checking…' : 'Check'}
          </button>
          <button onClick={onClose} className="p-1 text-ink-400 hover:text-ink-100"><X size={15} /></button>
        </div>
        {status && (
          <div className={`text-[11px] px-3 py-1 border-b border-ink-800 ${status.ok ? 'text-green-400' : 'text-yellow-400'}`}>
            {status.ok ? `Reachable (HTTP ${status.status})` : `Not reachable: ${status.error || `HTTP ${status.status}`}`}
            {status.ok && ' — static project files are served directly; dev-server URLs also work while they run.'}
          </div>
        )}
        <iframe src={url} title="Website preview" className="flex-1 bg-white" sandbox="allow-scripts allow-forms" />
      </div>
    </div>
  )
}

export default function FilesDrawer({ onClose }) {
  const { project, newFileCount, notify } = useStudio()
  const [tree, setTree] = useState([])
  const [openPath, setOpenPath] = useState(null)
  const [content, setContent] = useState('')
  const [previewOpen, setPreviewOpen] = useState(false)
  const [loading, setLoading] = useState(false)

  const refresh = useCallback(async () => {
    if (!project) return
    setLoading(true)
    try {
      const data = await api.tree(project.id)
      setTree(data.tree)
    } catch (e) {
      notify(`Cannot load files: ${e.message}`, 'error')
    }
    setLoading(false)
  }, [project, notify])

  useEffect(() => { refresh() }, [refresh, newFileCount])

  const openFile = async (path) => {
    try {
      const data = await api.readFile(project.id, path)
      setOpenPath(path)
      setContent(data.content)
    } catch (e) {
      notify(`Cannot open ${path}: ${e.message}`, 'error')
    }
  }

  return (
    <div className="w-80 border-l border-ink-800 bg-ink-900 flex flex-col h-full">
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-ink-800">
        <span className="text-xs uppercase tracking-wider text-ink-400">Generated files</span>
        <div className="flex items-center gap-1">
          <button onClick={refresh} className="p-1 text-ink-500 hover:text-ink-200" title="Refresh">
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
          <button onClick={onClose} className="p-1 text-ink-500 hover:text-ink-200" title="Close"><X size={14} /></button>
        </div>
      </div>
      {project && (
        <div className="flex gap-1.5 px-3 py-2 border-b border-ink-800">
          <a
            href={api.zipUrl(project.id)}
            className="flex-1 flex items-center justify-center gap-1.5 text-xs rounded-lg bg-accent-dim hover:bg-accent text-ink-950 font-medium px-2 py-1.5"
          >
            <Download size={12} /> Download ZIP
          </a>
          <button
            onClick={() => setPreviewOpen(true)}
            className="flex-1 flex items-center justify-center gap-1.5 text-xs rounded-lg border border-ink-600 hover:border-accent/60 px-2 py-1.5"
          >
            <Eye size={12} /> Preview site
          </button>
        </div>
      )}
      <div className="flex-1 overflow-y-auto px-2 py-2 min-h-0">
        {tree.length === 0
          ? <div className="text-xs text-ink-600 px-1">No files yet. Ask SAIKOT AI to build something.</div>
          : tree.map((n) => <TreeNode key={n.path} node={n} depth={0} onOpen={openFile} />)}
      </div>
      {openPath && (
        <div className="border-t border-ink-800 flex flex-col max-h-[45%]">
          <div className="flex items-center justify-between px-3 py-1.5">
            <span className="text-[11px] font-mono text-ink-400 truncate">{openPath}</span>
            <button onClick={() => setOpenPath(null)} className="text-ink-500 hover:text-ink-200"><X size={12} /></button>
          </div>
          <div className="overflow-auto px-3 pb-2 min-h-0">
            <Markdown text={`\`\`\`\n${content.slice(0, 20000)}\n\`\`\``} />
          </div>
        </div>
      )}
      {previewOpen && <PreviewModal onClose={() => setPreviewOpen(false)} />}
    </div>
  )
}
