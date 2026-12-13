export type Permission = 'protected' | 'bypass'
export type ThemePref = 'dark' | 'light' | 'system'

export interface StudioState {
  model: string
  mode: 'studio' | 'solo'
  permission: Permission
  theme: ThemePref
}

export interface Status {
  proxy: boolean
  router: boolean
  venice: 'ok' | 'signed_out' | 'down'
  account: string | null
  models: string[]
  model: string
  mode: string
  latencyMs: number | null
}

export interface Project { name: string; path: string; modified: number }
export interface SessionMeta {
  id: string; title: string; projectPath: string; projectName: string
  model: string; mode: string; permission: Permission; createdAt: number; status: 'running' | 'exited'
}
export interface LogEntry { t: number; level: 'info' | 'warn' | 'error'; source: string; msg: string }

export type Screen = 'overview' | 'projects' | 'sessions' | 'models' | 'activity' | 'settings'
