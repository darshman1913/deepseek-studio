import { useEffect, useState } from 'react'
import { Plus, MessagesSquare, Square, FolderOpen, Cpu, ShieldCheck, ShieldAlert } from 'lucide-react'
import { useStore } from '../lib/store'
import type { SessionMeta } from '../lib/types'
import { Button, IconButton, StatusDot, EmptyState } from '../components/ui'
import { AgentTerminal } from '../components/AgentTerminal'
import './sessions.css'

export function Sessions() {
  const { state, projects, status } = useStore()
  const [sessions, setSessions] = useState<SessionMeta[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [newProject, setNewProject] = useState<string>('')
  const [creating, setCreating] = useState(false)

  useEffect(() => { window.studio.listSessions().then((s) => { setSessions(s as SessionMeta[]); if ((s as SessionMeta[])[0]) setActiveId((s as SessionMeta[])[0].id) }) }, [])
  useEffect(() => { if (!newProject && projects[0]) setNewProject(projects[0].path) }, [projects, newProject])
  useEffect(() => {
    const off = window.studio.onPtyExit((p) => setSessions((list) => list.map((s) => s.id === p.id ? { ...s, status: 'exited' } : s)))
    return off
  }, [])

  const active = sessions.find((s) => s.id === activeId) || null

  const createSession = async (projectPath: string) => {
    if (!projectPath) return
    setCreating(true)
    try {
      const meta = (await window.studio.createSession({ project: projectPath, model: state?.model, mode: state?.mode, permission: state?.permission })) as SessionMeta
      setSessions((l) => [meta, ...l]); setActiveId(meta.id)
    } finally { setCreating(false) }
  }

  const endSession = async (id: string) => {
    await window.studio.killSession(id)
    setSessions((l) => l.filter((s) => s.id !== id))
    setActiveId((cur) => (cur === id ? (sessions.find((s) => s.id !== id)?.id ?? null) : cur))
  }

  return (
    <div className="sessions">
      <aside className="sx-rail">
        <div className="sx-rail-head">
          <h2>Sessions</h2>
          <IconButton icon={Plus} label="New session" disabled={creating || !newProject} onClick={() => createSession(newProject)} />
        </div>
        <div className="sx-list">
          {sessions.length === 0 ? (
            <div style={{ padding: 'var(--s3)', fontSize: 'var(--fs-meta)', color: 'var(--text-muted)' }}>No active sessions.</div>
          ) : sessions.map((s) => (
            <button key={s.id} className={`sx-item${s.id === activeId ? ' is-active' : ''}`} onClick={() => setActiveId(s.id)}>
              <StatusDot tone={s.status === 'running' ? 'ok' : 'idle'} />
              <div className="sx-item-body">
                <div className="sx-item-title">{s.title}</div>
                <div className="sx-item-meta">{s.model}</div>
              </div>
            </button>
          ))}
        </div>
      </aside>

      <section className="sx-main">
        {active ? (
          <>
            <div className="sx-head">
              <MessagesSquare size={17} strokeWidth={2} color="var(--text-muted)" style={{ flex: 'none' }} />
              <div className="sx-head-id">
                <div className="sx-head-title">{active.title}</div>
                <div className="sx-head-sub">{active.projectPath}</div>
              </div>
              <div className="sx-head-actions">
                <span className="pill"><Cpu size={14} strokeWidth={2} /><span className="mono">{active.model}</span></span>
                <span className="pill">
                  {active.permission === 'bypass' ? <ShieldAlert size={14} strokeWidth={2} color="var(--warning)" /> : <ShieldCheck size={14} strokeWidth={2} />}
                  {active.permission === 'bypass' ? 'Auto-approve' : 'Protected'}
                </span>
                <IconButton icon={FolderOpen} label="Open project folder" onClick={() => window.studio.openFolder(active.projectPath)} />
                <IconButton icon={Square} label="End session" onClick={() => endSession(active.id)} />
              </div>
            </div>
            <div className="sx-term-wrap">
              {sessions.map((s) => <AgentTerminal key={s.id} id={s.id} active={s.id === activeId} />)}
            </div>
          </>
        ) : (
          <div className="sx-empty">
            {projects.length === 0 ? (
              <EmptyState icon={MessagesSquare} title="No projects yet" hint="Create a project on the Overview screen, then start a coding session here." />
            ) : (
              <div className="sx-new">
                <h3>New session</h3>
                <div className="row">
                  <label>Project</label>
                  <select className="select" value={newProject} onChange={(e) => setNewProject(e.target.value)}>
                    {projects.map((p) => <option key={p.path} value={p.path}>{p.name}</option>)}
                  </select>
                </div>
                <div className="row">
                  <label>Model</label>
                  <div className="pill" style={{ height: 32 }}><Cpu size={14} /><span className="mono">{state?.model}</span><span style={{ marginLeft: 'auto', color: 'var(--text-muted)' }}>{state?.mode === 'solo' ? 'Solo' : 'Studio'}</span></div>
                </div>
                <Button variant="primary" icon={Plus} disabled={creating || !status?.proxy && false} onClick={() => createSession(newProject)}>
                  {creating ? 'Starting…' : 'Start session'}
                </Button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
