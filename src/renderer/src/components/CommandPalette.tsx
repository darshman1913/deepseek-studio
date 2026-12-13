import { useEffect, useMemo, useRef, useState } from 'react'
import {
  LayoutDashboard, Folder, MessagesSquare, Cpu, Activity, Settings as SettingsIcon,
  Play, Square, RotateCw, LogIn, Sun, Moon, FolderOpen, CornerDownLeft
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useStore } from '../lib/store'
import type { Screen, ThemePref } from '../lib/types'
import './palette.css'

export interface Command { id: string; label: string; hint?: string; icon: LucideIcon; group: string; run: () => void }

export function CommandPalette({ open, onClose, onNavigate }: { open: boolean; onClose: () => void; onNavigate: (s: Screen) => void }) {
  const { status, state, setState } = useStore()
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  const go = (s: Screen) => { onNavigate(s); onClose() }
  const commands: Command[] = useMemo(() => {
    const nav: Command[] = [
      { id: 'nav-overview', label: 'Go to Overview', icon: LayoutDashboard, group: 'Navigate', run: () => go('overview') },
      { id: 'nav-projects', label: 'Go to Projects', icon: Folder, group: 'Navigate', run: () => go('projects') },
      { id: 'nav-sessions', label: 'Go to Sessions', icon: MessagesSquare, group: 'Navigate', run: () => go('sessions') },
      { id: 'nav-models', label: 'Go to Models', icon: Cpu, group: 'Navigate', run: () => go('models') },
      { id: 'nav-activity', label: 'Go to Activity', icon: Activity, group: 'Navigate', run: () => go('activity') },
      { id: 'nav-settings', label: 'Go to Settings', icon: SettingsIcon, group: 'Navigate', run: () => go('settings') }
    ]
    const running = !!status?.proxy && !!status?.router
    const svc: Command[] = [
      running
        ? { id: 'svc-stop', label: 'Stop services', icon: Square, group: 'Services', run: () => { window.studio.stopServices(); onClose() } }
        : { id: 'svc-start', label: 'Start services', icon: Play, group: 'Services', run: () => { window.studio.startServices(); onClose() } },
      { id: 'svc-restart', label: 'Restart services', icon: RotateCw, group: 'Services', run: async () => { onClose(); await window.studio.stopServices(); await window.studio.startServices() } },
      { id: 'svc-login', label: status?.venice === 'ok' ? 'Re-authenticate with Venice' : 'Sign in to Venice', icon: LogIn, group: 'Services', run: () => { window.studio.login(); onClose() } }
    ]
    const theme = (state?.theme ?? 'dark') === 'dark' ? 'light' : 'dark'
    const pref: Command[] = [
      { id: 'pref-theme', label: `Switch to ${theme} theme`, icon: theme === 'dark' ? Moon : Sun, group: 'Preferences', run: () => { setState({ theme: theme as ThemePref }); onClose() } },
      { id: 'pref-data', label: 'Open application data folder', icon: FolderOpen, group: 'Preferences', run: () => { window.studio.openUserData(); onClose() } }
    ]
    return [...nav, ...svc, ...pref]
  }, [status, state]) // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    return s ? commands.filter((c) => c.label.toLowerCase().includes(s) || c.group.toLowerCase().includes(s)) : commands
  }, [commands, q])

  useEffect(() => { if (open) { setQ(''); setSel(0); setTimeout(() => inputRef.current?.focus(), 20) } }, [open])
  useEffect(() => { setSel(0) }, [q])

  if (!open) return null

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, filtered.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); filtered[sel]?.run() }
    else if (e.key === 'Escape') { e.preventDefault(); onClose() }
  }

  let lastGroup = ''
  return (
    <div className="cmdk-scrim" onMouseDown={onClose}>
      <div className="cmdk" onMouseDown={(e) => e.stopPropagation()} onKeyDown={onKey}>
        <div className="cmdk-input">
          <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search commands…" />
          <span className="kbd"><b>Esc</b></span>
        </div>
        <div className="cmdk-list">
          {filtered.length === 0 && <div className="cmdk-empty">No commands match “{q}”.</div>}
          {filtered.map((c, i) => {
            const head = c.group !== lastGroup ? (lastGroup = c.group) : null
            return (
              <div key={c.id}>
                {head && <div className="cmdk-group">{head}</div>}
                <div className={`cmdk-item${i === sel ? ' on' : ''}`} onMouseEnter={() => setSel(i)} onClick={() => c.run()}>
                  <c.icon size={16} strokeWidth={2} />
                  <span className="cmdk-label">{c.label}</span>
                  {i === sel && <CornerDownLeft size={14} strokeWidth={2} className="cmdk-enter" />}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
