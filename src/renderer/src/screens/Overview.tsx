import { useState } from 'react'
import { Play, Square, RefreshCw, LogIn, FolderPlus, FolderOpen, ArrowUpRight, Plus, Folder, ShieldCheck } from 'lucide-react'
import { useStore } from '../lib/store'
import type { Screen } from '../lib/types'
import { Button, IconButton, StatusDot } from '../components/ui'
import './overview.css'

function relTime(ms: number) {
  const d = Date.now() - ms
  const m = Math.round(d / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.round(h / 24)}d ago`
}

export function Overview({ onNavigate }: { onNavigate: (s: Screen) => void }) {
  const { status, state, projects, refreshProjects } = useStore()
  const [busy, setBusy] = useState<string | null>(null)
  const [newName, setNewName] = useState('')

  const proxy = !!status?.proxy
  const router = !!status?.router
  const auth = status?.venice === 'ok'
  const signedOut = status?.venice === 'signed_out'
  const ready = proxy && router && auth

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key); try { await fn() } finally { setBusy(null) }
  }

  const launch = (project?: string) =>
    window.studio.launchAgent({ project, model: state?.model, mode: state?.mode, permission: state?.permission })

  const createProject = async () => {
    const n = newName.trim(); if (!n) return
    await window.studio.createProject(n); setNewName(''); await refreshProjects()
  }

  return (
    <div className="page">
      <div className="page-inner">
        <div className="page-head">
          <div>
            <div className="page-title">Overview</div>
            <div className="page-sub">Your local, Venice-backed coding workspace.</div>
          </div>
          <Button variant="primary" icon={Plus} onClick={() => launch()}>New session</Button>
        </div>

        <div className="ov-grid">
          {/* environment */}
          <div className="panel">
            <div className="panel-head">
              <h3>Environment</h3>
              <span className={`readiness ${ready ? 'ready' : proxy || router ? 'partial' : 'down'}`}>
                <StatusDot tone={ready ? 'ok' : proxy || router ? 'warn' : 'bad'} />
                {ready ? 'Environment ready' : proxy || router ? 'Starting up' : 'Stopped'}
              </span>
            </div>
            <div className="panel-body">
              <div className="svc-row">
                <StatusDot tone={proxy ? 'ok' : 'bad'} />
                <span className="svc-name">Venice proxy</span>
                <span className="svc-meta">{proxy ? 'Running · 3456' : 'Stopped'}</span>
              </div>
              <div className="svc-row">
                <StatusDot tone={router ? 'ok' : 'bad'} />
                <span className="svc-name">Code router</span>
                <span className="svc-meta">{router ? 'Running · 3457' : 'Stopped'}</span>
              </div>
              <div className="svc-row">
                <StatusDot tone={auth ? 'ok' : signedOut ? 'warn' : 'bad'} />
                <span className="svc-name">Authentication</span>
                <span className="svc-meta">{auth ? (status?.account ?? 'Signed in') : signedOut ? 'Sign in required' : 'Unknown'}</span>
              </div>
            </div>
            <div className="panel-actions">
              {!ready && <Button variant="primary" icon={Play} disabled={busy !== null} onClick={() => run('start', () => window.studio.startServices())}>{busy === 'start' ? 'Starting…' : 'Start services'}</Button>}
              {ready && <Button icon={RefreshCw} disabled={busy !== null} onClick={() => run('restart', async () => { await window.studio.stopServices(); await window.studio.startServices() })}>{busy === 'restart' ? 'Restarting…' : 'Restart'}</Button>}
              {(proxy || router) && <Button icon={Square} disabled={busy !== null} onClick={() => run('stop', () => window.studio.stopServices())}>Stop</Button>}
              {signedOut && <Button icon={LogIn} onClick={() => window.studio.login()}>Sign in</Button>}
              <Button variant="subtle" onClick={() => onNavigate('activity')}>Diagnostics</Button>
            </div>
          </div>

          {/* default model + permission */}
          <div className="stack">
            <div className="panel">
              <div className="panel-head"><h3>Default model</h3></div>
              <div className="panel-body">
                <div className="model-row">
                  <span className="mono">{state?.model ?? '—'}</span>
                  <Button variant="subtle" style={{ marginLeft: 'auto' }} onClick={() => onNavigate('models')}>Change</Button>
                </div>
                <div className="model-row" style={{ paddingTop: 0 }}>
                  <ShieldCheck size={15} strokeWidth={2} color="var(--text-muted)" />
                  <span className="muted">{state?.permission === 'bypass' ? 'Auto-approve (bypass)' : 'Protected permissions'}</span>
                  <Button variant="subtle" style={{ marginLeft: 'auto' }} onClick={() => onNavigate('settings')}>Edit</Button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* projects */}
        <div className="panel" style={{ marginTop: 'var(--s4)' }}>
          <div className="panel-head">
            <h3>Recent projects</h3>
            <IconButton icon={FolderPlus} label="New project" onClick={() => onNavigate('projects')} />
          </div>
          <div className="panel-body">
            {projects.length === 0 ? (
              <div style={{ padding: 'var(--s4) 0', color: 'var(--text-2)', fontSize: 'var(--fs-support)' }}>
                No projects yet. Name one below to create a folder and start coding.
              </div>
            ) : (
              <div className="proj-list">
                {projects.slice(0, 5).map((p) => (
                  <div key={p.path} className="proj-row">
                    <div className="proj-ico"><Folder size={16} strokeWidth={2} /></div>
                    <div className="proj-info">
                      <div className="proj-name">{p.name}</div>
                      <div className="proj-path">{p.path}</div>
                    </div>
                    <span className="svc-meta tnum">{relTime(p.modified)}</span>
                    <div className="proj-actions">
                      <IconButton icon={FolderOpen} label="Open folder" onClick={() => window.studio.openFolder(p.path)} />
                      <IconButton icon={ArrowUpRight} label="Launch agent here" onClick={() => launch(p.path)} />
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="new-row">
              <input className="input selectable" placeholder="Name a new project" value={newName}
                onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') createProject() }} />
              <Button icon={Plus} onClick={createProject}>Create</Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
