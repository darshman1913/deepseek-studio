/**
 * DeepSeek Studio - service layer (Electron main process).
 *
 * Ported from the original zero-dep control server. Manages the Venice proxy
 * and Claude Code Router lifecycle, health, model state, projects and agent
 * launch. No loopback HTTP: the renderer reaches these through typed IPC.
 *
 * Backend binaries stay in their existing locations and are referenced by
 * absolute path, so nothing the user already has is moved or rewritten.
 */
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync, renameSync, rmSync, openSync } from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import net from 'node:net'
import { app } from 'electron'
import { PROXY_DIR, PROJECTS_DIR, LAUNCHER } from './paths'

// ---- backend locations -----------------------------------------------------
// PROXY_DIR / PROJECTS_DIR / LAUNCHER come from ./paths (override via .env or
// DEEPSEEK_* env vars). Neutral defaults, so nothing machine-specific is here.
const HOME = os.homedir()
const CCR_CLI = path.join(HOME, 'AppData', 'Roaming', 'npm', 'node_modules', '@musistudio', 'claude-code-router', 'dist', 'cli.js')
const CCR_CMD = path.join(HOME, 'AppData', 'Roaming', 'npm', 'ccr.cmd')
const LEGACY_STATE = path.join(HOME, 'DeepSeek Studio', 'studio-state.json')

const PROXY_PORT = 3456
const ROUTER_PORT = 3457
// ccr writes a pid file; a crash leaves it stale and a fresh `start` can refuse to bind.
const CCR_PID = path.join(HOME, '.claude-code-router', '.claude-code-router.pid')

// Whether the user wants services running. The watchdog only revives them when true,
// so a deliberate Stop stays stopped.
let servicesDesired = false
let watchdogBusy = false

// state + mcp config live in the app's userData dir (mutable, per-user)
function userData(file: string) { return path.join(app.getPath('userData'), file) }
const STATE_FILE = () => userData('studio-state.json')
const MCP_FILE = () => userData('studio-mcp.json')

export type Permission = 'protected' | 'bypass'
export interface StudioState { model: string; mode: 'studio' | 'solo'; permission: Permission; theme: 'dark' | 'light' | 'system' }
export interface Status {
  proxy: boolean; router: boolean; venice: 'ok' | 'signed_out' | 'down'
  account: string | null; models: string[]; model: string; mode: string; latencyMs: number | null
}

// Studio sessions default to 'bypass': the orchestra is an autonomous multi-step
// agent, so per-action prompts would interrupt it constantly. 'protected' stays
// available (Settings) and now prompts cleanly through the local gateway.
const DEFAULT_STATE: StudioState = { model: 'deepseek-v4-1-flash', mode: 'studio', permission: 'bypass', theme: 'dark' }

// ---- activity log (ring buffer + live events) ------------------------------
export interface LogEntry { t: number; level: 'info' | 'warn' | 'error'; source: string; msg: string }
const LOG_MAX = 500
const logBuffer: LogEntry[] = []
type LogListener = (e: LogEntry) => void
const logListeners = new Set<LogListener>()
export function onLog(fn: LogListener) { logListeners.add(fn); return () => logListeners.delete(fn) }
export function getLogs() { return logBuffer.slice() }
export function clearLogs() { logBuffer.length = 0 }
function log(level: LogEntry['level'], source: string, msg: string) {
  const e: LogEntry = { t: Date.now(), level, source, msg }
  logBuffer.push(e); if (logBuffer.length > LOG_MAX) logBuffer.shift()
  logListeners.forEach((fn) => { try { fn(e) } catch { /* ignore */ } })
}

// ---- state -----------------------------------------------------------------
export function loadState(): StudioState {
  try { return { ...DEFAULT_STATE, ...JSON.parse(readFileSync(STATE_FILE(), 'utf8')) } }
  catch {
    // migrate legacy prefs once, if present
    try {
      const old = JSON.parse(readFileSync(LEGACY_STATE, 'utf8'))
      const s = { ...DEFAULT_STATE, model: old.model ?? DEFAULT_STATE.model, mode: old.mode ?? DEFAULT_STATE.mode }
      saveState(s); log('info', 'studio', 'Migrated preferences from the previous version.')
      return s
    } catch { return { ...DEFAULT_STATE } }
  }
}
export function saveState(patch: Partial<StudioState>): StudioState {
  const s = { ...loadState(), ...patch }
  try { mkdirSync(path.dirname(STATE_FILE()), { recursive: true }) } catch { /* ignore */ }
  writeFileSync(STATE_FILE(), JSON.stringify(s, null, 2))
  return s
}

// ---- low-level helpers -----------------------------------------------------
function portOpen(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket()
    socket.setTimeout(600)
    socket.once('connect', () => { socket.destroy(); resolve(true) })
    socket.once('timeout', () => { socket.destroy(); resolve(false) })
    socket.once('error', () => resolve(false))
    socket.connect(port, '127.0.0.1')
  })
}
async function waitPort(port: number, tries: number) {
  for (let i = 0; i < tries && !(await portOpen(port)); i++) await new Promise((r) => setTimeout(r, 500))
  return portOpen(port)
}
function killPort(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const ps = spawn('powershell', ['-NoProfile', '-Command',
      `Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue | ` +
      `Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }`],
      { windowsHide: true })
    ps.on('close', () => resolve(true))
    ps.on('error', () => resolve(false))
  })
}

async function veniceHealth(): Promise<{ state: Status['venice']; account: string | null }> {
  try {
    const r = await fetch(`http://127.0.0.1:${PROXY_PORT}/health?check=venice`, { signal: AbortSignal.timeout(6000) })
    const j: any = await r.json()
    const state = (j?.venice?.state ?? 'down') as Status['venice']
    return { state, account: j?.venice?.account ?? j?.account ?? null }
  } catch { return { state: 'down', account: null } }
}
async function listModels(): Promise<string[]> {
  try {
    const r = await fetch(`http://127.0.0.1:${PROXY_PORT}/v1/models`, { signal: AbortSignal.timeout(6000) })
    const j: any = await r.json()
    return (j?.data ?? []).map((m: any) => m.id)
  } catch { return [] }
}

// ---- lifecycle -------------------------------------------------------------
// Run a Node script using Electron's own bundled Node (ELECTRON_RUN_AS_NODE=1).
// In a packaged app `process.execPath` is the Electron binary, and there is no
// guarantee a `node` is on PATH — this makes the child a real Node process either way.
function spawnNode(scriptPath: string, args: string[], opts: { cwd: string; env?: Record<string, string>; logFile?: string }) {
  let out: 'ignore' | number = 'ignore'
  if (opts.logFile) {
    try { mkdirSync(path.dirname(opts.logFile), { recursive: true }); out = openSync(opts.logFile, 'a') } catch { out = 'ignore' }
  }
  return spawn(process.execPath, [scriptPath, ...args], {
    cwd: opts.cwd,
    detached: true,
    stdio: out === 'ignore' ? 'ignore' : ['ignore', out, out],
    windowsHide: true,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', ...(opts.env ?? {}) }
  })
}

// Remove a stale ccr pid file if the router is not actually listening, so a fresh start can bind.
function cleanStaleRouterPid() { try { if (existsSync(CCR_PID)) rmSync(CCR_PID, { force: true }) } catch { /* ignore */ } }

export async function startProxy(): Promise<boolean> {
  if (await portOpen(PROXY_PORT)) return true
  log('info', 'proxy', 'Starting Venice proxy.')
  const child = spawnNode(path.join(PROXY_DIR, 'src', 'proxy.mjs'), [], {
    cwd: PROXY_DIR, env: { VENICE_WEB_REASONING: 'disabled' }, logFile: userData('proxy.log')
  })
  child.on('error', (e) => log('error', 'proxy', `Spawn failed: ${e.message}`))
  child.unref()
  const ok = await waitPort(PROXY_PORT, 30)
  log(ok ? 'info' : 'error', 'proxy', ok ? 'Proxy is ready on 3456.' : 'Proxy did not bind within 15s.')
  return ok
}

export async function startRouter(): Promise<boolean> {
  if (await portOpen(ROUTER_PORT)) return true
  cleanStaleRouterPid()
  // run ccr's cli.js with Electron's bundled Node: no cmd/shell/PATH dependency
  if (existsSync(CCR_CLI)) {
    log('info', 'router', 'Starting Claude Code Router.')
    const child = spawnNode(CCR_CLI, ['start'], { cwd: path.dirname(CCR_CLI), logFile: userData('router.log') })
    child.on('error', (e) => log('error', 'router', `Spawn failed: ${e.message}`))
    child.unref()
  } else {
    log('warn', 'router', 'cli.js not found, falling back to ccr.cmd.')
    const ccr = existsSync(CCR_CMD) ? CCR_CMD : 'ccr.cmd'
    spawn(ccr, ['start'], { detached: true, stdio: 'ignore', shell: true }).unref()
  }
  const ok = await waitPort(ROUTER_PORT, 60)
  log(ok ? 'info' : 'error', 'router', ok ? 'Router is ready on 3457.' : 'Router did not bind within 30s.')
  return ok
}

export async function startAll() {
  servicesDesired = true
  const proxy = await startProxy()
  const router = await startRouter()
  return { proxy, router }
}
export async function stopAll() {
  servicesDesired = false
  log('info', 'studio', 'Stopping router and proxy.')
  await killPort(ROUTER_PORT); await killPort(PROXY_PORT)
  cleanStaleRouterPid()
  return { ok: true }
}

/**
 * Keep running services alive. ccr (the router) can crash mid-request; if the user
 * wants services up and a port has gone dark, bring it back. Called from the main
 * process status poll. Reentrancy-guarded so overlapping ticks don't double-spawn.
 */
export async function tickWatchdog() {
  if (!servicesDesired || watchdogBusy) return
  watchdogBusy = true
  try {
    if (!(await portOpen(PROXY_PORT))) { log('warn', 'proxy', 'Proxy stopped unexpectedly — restarting.'); await startProxy() }
    if (!(await portOpen(ROUTER_PORT))) { log('warn', 'router', 'Router stopped unexpectedly — restarting.'); await startRouter() }
  } finally { watchdogBusy = false }
}
export async function reloadProxy() {
  try { await fetch(`http://127.0.0.1:${PROXY_PORT}/reload`, { method: 'POST', signal: AbortSignal.timeout(8000) }); log('info', 'proxy', 'Reloaded Venice session.') }
  catch { log('warn', 'proxy', 'Reload request failed.') }
  return { ok: true }
}

export async function getStatus(): Promise<Status> {
  const t0 = Date.now()
  const [proxy, router] = await Promise.all([portOpen(PROXY_PORT), portOpen(ROUTER_PORT)])
  const venice = proxy ? await veniceHealth() : { state: 'down' as const, account: null }
  const models = proxy ? await listModels() : []
  const latencyMs = proxy ? Date.now() - t0 : null
  const st = loadState()
  return { proxy, router, venice: venice.state, account: venice.account, models, model: st.model, mode: st.mode, latencyMs }
}

// ---- projects --------------------------------------------------------------
export interface Project { name: string; path: string; modified: number }
export function listProjects(): Project[] {
  if (!existsSync(PROJECTS_DIR)) mkdirSync(PROJECTS_DIR, { recursive: true })
  return readdirSync(PROJECTS_DIR)
    .map((name) => path.join(PROJECTS_DIR, name))
    .filter((p) => { try { return statSync(p).isDirectory() } catch { return false } })
    .map((p) => ({ name: path.basename(p), path: p, modified: statSync(p).mtimeMs }))
    .sort((a, b) => b.modified - a.modified)
}
export function createProject(name: string): { ok: boolean; path?: string; error?: string } {
  const clean = String(name || '').replace(/[<>:"/\\|?*]/g, '').trim()
  if (!clean) return { ok: false, error: 'invalid name' }
  const dir = path.join(PROJECTS_DIR, clean)
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  log('info', 'projects', `Created project "${clean}".`)
  return { ok: true, path: dir }
}
/** Remove a project from the list only - never deletes files unless deleteFiles is explicit. */
export function removeProject(_p: string) { return { ok: true } }

export const paths = { PROXY_DIR, LAUNCHER, PROJECTS_DIR, CCR_CLI }

// ---- MCP config (image tools) ---------------------------------------------
function ensureMcpConfig() {
  const f = MCP_FILE()
  if (!existsSync(f)) {
    try { mkdirSync(path.dirname(f), { recursive: true }) } catch { /* ignore */ }
    writeFileSync(f, JSON.stringify({
      mcpServers: { 'venice-images': { command: 'node', args: [path.join(PROXY_DIR, 'src', 'mcp-images.mjs')] } }
    }, null, 2))
  }
  return f
}

// ---- login + agent launch --------------------------------------------------
export function startLogin() {
  const cmd = `node src/login.mjs --window; Invoke-RestMethod -Method Post http://127.0.0.1:${PROXY_PORT}/reload | Out-Null; Write-Host 'Signed in - you can close this window.' -ForegroundColor Green`
  const child = spawn('powershell', ['-NoExit', '-ExecutionPolicy', 'Bypass', '-Command', cmd], { cwd: PROXY_DIR, detached: true, stdio: 'ignore', windowsHide: false })
  child.unref()
  log('info', 'auth', 'Opened the Venice sign-in window.')
  return { ok: true }
}

export async function launchAgent(opts: { project?: string; model?: string; mode?: string; permission?: Permission }) {
  const st = loadState()
  const project = opts.project && existsSync(opts.project) ? opts.project : PROJECTS_DIR
  const model = opts.model || st.model
  const mode = opts.mode || st.mode
  const permission = opts.permission || st.permission
  if (!existsSync(project)) mkdirSync(project, { recursive: true })
  await startProxy(); await startRouter()
  const args = ['-NoExit', '-ExecutionPolicy', 'Bypass', '-File', LAUNCHER]
  if (permission === 'bypass') args.push('-Bypass')
  if (mode === 'solo' && model) args.push('--model', `venice-web,${model}`)
  if (mode === 'studio') args.push('--mcp-config', ensureMcpConfig())
  const child = spawn('powershell', args, { cwd: project, detached: true, stdio: 'ignore', windowsHide: false })
  child.unref()
  log('info', 'agent', `Launched agent in "${path.basename(project)}" (${mode}, ${permission}).`)
  return { ok: true }
}
