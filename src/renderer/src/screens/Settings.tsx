import { useEffect, useState } from 'react'
import { Palette, ShieldCheck, Cpu, Server, UserCircle, HardDrive, Info, AlertTriangle, FolderOpen, RotateCw, Play, Square } from 'lucide-react'
import { useStore } from '../lib/store'
import { prefs, modelLabel } from '../lib/prefs'
import { Button, Segmented, StatusDot } from '../components/ui'
import type { Screen, ThemePref, Permission } from '../lib/types'
import './settings.css'

type Sec = 'appearance' | 'agent' | 'models' | 'services' | 'account' | 'storage' | 'about'
const SECTIONS: { id: Sec; label: string; icon: typeof Palette }[] = [
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'agent', label: 'Agent', icon: ShieldCheck },
  { id: 'models', label: 'Models', icon: Cpu },
  { id: 'services', label: 'Services', icon: Server },
  { id: 'account', label: 'Account', icon: UserCircle },
  { id: 'storage', label: 'Storage', icon: HardDrive },
  { id: 'about', label: 'About', icon: Info }
]

function Switch({ on, onClick }: { on: boolean; onClick: () => void }) {
  return <button className={`switch${on ? ' on' : ''}`} role="switch" aria-checked={on} onClick={onClick} />
}
function Field({ label, hint, children, col }: { label: string; hint?: string; children: React.ReactNode; col?: boolean }) {
  return (
    <div className={`field${col ? ' field-col' : ''}`}>
      <div className="field-body"><div className="field-label">{label}</div>{hint && <div className="field-hint">{hint}</div>}</div>
      <div className="field-control">{children}</div>
    </div>
  )
}

export function Settings({ onNavigate }: { onNavigate: (s: Screen) => void }) {
  const { state, status, setState } = useStore()
  const [sec, setSec] = useState<Sec>('appearance')
  const [reduce, setReduce] = useState(prefs.getReduceMotion())
  const [info, setInfo] = useState<{ version: string; electron: string; chrome: string; node: string; userData: string } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => { window.studio.getAppInfo().then(setInfo) }, [])
  const run = async (k: string, fn: () => Promise<unknown>) => { setBusy(k); try { await fn() } finally { setBusy(null) } }

  return (
    <div className="set-wrap">
      <nav className="set-nav">
        {SECTIONS.map((s) => (
          <div key={s.id} className={`set-nav-item${sec === s.id ? ' on' : ''}`} onClick={() => setSec(s.id)}>
            <s.icon size={16} strokeWidth={2} />{s.label}
          </div>
        ))}
      </nav>
      <div className="set-main"><div className="set-main-inner">

        {sec === 'appearance' && <>
          <div className="set-section-title">Appearance</div>
          <div className="set-section-sub">How DeepSeek Studio looks on this machine.</div>
          <Field label="Theme" hint="Match the system, or lock to light or dark.">
            <Segmented value={state?.theme ?? 'dark'} options={[{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} onChange={(v) => setState({ theme: v as ThemePref })} />
          </Field>
          <Field label="Reduce motion" hint="Minimize transitions and animated effects.">
            <Switch on={reduce} onClick={() => { const v = !reduce; setReduce(v); prefs.setReduceMotion(v) }} />
          </Field>
        </>}

        {sec === 'agent' && <>
          <div className="set-section-title">Agent</div>
          <div className="set-section-sub">Defaults applied to every new coding session.</div>
          <Field label="Permissions" hint="Protected asks before file writes and commands. Bypass runs them automatically." col>
            <Segmented value={state?.permission ?? 'protected'} options={[{ value: 'protected', label: 'Protected' }, { value: 'bypass', label: 'Bypass' }]} onChange={(v) => setState({ permission: v as Permission })} />
          </Field>
          {state?.permission === 'bypass' && (
            <div className="callout warn"><AlertTriangle size={15} className="ci" /><div><strong>Bypass is on.</strong> The agent will edit files and run commands without asking. Use it only in projects you trust.</div></div>
          )}
          <Field label="Context mode" hint="Studio keeps DeepSeek Studio's system prompt. Solo runs the model with no added prompt.">
            <Segmented value={state?.mode ?? 'studio'} options={[{ value: 'studio', label: 'Studio' }, { value: 'solo', label: 'Solo' }]} onChange={(v) => setState({ mode: v as 'studio' | 'solo' })} />
          </Field>
        </>}

        {sec === 'models' && <>
          <div className="set-section-title">Models</div>
          <div className="set-section-sub">The model used when a session doesn't pick its own.</div>
          <Field label="Default model" hint={modelLabel(state?.model ?? '')}>
            <Button onClick={() => onNavigate('models')}>Choose in Models</Button>
          </Field>
          <Field label="Available models" hint="Reported by your current Venice session.">
            <span className="svc-state">{status?.models.length ?? 0}</span>
          </Field>
        </>}

        {sec === 'services' && <>
          <div className="set-section-title">Services</div>
          <div className="set-section-sub">The local proxy and router that connect the agent to Venice.</div>
          <div className="svc-row"><StatusDot tone={status?.proxy ? 'ok' : 'bad'} /><span className="svc-name">Venice proxy</span><span className="svc-state">{status?.proxy ? 'running · 3456' : 'stopped'}</span></div>
          <div className="svc-row"><StatusDot tone={status?.router ? 'ok' : 'bad'} /><span className="svc-name">Code router</span><span className="svc-state">{status?.router ? 'running · 3457' : 'stopped'}</span></div>
          <div style={{ display: 'flex', gap: 'var(--s2)', marginTop: 'var(--s4)' }}>
            {status?.proxy && status?.router
              ? <Button icon={Square} loading={busy === 'stop'} onClick={() => run('stop', () => window.studio.stopServices())}>Stop</Button>
              : <Button variant="primary" icon={Play} loading={busy === 'start'} onClick={() => run('start', () => window.studio.startServices())}>Start</Button>}
            <Button icon={RotateCw} loading={busy === 'restart'} onClick={() => run('restart', async () => { await window.studio.stopServices(); await window.studio.startServices() })}>Restart</Button>
            <Button variant="subtle" loading={busy === 'reload'} onClick={() => run('reload', () => window.studio.reloadProxy())}>Reload proxy</Button>
          </div>
        </>}

        {sec === 'account' && <>
          <div className="set-section-title">Account</div>
          <div className="set-section-sub">Your Venice session. The login cookie stays on this machine.</div>
          <Field label="Venice" hint={status?.account ?? 'Not signed in'}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <StatusDot tone={status?.venice === 'ok' ? 'ok' : status?.venice === 'signed_out' ? 'warn' : 'bad'} />
              <Button onClick={() => window.studio.login()}>{status?.venice === 'ok' ? 'Re-authenticate' : 'Sign in'}</Button>
            </span>
          </Field>
          <div className="callout warn"><AlertTriangle size={15} className="ci" /><div>This setup talks to Venice through an unofficial path. Keep your session private and don't share the login cookie.</div></div>
        </>}

        {sec === 'storage' && <>
          <div className="set-section-title">Storage</div>
          <div className="set-section-sub">Where DeepSeek Studio keeps its settings and logs.</div>
          <Field label="Application data" hint={info?.userData ?? '—'}>
            <Button icon={FolderOpen} onClick={() => window.studio.openUserData()}>Open folder</Button>
          </Field>
          <Field label="Activity log" hint="Clear the in-memory event log.">
            <Button onClick={() => window.studio.clearLogs()}>Clear log</Button>
          </Field>
        </>}

        {sec === 'about' && <>
          <div className="set-section-title">About</div>
          <div className="set-section-sub">DeepSeek Studio — a local, Venice-backed coding workspace.</div>
          <div className="kv"><span className="k">Version</span><span className="v">{info?.version ?? '—'}</span></div>
          <div className="kv"><span className="k">Electron</span><span className="v">{info?.electron ?? '—'}</span></div>
          <div className="kv"><span className="k">Chromium</span><span className="v">{info?.chrome ?? '—'}</span></div>
          <div className="kv"><span className="k">Node</span><span className="v">{info?.node ?? '—'}</span></div>
          <div className="kv"><span className="k">Backend</span><span className="v">Claude Code · ccr · venice-web-proxy</span></div>
        </>}

      </div></div>
    </div>
  )
}
