/**
 * Backend path resolution for the main process.
 *
 * The app needs to know where your venice-web-proxy checkout and your projects
 * folder live. Rather than hardcode machine-specific paths, they are read from
 * environment variables (optionally via a local, gitignored `.env`), with
 * neutral defaults. This keeps nothing machine-specific in source and lets
 * anyone point the app at their own locations.
 *
 *   DEEPSEEK_PROXY_DIR      where venice-web-proxy is cloned
 *   DEEPSEEK_PROJECTS_DIR   where your agent projects live
 *   DEEPSEEK_LAUNCHER       optional external-terminal launcher script
 *
 * See `.env.example`.
 */
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { app } from 'electron'

const HOME = os.homedir()

/**
 * Load KEY=VALUE lines from a `.env` file into process.env without overwriting
 * anything already set. Checked in the working directory (development) and in
 * the app's user-data directory (packaged app).
 */
function loadDotenv(): void {
  const files: string[] = []
  try { files.push(path.join(process.cwd(), '.env')) } catch { /* ignore */ }
  try { files.push(path.join(app.getPath('userData'), '.env')) } catch { /* app not ready */ }
  for (const file of files) {
    try {
      if (!existsSync(file)) continue
      for (const raw of readFileSync(file, 'utf8').split(/\r?\n/)) {
        const line = raw.trim()
        if (!line || line.startsWith('#')) continue
        const eq = line.indexOf('=')
        if (eq < 1) continue
        const key = line.slice(0, eq).trim()
        let val = line.slice(eq + 1).trim()
        if (val.length >= 2 && ((val[0] === '"' && val.endsWith('"')) || (val[0] === "'" && val.endsWith("'")))) {
          val = val.slice(1, -1)
        }
        if (!(key in process.env)) process.env[key] = val
      }
    } catch { /* ignore a malformed .env */ }
  }
}

loadDotenv()

export const PROXY_DIR = process.env.DEEPSEEK_PROXY_DIR || path.join(HOME, 'venice-web-proxy')
export const PROJECTS_DIR = process.env.DEEPSEEK_PROJECTS_DIR || path.join(HOME, 'DeepSeek Projects')
export const LAUNCHER = process.env.DEEPSEEK_LAUNCHER || path.join(HOME, 'venice-claude.ps1')
