async function request(path, method = 'GET', body) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } }
  if (body !== undefined) opts.body = JSON.stringify(body)
  const res = await fetch(`/api${path}`, opts)
  let data
  try { data = await res.json() } catch { data = {} }
  if (!res.ok) throw new Error(data.detail || data.error || `HTTP ${res.status}`)
  return data
}

export const api = {
  health: () => request('/health'),
  listProjects: () => request('/projects'),
  createProject: (name, path) => request('/projects', 'POST', { name, path }),
  deleteProject: (id) => request(`/projects/${id}`, 'DELETE'),
  tree: (projectId, path = '') => request('/files/tree', 'POST', { project_id: projectId, path }),
  readFile: (projectId, path) => request('/files/read', 'POST', { project_id: projectId, path }),
  writeFile: (projectId, path, content) => request('/files/write', 'POST', { project_id: projectId, path, content }),
  deleteFile: (projectId, path, confirm = true) => request('/files/delete', 'POST', { project_id: projectId, path, confirm }),
  renameFile: (projectId, path, newPath) => request('/files/rename', 'POST', { project_id: projectId, path, new_path: newPath }),
  mkdir: (projectId, path) => request('/files/mkdir', 'POST', { project_id: projectId, path }),
  searchFiles: (projectId, pattern) => request('/files/search', 'POST', { project_id: projectId, pattern }),
  providers: () => request('/providers'),
  selectProvider: (provider) => request('/providers/select', 'POST', { provider }),
  testProvider: (provider, model) => request('/providers/test', 'POST', { provider, model }),
  usage: () => request('/providers/usage'),
  directChat: (conversationId, message, provider) =>
    request('/providers/chat', 'POST', { conversation_id: conversationId, message, provider }),
  conversations: (projectId) => request(`/chat/conversations${projectId ? `?project_id=${projectId}` : ''}`),
  createConversation: (projectId, title) => request('/chat/conversations', 'POST', { project_id: projectId, title }),
  getConversation: (id) => request(`/chat/conversations/${id}`),
  deleteConversation: (id) => request(`/chat/conversations/${id}`, 'DELETE'),
  renameConversation: (id, title) => request(`/chat/conversations/${id}/rename`, 'POST', { title }),
  checkpoint: (taskId) => request(`/agent/checkpoint/${taskId}`),
  uploadFile: async (projectId, file) => {
    const form = new FormData()
    form.append('project_id', projectId)
    form.append('file', file)
    const res = await fetch('/api/files/upload', { method: 'POST', body: form })
    let data
    try { data = await res.json() } catch { data = {} }
    if (!res.ok) throw new Error(data.detail || data.error || `HTTP ${res.status}`)
    return data
  },
  zipUrl: (projectId) => `/api/projects/${projectId}/zip`,
  siteUrl: (projectId, path = '') => `/api/preview/site/${projectId}${path ? `/${path}` : ''}`,
  runAgent: (projectId, instruction, conversationId, provider) =>
    request('/agent/run', 'POST', { project_id: projectId, instruction, conversation_id: conversationId, provider }),
  approve: (taskId, approved) => request('/agent/approve', 'POST', { task_id: taskId, approved }),
  cancelTask: (taskId) => request(`/agent/cancel/${taskId}`, 'POST'),
  tasks: (projectId) => request(`/agent/tasks${projectId ? `?project_id=${projectId}` : ''}`),
  task: (taskId) => request(`/agent/task/${taskId}`),
  terminalRun: (projectId, command, approved = false) =>
    request('/terminal/run', 'POST', { project_id: projectId, command, approved }),
  gitInit: (projectId) => request(`/git/init?project_id=${projectId}`, 'POST'),
  gitStatus: (projectId) => request(`/git/status?project_id=${projectId}`),
  gitDiff: (projectId) => request(`/git/diff?project_id=${projectId}`),
  gitCommit: (projectId, message) => request('/git/commit', 'POST', { project_id: projectId, message }),
  previewCheck: (url) => request('/preview/check', 'POST', { url }),
}

export function agentSocket(taskId, onEvent, onEnd) {
  const proto = window.location.protocol === 'https:' ? 'wss' : 'ws'
  const ws = new WebSocket(`${proto}://${window.location.host}/ws/agent/${taskId}`)
  ws.onmessage = (e) => {
    const event = JSON.parse(e.data)
    if (event.type === 'stream_end') { onEnd && onEnd(); return }
    onEvent(event)
  }
  return ws
}

export function terminalSocket(onEvent) {
  const proto = window.location.protocol === 'https:' ? 'wss' : 'ws'
  const ws = new WebSocket(`${proto}://${window.location.host}/ws/terminal`)
  ws.onmessage = (e) => onEvent(JSON.parse(e.data))
  return ws
}
