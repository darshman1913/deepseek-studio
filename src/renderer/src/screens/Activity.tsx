import { useMemo, useState } from 'react'
import { Search, Copy, Trash2, Download, Pause, Play, Activity as ActivityIcon } from 'lucide-react'
import { useStore } from '../lib/store'
import { IconButton, Button, EmptyState } from '../components/ui'
import type { LogEntry } from '../lib/types'
import './lists.css'
import './activity.css'

function redact(s: string) {
  return s
    .replace(/(__client=)[^\s;"']+/gi, '$1[redacted]')
    .replace(/(sk-|key-|token[=: ]+)[A-Za-z0-9._-]{8,}/gi, '$1[redacted]')
    .replace(/(Bearer\s+)[A-Za-z0-9._-]{8,}/gi, '$1[redacted]')
}
const fmtTime = (t: number) => new Date(t).toLocaleTimeString('en-GB', { hour12: false }) + '.' + String(t % 1000).padStart(3, '0')
const LEVELS = ['info', 'warn', 'error'] as const

export function Activity() {
  const { logs } = useStore()
  const [q, setQ] = useState('')
  const [active, setActive] = useState<Record<string, boolean>>({ info: true, warn: true, error: true })
  const [paused, setPaused] = useState(false)
  const [frozen, setFrozen] = useState<LogEntry[] | null>(null)

  const source = paused && frozen ? frozen : logs
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    return source.filter((l) => active[l.level] && (!s || l.msg.toLowerCase().includes(s) || l.source.toLowerCase().includes(s)))
  }, [source, q, active])

  const togglePause = () => { if (!paused) { setFrozen(logs.slice()); setPaused(true) } else { setFrozen(null); setPaused(false) } }
  const copyLine = (l: LogEntry) => navigator.clipboard?.writeText(redact(`[${fmtTime(l.t)}] ${l.level.toUpperCase()} ${l.source}: ${l.msg}`))
  const exportAll = () => {
    const text = filtered.map((l) => redact(`[${new Date(l.t).toISOString()}] ${l.level.toUpperCase()} ${l.source}: ${l.msg}`)).join('\n')
    const blob = new Blob([text], { type: 'text/plain' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `deepseek-studio-diagnostics-${Date.now()}.txt`; a.click(); URL.revokeObjectURL(a.href)
  }

  return (
    <div className="act-wrap">
      <div className="act-head page-head" style={{ marginBottom: 0 }}>
        <div><div className="page-title">Activity</div><div className="page-sub">Service and agent events from this session. Credentials are redacted on copy and export.</div></div>
      </div>
      <div className="act-toolbar">
        <div className="search"><Search size={15} strokeWidth={2} /><input placeholder="Search events" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {LEVELS.map((lv) => (
          <button key={lv} className={`chip-toggle${active[lv] ? ' on' : ''}`} onClick={() => setActive((a) => ({ ...a, [lv]: !a[lv] }))}>
            <span className={`dot dot-${lv === 'info' ? 'idle' : lv === 'warn' ? 'warn' : 'bad'}`} />{lv}
          </button>
        ))}
        <div className="toolbar-spacer" />
        <IconButton icon={paused ? Play : Pause} label={paused ? 'Resume live' : 'Pause live'} active={paused} onClick={togglePause} />
        <IconButton icon={Download} label="Export diagnostics" onClick={exportAll} />
        <IconButton icon={Trash2} label="Clear" onClick={() => window.studio.clearLogs()} />
      </div>
      <div className="act-body">
        {filtered.length === 0 ? (
          <div className="logtable"><EmptyState icon={ActivityIcon} title={source.length ? 'No matching events' : 'No events yet'} hint={source.length ? 'Adjust the filters or search.' : 'Start the services to see activity here.'} /></div>
        ) : (
          <div className="logtable">
            {filtered.slice().reverse().map((l, i) => (
              <div className="logline" key={`${l.t}-${i}`}>
                <span className="ll-time">{fmtTime(l.t)}</span>
                <span className={`ll-level ${l.level}`}>{l.level}</span>
                <span className="ll-source">{l.source}</span>
                <span className="ll-msg">{l.msg}</span>
                <span className="ll-copy"><IconButton icon={Copy} label="Copy entry" onClick={() => copyLine(l)} /></span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
