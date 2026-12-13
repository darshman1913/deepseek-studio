/* Browser-only mock of the preload API, for fast UI iteration in a plain browser.
   Activates only when window.studio is absent (i.e. not running inside Electron).
   Never used in the packaged app. */
import type { Status, StudioState, Project, LogEntry } from './types'

function installDevMock() {
  if ((window as any).studio) return
  const state: StudioState = { model: 'deepseek-v4-1-flash', mode: 'studio', permission: 'protected', theme: 'dark' }
  const status: Status = {
    proxy: true, router: true, venice: 'ok', account: 'you@example.com',
    models: ['deepseek-v4-1-flash', 'z-ai-glm-5-3-flash', 'deepseek-v4-1-flash-uncensored', 'qwen3-coder-480b-a35b-instruct-turbo'],
    model: state.model, mode: state.mode, latencyMs: 128
  }
  const projects: Project[] = [
    { name: 'demo-site', path: 'C:\\Users\\you\\DeepSeek Projects\\demo-site', modified: Date.now() - 4 * 60000 },
    { name: 'landing-page', path: 'C:\\Users\\you\\DeepSeek Projects\\landing-page', modified: Date.now() - 3 * 3600000 },
    { name: 'api-sandbox', path: 'C:\\Users\\you\\DeepSeek Projects\\api-sandbox', modified: Date.now() - 2 * 86400000 }
  ]
  const logs: LogEntry[] = [
    { t: Date.now() - 9000, level: 'info', source: 'proxy', msg: 'Proxy is ready on 3456.' },
    { t: Date.now() - 7000, level: 'info', source: 'router', msg: 'Router is ready on 3457.' },
    { t: Date.now() - 2000, level: 'info', source: 'agent', msg: 'Launched agent in "demo-site" (studio, protected).' }
  ]
  const noop = async () => ({ ok: true })
  ;(window as any).studio = {
    getStatus: async () => status,
    startServices: noop, stopServices: noop, startProxy: noop, startRouter: noop, reloadProxy: noop, login: noop,
    getState: async () => state,
    setState: async (p: Partial<StudioState>) => { Object.assign(state, p); return { ...state } },
    listProjects: async () => projects,
    createProject: async () => ({ ok: true }),
    chooseFolder: async () => ({ canceled: true }),
    openFolder: noop, launchAgent: noop,
    getAppInfo: async () => ({ version: '1.0.0', electron: '33.0.0', chrome: '130.0.0', node: '20.18.0', userData: 'C:\\Users\\you\\AppData\\Roaming\\DeepSeek Studio' }),
    openUserData: noop,
    clipboardWrite: async (t: string) => { try { await navigator.clipboard?.writeText(t) } catch { /* ignore */ } },
    clipboardRead: async () => { try { return await navigator.clipboard?.readText() } catch { return '' } },
    getLogs: async () => logs, clearLogs: async () => true,
    openExternal: noop,
    listSessions: async () => [],
    createSession: async () => ({ id: 's_mock', title: 'demo-site', projectPath: projects[0].path, projectName: 'demo-site', model: state.model, mode: state.mode, permission: state.permission, createdAt: Date.now(), status: 'running' }),
    writeSession: noop, resizeSession: noop, killSession: noop,
    onPtyData: (cb: (p: { id: string; data: string }) => void) => {
      // emit a short demo banner so the browser preview shows terminal styling
      setTimeout(() => cb({ id: 's_mock', data: '\x1b[38;5;68m●\x1b[0m DeepSeek agent ready in \x1b[1mdemo-site\x1b[0m\r\n\x1b[90mModel: deepseek-v4-1-flash · Studio team · protected\x1b[0m\r\n\r\n\x1b[38;5;68m❯\x1b[0m ' }), 400)
      return () => {}
    },
    onPtyExit: () => () => {},
    onStatus: () => () => {}, onLog: () => () => {}, onWindowState: () => () => {}, onWindowFocus: () => () => {}
  }
}

// auto-run on import (must be imported before any module that reads window.studio)
installDevMock()
