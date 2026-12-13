import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react'
import type { Status, StudioState, Project, LogEntry } from './types'

const api = window.studio

interface StoreValue {
  status: Status | null
  state: StudioState | null
  projects: Project[]
  logs: LogEntry[]
  latency: number[]
  refreshProjects: () => Promise<void>
  setState: (patch: Partial<StudioState>) => Promise<void>
}

const StoreCtx = createContext<StoreValue | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status | null>(null)
  const [state, setLocalState] = useState<StudioState | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [latency, setLatency] = useState<number[]>([])

  const refreshProjects = useCallback(async () => {
    setProjects((await api.listProjects()) as Project[])
  }, [])

  const setState = useCallback(async (patch: Partial<StudioState>) => {
    const next = (await api.setState(patch as Record<string, unknown>)) as StudioState
    setLocalState(next)
    if (patch.theme) applyTheme(next.theme)
  }, [])

  useEffect(() => {
    let alive = true
    ;(async () => {
      const [st, s] = await Promise.all([api.getState(), api.getStatus()])
      if (!alive) return
      setLocalState(st as StudioState)
      applyTheme((st as StudioState).theme)
      setStatus(s as Status)
      setLogs((await api.getLogs()) as LogEntry[])
      await refreshProjects()
    })()
    const offStatus = api.onStatus((s) => {
      const st = s as Status
      setStatus(st)
      if (st.latencyMs != null) setLatency((p) => [...p.slice(-59), st.latencyMs as number])
    })
    const offLog = api.onLog((e) => setLogs((p) => [...p.slice(-499), e as LogEntry]))
    return () => { alive = false; offStatus(); offLog() }
  }, [refreshProjects])

  return (
    <StoreCtx.Provider value={{ status, state, projects, logs, latency, refreshProjects, setState }}>
      {children}
    </StoreCtx.Provider>
  )
}

export function useStore() {
  const v = useContext(StoreCtx)
  if (!v) throw new Error('useStore outside provider')
  return v
}

export function applyTheme(pref: StudioState['theme']) {
  const root = document.documentElement
  if (pref === 'system') {
    const dark = window.matchMedia('(prefers-color-scheme: dark)').matches
    root.setAttribute('data-theme', dark ? 'dark' : 'light')
  } else {
    root.setAttribute('data-theme', pref)
  }
}
