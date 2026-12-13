import { contextBridge, ipcRenderer } from 'electron'

const api = {
  // services + health
  getStatus: () => ipcRenderer.invoke('status:get'),
  startServices: () => ipcRenderer.invoke('services:start'),
  stopServices: () => ipcRenderer.invoke('services:stop'),
  startProxy: () => ipcRenderer.invoke('proxy:start'),
  startRouter: () => ipcRenderer.invoke('router:start'),
  reloadProxy: () => ipcRenderer.invoke('proxy:reload'),
  login: () => ipcRenderer.invoke('auth:login'),

  // persisted state
  getState: () => ipcRenderer.invoke('state:get'),
  setState: (patch: Record<string, unknown>) => ipcRenderer.invoke('state:set', patch),

  // projects
  listProjects: () => ipcRenderer.invoke('projects:list'),
  createProject: (name: string) => ipcRenderer.invoke('projects:create', name),
  chooseFolder: () => ipcRenderer.invoke('projects:choose'),
  openFolder: (p: string) => ipcRenderer.invoke('projects:openFolder', p),

  // agent (external window)
  launchAgent: (opts: Record<string, unknown>) => ipcRenderer.invoke('agent:launch', opts),

  // embedded terminal sessions
  listSessions: () => ipcRenderer.invoke('session:list'),
  createSession: (opts: Record<string, unknown>) => ipcRenderer.invoke('session:create', opts),
  writeSession: (id: string, data: string) => ipcRenderer.invoke('session:write', id, data),
  resizeSession: (id: string, cols: number, rows: number) => ipcRenderer.invoke('session:resize', id, cols, rows),
  killSession: (id: string) => ipcRenderer.invoke('session:kill', id),
  onPtyData: (cb: (p: { id: string; data: string }) => void) => {
    const h = (_e: unknown, p: { id: string; data: string }) => cb(p)
    ipcRenderer.on('pty:data', h)
    return () => ipcRenderer.removeListener('pty:data', h)
  },
  onPtyExit: (cb: (p: { id: string; code: number }) => void) => {
    const h = (_e: unknown, p: { id: string; code: number }) => cb(p)
    ipcRenderer.on('pty:exit', h)
    return () => ipcRenderer.removeListener('pty:exit', h)
  },

  // app info
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  openUserData: () => ipcRenderer.invoke('app:openUserData'),

  // clipboard (for the embedded terminal)
  clipboardWrite: (text: string) => ipcRenderer.invoke('clipboard:write', text),
  clipboardRead: () => ipcRenderer.invoke('clipboard:read') as Promise<string>,

  // activity
  getLogs: () => ipcRenderer.invoke('logs:get'),
  clearLogs: () => ipcRenderer.invoke('logs:clear'),

  openExternal: (url: string) => ipcRenderer.invoke('shell:openExternal', url),

  // events (main -> renderer)
  onStatus: (cb: (s: unknown) => void) => {
    const h = (_e: unknown, s: unknown) => cb(s)
    ipcRenderer.on('status:update', h)
    return () => ipcRenderer.removeListener('status:update', h)
  },
  onLog: (cb: (e: unknown) => void) => {
    const h = (_e: unknown, entry: unknown) => cb(entry)
    ipcRenderer.on('log:entry', h)
    return () => ipcRenderer.removeListener('log:entry', h)
  },
  onWindowState: (cb: (s: { maximized: boolean }) => void) => {
    const h = (_e: unknown, s: { maximized: boolean }) => cb(s)
    ipcRenderer.on('window:state', h)
    return () => ipcRenderer.removeListener('window:state', h)
  },
  onWindowFocus: (cb: (focused: boolean) => void) => {
    const h = (_e: unknown, f: boolean) => cb(f)
    ipcRenderer.on('window:focus', h)
    return () => ipcRenderer.removeListener('window:focus', h)
  }
}

contextBridge.exposeInMainWorld('studio', api)
export type StudioApi = typeof api
