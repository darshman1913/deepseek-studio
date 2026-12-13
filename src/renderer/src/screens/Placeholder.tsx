import { Folder, MessagesSquare, Cpu, Activity, Settings } from 'lucide-react'
import { EmptyState } from '../components/ui'
import type { Screen } from '../lib/types'

const MAP: Record<string, { icon: typeof Folder; title: string; hint: string }> = {
  projects: { icon: Folder, title: 'Projects', hint: 'The projects workspace is being built in the next phase.' },
  sessions: { icon: MessagesSquare, title: 'Sessions', hint: 'The coding workspace is the next screen to be implemented.' },
  models: { icon: Cpu, title: 'Models', hint: 'The model browser is being built in the next phase.' },
  activity: { icon: Activity, title: 'Activity', hint: 'The diagnostics log view is being built in the next phase.' },
  settings: { icon: Settings, title: 'Settings', hint: 'Settings are being built in the next phase.' }
}

export function Placeholder({ screen }: { screen: Screen }) {
  const m = MAP[screen] ?? MAP.projects
  return (
    <div className="page">
      <div className="page-inner">
        <div className="page-head"><div><div className="page-title">{m.title}</div></div></div>
        <div style={{ height: 'calc(100vh - 220px)' }}>
          <EmptyState icon={m.icon} title={`${m.title} coming next`} hint={m.hint} />
        </div>
      </div>
    </div>
  )
}
