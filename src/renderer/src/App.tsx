import { useEffect, useState } from 'react'
import {
  LayoutDashboard, Folder, MessagesSquare, Cpu, Activity, Settings as SettingsIcon,
  Search, UserRound, Circle
} from 'lucide-react'
import './components/shell.css'
import { Mark } from './components/Mark'
import { useStore } from './lib/store'
import type { Screen } from './lib/types'
import { Overview } from './screens/Overview'
import { Sessions } from './screens/Sessions'
import { Projects } from './screens/Projects'
import { Models } from './screens/Models'
import { Activity as ActivityScreen } from './screens/Activity'
import { Settings } from './screens/Settings'
import { CommandPalette } from './components/CommandPalette'

const NAV: { id: Screen; label: string; icon: typeof Folder }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'projects', label: 'Projects', icon: Folder },
  { id: 'sessions', label: 'Sessions', icon: MessagesSquare },
  { id: 'models', label: 'Models', icon: Cpu },
  { id: 'activity', label: 'Activity', icon: Activity }
]

export function App() {
  const { status, state, projects } = useStore()
  const [screen, setScreen] = useState<Screen>('overview')
  const [focused, setFocused] = useState(true)
  const [paletteOpen, setPaletteOpen] = useState(false)

  useEffect(() => {
    const off = window.studio.onWindowFocus((f) => setFocused(f))
    return off
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPaletteOpen((o) => !o) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const connected = !!status?.proxy && !!status?.router && status?.venice === 'ok'

  return (
    <div className="app">
      <header className={`titlebar${focused ? '' : ' inactive'}`}>
        <div className="tb-brand">
          <Mark size={22} />
          <span className="tb-name">DeepSeek Studio</span>
        </div>
        <div className="tb-sep" />
        <button className="tb-command" onClick={() => setPaletteOpen(true)}>
          <Search size={13} strokeWidth={2} />
          <span>Search or run a command</span>
          <span className="kbd"><b>Ctrl</b><b>K</b></span>
        </button>
        <div className="tb-spacer" />
      </header>

      <nav className="sidebar">
        <div className="nav">
          {NAV.map((n) => (
            <button key={n.id} className={`nav-item${screen === n.id ? ' is-active' : ''}`} onClick={() => setScreen(n.id)}>
              <n.icon size={17} strokeWidth={2} />
              <span>{n.label}</span>
              {n.id === 'projects' && projects.length > 0 && <span className="nav-count tnum">{projects.length}</span>}
            </button>
          ))}
        </div>

        <div className="side-scroll" />

        <div className="side-foot">
          <div className="account">
            <div className="account-avatar"><UserRound size={15} strokeWidth={2} /></div>
            <div className="account-meta">
              <div className="account-name">{status?.account ?? 'Not signed in'}</div>
              <div className="account-state">{status?.venice === 'ok' ? 'Venice connected' : status?.venice === 'signed_out' ? 'Sign in required' : 'Offline'}</div>
            </div>
          </div>
          <button className={`nav-item${screen === 'settings' ? ' is-active' : ''}`} onClick={() => setScreen('settings')}>
            <SettingsIcon size={17} strokeWidth={2} />
            <span>Settings</span>
          </button>
        </div>
      </nav>

      <main className="main">
        {screen === 'overview' && <Overview onNavigate={setScreen} />}
        {screen === 'projects' && <Projects onNavigate={setScreen} />}
        {screen === 'sessions' && <Sessions />}
        {screen === 'models' && <Models />}
        {screen === 'activity' && <ActivityScreen />}
        {screen === 'settings' && <Settings onNavigate={setScreen} />}
      </main>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} onNavigate={setScreen} />

      <footer className="statusbar">
        <div className="sb-item">
          <Circle size={8} fill={connected ? 'var(--success)' : 'var(--text-muted)'} stroke="none" />
          <span>{connected ? 'Connected' : status?.proxy || status?.router ? 'Partly up' : 'Offline'}</span>
        </div>
        <div className="sb-item"><span className="mono">{state?.model ?? '—'}</span></div>
        <div className="sb-spacer" />
        {status?.latencyMs != null && <div className="sb-item"><span className="tnum">{status.latencyMs} ms</span></div>}
        <div className="sb-item"><span>{state?.mode === 'solo' ? 'Solo' : 'Studio team'}</span></div>
      </footer>
    </div>
  )
}
