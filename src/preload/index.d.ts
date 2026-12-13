import type { StudioApi } from './index'

export type Permission = 'protected' | 'bypass'
export interface StudioState { model: string; mode: 'studio' | 'solo'; permission: Permission; theme: 'dark' | 'light' | 'system' }
export interface Status {
  proxy: boolean; router: boolean; venice: 'ok' | 'signed_out' | 'down'
  account: string | null; models: string[]; model: string; mode: string; latencyMs: number | null
}
export interface Project { name: string; path: string; modified: number }
export interface LogEntry { t: number; level: 'info' | 'warn' | 'error'; source: string; msg: string }

declare global {
  interface Window { studio: StudioApi }
}
