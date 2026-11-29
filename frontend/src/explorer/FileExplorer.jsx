import { File as FileIcon, Folder, FolderOpen, RefreshCw, FilePlus, FolderPlus, Trash2, Pencil } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useStudio } from '../services/store'
import { api } from '../services/api'
import { ConfirmDialog, PromptDialog } from '../components/Modal.jsx'

function Node({ node, depth, onOpen, actions }) {
  const [open, setOpen] = useState(depth < 1)
  return (
    <div>
      <div
        className="group flex items-center gap-1.5 py-[3px] pr-2 cursor-pointer hover:bg-ink-800 rounded"
        style={{ paddingLeft: depth * 12 + 8 }}
        onClick={() => (node.type === 'dir' ? setOpen(!open) : onOpen(node.path))}
      >
        {node.type === 'dir' ? (
          open ? <FolderOpen size={14} className="text-accent shrink-0" /> : <Folder size={14} className="text-accent shrink-0" />
        ) : (
          <FileIcon size={14} className="text-ink-400 shrink-0" />
        )}
        <span className="text-sm truncate">{node.name}</span>
        <span className="ml-auto hidden group-hover:flex items-center gap-1">
          {node.type === 'dir' && <FilePlus size={12} className="text-ink-400 hover:text-accent" onClick={(e) => { e.stopPropagation(); actions.newFile(node.path) }} />}
          {node.type === 'dir' && <FolderPlus size={12} className="text-ink-400 hover:text-accent" onClick={(e) => { e.stopPropagation(); actions.newDir(node.path) }} />}
          <Pencil size={12} className="text-ink-400 hover:text-accent" onClick={(e) => { e.stopPropagation(); actions.rename(node.path, node.type) }} />
          <Trash2 size={12} className="text-ink-400 hover:text-red-400" onClick={(e) => { e.stopPropagation(); actions.remove(node.path, node.type) }} />
        </span>
      </div>
      {node.type === 'dir' && open && node.children.map((c) => (
        <Node key={c.path} node={c} depth={depth + 1} onOpen={onOpen} actions={actions} />
      ))}
    </div>
  )
}

export default function FileExplorer() {
  const { project, tree, refreshTree, openFile, notify } = useStudio()
  const [confirm, setConfirm] = useState(null)
  const [prompt, setPrompt] = useState(null)

  const refresh = useCallback(() => refreshTree(), [refreshTree])

  const actions = {
    newFile: (parent) => setPrompt({ kind: 'file', parent, title: 'New file', placeholder: 'path/file.js' }),
    newDir: (parent) => setPrompt({ kind: 'dir', parent, title: 'New folder', placeholder: 'folder/name' }),
    rename: (path) => setPrompt({ kind: 'rename', path, title: `Rename ${path}`, placeholder: 'new/name' }),
    remove: (path, type) => setConfirm({
      path, type,
      title: `Delete ${type === 'dir' ? 'folder' : 'file'}?`,
      message: `This permanently deletes '${path}' from the workspace.`,
    }),
  }

  const submitPrompt = async (value) => {
    const p = prompt
    setPrompt(null)
    try {
      if (p.kind === 'file') await api.writeFile(project.id, p.parent ? `${p.parent}/${value}` : value, '')
      else if (p.kind === 'dir') await api.mkdir(project.id, p.parent ? `${p.parent}/${value}` : value)
      else if (p.kind === 'rename') await api.renameFile(project.id, p.path, value)
      await refresh()
    } catch (e) { notify(e.message, 'error') }
  }

  const doConfirm = async () => {
    const c = confirm
    setConfirm(null)
    try {
      await api.deleteFile(project.id, c.path, true)
      await refresh()
      notify(`Deleted ${c.path}`)
    } catch (e) { notify(e.message, 'error') }
  }

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between px-3 h-9 border-b border-ink-700">
        <span className="text-xs uppercase tracking-wider text-ink-400">Explorer</span>
        <button onClick={refresh} title="Refresh" className="text-ink-400 hover:text-accent"><RefreshCw size={14} /></button>
      </div>
      <div className="flex-1 overflow-y-auto py-1">
        {!project && <div className="text-sm text-ink-400 px-3 py-2">No project selected.</div>}
        {project && tree.length === 0 && <div className="text-sm text-ink-400 px-3 py-2">Empty project — create a file.</div>}
        {project && tree.map((n) => <Node key={n.path} node={n} depth={0} onOpen={openFile} actions={actions} />)}
      </div>
      <ConfirmDialog
        open={!!confirm}
        danger
        title={confirm?.title}
        message={confirm?.message}
        onConfirm={doConfirm}
        onCancel={() => setConfirm(null)}
      />
      <PromptDialog
        open={!!prompt}
        title={prompt?.title}
        placeholder={prompt?.placeholder}
        onSubmit={submitPrompt}
        onCancel={() => setPrompt(null)}
      />
    </div>
  )
}
