import { useMemo, useState } from 'react'
import { Folder, FolderPlus, FolderOpen, ArrowUpRight, Pin, PinOff, Pencil, EyeOff, Plus, Search, ArrowDownUp, FolderSearch } from 'lucide-react'
import { useStore } from '../lib/store'
import { prefs } from '../lib/prefs'
import type { Screen } from '../lib/types'
import { Button, IconButton, EmptyState } from '../components/ui'
import './lists.css'

function relTime(ms: number) {
  const m = Math.round((Date.now() - ms) / 60000)
  if (m < 1) return 'just now'; if (m < 60) return `${m}m ago`
  const h = Math.round(m / 60); if (h < 24) return `${h}h ago`
  return `${Math.round(h / 24)}d ago`
}

export function Projects({ onNavigate }: { onNavigate: (s: Screen) => void }) {
  const { projects, refreshProjects, state } = useStore()
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<'recent' | 'name'>('recent')
  const [pinned, setPinned] = useState<string[]>(prefs.getPinned())
  const [hidden, setHidden] = useState<string[]>(prefs.getHidden())
  const [names, setNames] = useState<Record<string, string>>(prefs.getNames())
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [newName, setNewName] = useState('')

  const display = (p: { path: string; name: string }) => names[p.path] ?? p.name

  const visible = useMemo(() => {
    let list = projects.filter((p) => !hidden.includes(p.path))
    if (q.trim()) { const s = q.toLowerCase(); list = list.filter((p) => display(p).toLowerCase().includes(s)) }
    list = [...list].sort((a, b) => sort === 'name' ? display(a).localeCompare(display(b)) : b.modified - a.modified)
    return list
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projects, q, sort, hidden, names])

  const pinnedList = visible.filter((p) => pinned.includes(p.path))
  const rest = visible.filter((p) => !pinned.includes(p.path))

  const create = async () => { const n = newName.trim(); if (!n) return; await window.studio.createProject(n); setNewName(''); await refreshProjects() }
  const addExisting = async () => { const r = await window.studio.chooseFolder() as { canceled: boolean; path?: string }; if (!r.canceled && r.path) await refreshProjects() }
  const startSession = async (path: string) => { await window.studio.createSession({ project: path, model: state?.model, mode: state?.mode, permission: state?.permission }); onNavigate('sessions') }
  const commitRename = (path: string) => { setNames(prefs.setName(path, draft)); setEditing(null) }

  const Row = (p: { path: string; name: string; modified: number }) => {
    const isPinned = pinned.includes(p.path)
    return (
      <div className="lrow" key={p.path}>
        <div className="lrow-ico"><Folder size={16} strokeWidth={2} /></div>
        <div className="lrow-body">
          {editing === p.path ? (
            <input className="rename-input" autoFocus value={draft} onChange={(e) => setDraft(e.target.value)}
              onBlur={() => commitRename(p.path)} onKeyDown={(e) => { if (e.key === 'Enter') commitRename(p.path); if (e.key === 'Escape') setEditing(null) }} />
          ) : (
            <div className="lrow-title"><span className="name">{display(p)}</span></div>
          )}
          <div className="lrow-sub">{p.path}</div>
        </div>
        <span className="lrow-meta tnum">{relTime(p.modified)}</span>
        <div className="lrow-actions">
          <IconButton icon={isPinned ? PinOff : Pin} label={isPinned ? 'Unpin' : 'Pin'} onClick={() => setPinned(prefs.togglePinned(p.path))} />
          <IconButton icon={Pencil} label="Rename" onClick={() => { setEditing(p.path); setDraft(display(p)) }} />
          <IconButton icon={FolderOpen} label="Open folder" onClick={() => window.studio.openFolder(p.path)} />
          <IconButton icon={EyeOff} label="Remove from list" onClick={() => setHidden(prefs.hide(p.path))} />
          <IconButton icon={ArrowUpRight} label="Start session" onClick={() => startSession(p.path)} />
        </div>
      </div>
    )
  }

  return (
    <div className="page">
      <div className="page-inner">
        <div className="page-head">
          <div><div className="page-title">Projects</div><div className="page-sub">Folders in your DeepSeek Projects directory.</div></div>
          <div style={{ display: 'flex', gap: 'var(--s2)' }}>
            <Button icon={FolderSearch} onClick={addExisting}>Add existing</Button>
          </div>
        </div>

        <div className="toolbar">
          <div className="search"><Search size={15} strokeWidth={2} /><input placeholder="Search projects" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="toolbar-spacer" />
          <button className="sort" onClick={() => setSort(sort === 'recent' ? 'name' : 'recent')}><ArrowDownUp size={14} strokeWidth={2} />{sort === 'recent' ? 'Recent' : 'Name'}</button>
        </div>

        {visible.length === 0 && !q ? (
          <div className="rows-panel"><div style={{ padding: 0 }}>
            <EmptyState icon={Folder} title="No projects yet" hint="Create a project folder to start coding, or add an existing one."
              action={<div style={{ display: 'flex', gap: 'var(--s2)' }}>
                <input className="rename-input" style={{ fontWeight: 400, boxShadow: 'none' }} placeholder="New project name" value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') create() }} />
                <Button variant="primary" icon={Plus} onClick={create}>Create</Button>
              </div>} />
          </div></div>
        ) : (
          <>
            {pinnedList.length > 0 && <>
              <div className="subhead"><Pin size={12} /> Pinned</div>
              <div className="rows-panel">{pinnedList.map(Row)}</div>
            </>}
            {rest.length > 0 && <>
              {pinnedList.length > 0 && <div className="subhead"><FolderPlus size={12} /> All projects</div>}
              <div className="rows-panel">{rest.map(Row)}</div>
            </>}
            {visible.length === 0 && q && <div className="rows-panel"><div style={{ padding: 'var(--s6)', textAlign: 'center', color: 'var(--text-2)', fontSize: 'var(--fs-support)' }}>No projects match "{q}".</div></div>}

            <div className="toolbar" style={{ marginTop: 'var(--s4)', marginBottom: 0 }}>
              <div className="search" style={{ maxWidth: 280 }}><Plus size={15} strokeWidth={2} /><input placeholder="Name a new project" value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') create() }} /></div>
              <Button onClick={create}>Create</Button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
