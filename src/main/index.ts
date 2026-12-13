import { app, shell, BrowserWindow, ipcMain, dialog, nativeTheme, session, clipboard, Menu } from 'electron'
import path from 'node:path'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import * as svc from './services'
import { PtyManager } from './pty'

const isDev = !!process.env.ELECTRON_RENDERER_URL
let win: BrowserWindow | null = null

const ptys = new PtyManager(
  (id, data) => { try { win?.webContents.send('pty:data', { id, data }) } catch { /* ignore */ } },
  (id, code) => { try { win?.webContents.send('pty:exit', { id, code }) } catch { /* ignore */ } }
)

// ---- window bounds persistence --------------------------------------------
interface Bounds { width: number; height: number; x?: number; y?: number; maximized?: boolean }
const boundsFile = () => path.join(app.getPath('userData'), 'window-state.json')
function loadBounds(): Bounds {
  try { return JSON.parse(readFileSync(boundsFile(), 'utf8')) } catch { return { width: 1440, height: 900 } }
}
function saveBounds() {
  if (!win) return
  try {
    const maximized = win.isMaximized()
    const b = win.getNormalBounds()
    mkdirSync(path.dirname(boundsFile()), { recursive: true })
    writeFileSync(boundsFile(), JSON.stringify({ ...b, maximized }, null, 2))
  } catch { /* ignore */ }
}

function captionColors() {
  const dark = nativeTheme.shouldUseDarkColors
  return { color: dark ? '#1b1c1f' : '#f4f4f6', symbolColor: dark ? '#a0a3ad' : '#44474f', height: 40 }
}

function createWindow() {
  // No native menu bar: a frameless premium window shouldn't show one, and the
  // default menu's global Ctrl+C accelerator would otherwise hijack the agent
  // terminal's interrupt. Text inputs keep Ctrl+C/V/X/A via Chromium on Windows;
  // the terminal wires its own clipboard (see clipboard:read/write IPC).
  Menu.setApplicationMenu(null)
  const b = loadBounds()
  win = new BrowserWindow({
    width: b.width, height: b.height, x: b.x, y: b.y,
    minWidth: 960, minHeight: 640,
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#141517' : '#f4f4f6',
    titleBarStyle: 'hidden',
    titleBarOverlay: captionColors(),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  })

  if (b.maximized) win.maximize()
  win.once('ready-to-show', () => win?.show())

  win.on('close', saveBounds)
  win.on('maximize', () => win?.webContents.send('window:state', { maximized: true }))
  win.on('unmaximize', () => win?.webContents.send('window:state', { maximized: false }))
  win.on('focus', () => win?.webContents.send('window:focus', true))
  win.on('blur', () => win?.webContents.send('window:focus', false))

  // keep the OS caption buttons in step with the theme
  nativeTheme.on('updated', () => { try { win?.setTitleBarOverlay(captionColors()) } catch { /* ignore */ } })

  // security: block in-app navigation and new windows; open external links in the browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => {
    const ok = isDev && process.env.ELECTRON_RENDERER_URL && url.startsWith(process.env.ELECTRON_RENDERER_URL)
    if (!ok) e.preventDefault()
  })

  if (isDev) win.loadURL(process.env.ELECTRON_RENDERER_URL as string)
  else win.loadFile(path.join(__dirname, '../renderer/index.html'))

  // push status + logs to the renderer
  const poll = setInterval(async () => {
    if (!win || win.isDestroyed()) return
    // Revive a service that crashed while the user wants it running (e.g. ccr dying mid-request).
    // Fire-and-forget: reentrancy-guarded inside, so it never stacks or delays the status push.
    void svc.tickWatchdog()
    try { win.webContents.send('status:update', await svc.getStatus()) } catch { /* ignore */ }
  }, 3000)
  svc.onLog((e) => { try { win?.webContents.send('log:entry', e) } catch { /* ignore */ } })
  win.on('closed', () => { clearInterval(poll); win = null })
}

// ---- Content-Security-Policy -----------------------------------------------
function installCsp() {
  session.defaultSession.webRequest.onHeadersReceived((details, cb) => {
    const csp = isDev
      ? "default-src 'self' 'unsafe-inline' data: blob: ws://localhost:* http://localhost:*; img-src 'self' data: blob:;"
      : "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; script-src 'self'; connect-src 'self'"
    cb({ responseHeaders: { ...details.responseHeaders, 'Content-Security-Policy': [csp] } })
  })
}

// ---- IPC: validated, narrow surface ----------------------------------------
function registerIpc() {
  ipcMain.handle('status:get', () => svc.getStatus())
  ipcMain.handle('services:start', () => svc.startAll())
  ipcMain.handle('services:stop', () => svc.stopAll())
  ipcMain.handle('proxy:start', () => svc.startProxy())
  ipcMain.handle('router:start', () => svc.startRouter())
  ipcMain.handle('proxy:reload', () => svc.reloadProxy())
  ipcMain.handle('auth:login', () => svc.startLogin())

  ipcMain.handle('state:get', () => svc.loadState())
  ipcMain.handle('state:set', (_e, patch) => {
    const s = svc.saveState(patch && typeof patch === 'object' ? patch : {})
    if (patch?.theme) nativeTheme.themeSource = patch.theme
    return s
  })

  ipcMain.handle('projects:list', () => svc.listProjects())
  ipcMain.handle('projects:create', (_e, name) => svc.createProject(String(name ?? '')))
  ipcMain.handle('projects:choose', async () => {
    if (!win) return { canceled: true }
    const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] })
    return { canceled: r.canceled, path: r.filePaths[0] ?? null }
  })
  ipcMain.handle('projects:openFolder', (_e, p) => shell.openPath(String(p ?? '')))

  ipcMain.handle('agent:launch', (_e, opts) => svc.launchAgent(opts && typeof opts === 'object' ? opts : {}))

  // embedded terminal sessions
  ipcMain.handle('session:list', () => ptys.list())
  ipcMain.handle('session:create', async (_e, opts) => {
    const st = svc.loadState()
    await svc.startProxy(); await svc.startRouter()
    return ptys.create({
      project: opts?.project,
      model: opts?.model || st.model,
      mode: opts?.mode || st.mode,
      permission: opts?.permission || st.permission,
      cols: opts?.cols, rows: opts?.rows
    })
  })
  ipcMain.handle('session:write', (_e, id, data) => { ptys.write(String(id), String(data)); return true })
  ipcMain.handle('session:resize', (_e, id, cols, rows) => { ptys.resize(String(id), Number(cols), Number(rows)); return true })
  ipcMain.handle('session:kill', (_e, id) => { ptys.kill(String(id)); return true })

  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    userData: app.getPath('userData')
  }))
  ipcMain.handle('app:openUserData', () => shell.openPath(app.getPath('userData')))

  // clipboard (terminal copy/paste, via Electron's own clipboard — no renderer permission needed)
  ipcMain.handle('clipboard:write', (_e, text: string) => { clipboard.writeText(String(text ?? '')) })
  ipcMain.handle('clipboard:read', () => clipboard.readText())

  ipcMain.handle('logs:get', () => svc.getLogs())
  ipcMain.handle('logs:clear', () => { svc.clearLogs(); return true })

  ipcMain.handle('shell:openExternal', (_e, url) => {
    const u = String(url ?? '')
    if (u.startsWith('https://')) { shell.openExternal(u); return true }
    return false
  })
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus() } })

  app.whenReady().then(() => {
    const st = svc.loadState()
    nativeTheme.themeSource = st.theme || 'dark'
    installCsp()
    registerIpc()
    createWindow()
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
  })

  app.on('before-quit', () => { try { ptys.killAll() } catch { /* ignore */ } })
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
}
