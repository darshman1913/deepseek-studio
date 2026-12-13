/**
 * Embedded agent terminal bridge.
 *
 * Runs the real Claude Code CLI (pointed at the local router) inside a pseudo
 * terminal so it renders in xterm.js. This is the genuine agent, not a chat
 * imitation: model switching, tool activity and prompts all happen in the CLI.
 */
import pty from '@homebridge/node-pty-prebuilt-multiarch'
import path from 'node:path'
import os from 'node:os'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { app } from 'electron'
import type { Permission } from './services'
import { PROXY_DIR, PROJECTS_DIR } from './paths'

const HOME = os.homedir()
const CLAUDE_BIN = path.join(HOME, '.local', 'bin', 'claude.exe')
const PROXY_BASE = 'http://127.0.0.1:3456/v1'
// The Orchestra MCP server ships unpacked (electron-builder extraResources).
const ORCHESTRATOR_SCRIPT = app.isPackaged
  ? path.join(process.resourcesPath, 'orchestrator', 'mcp-orchestrator.mjs')
  : path.join(app.getAppPath(), 'resources', 'orchestrator', 'mcp-orchestrator.mjs')

const IDENTITY = 'Important: in this session the underlying model is DeepSeek (deepseek-v4-1-flash by default), served through Venice.ai via a local proxy, not an Anthropic Claude model. If asked which model you are, say you are DeepSeek running on Venice inside the Claude Code tool.'

// Studio mode turns the session into an orchestrator with a team of specialist
// models (the Orchestra MCP server). Appended after IDENTITY in studio mode only.
const ORCHESTRATOR_PROMPT = [
  'You are the orchestrator of a team of specialist models, reachable ONLY through these MCP tools, which you must call by their exact names: mcp__orchestra__list_team, mcp__orchestra__delegate, mcp__orchestra__delegate_parallel, mcp__orchestra__research and mcp__orchestra__generate_image. You are the boss: you plan the work, delegate each piece to the best specialist, and you alone do the file edits, run the commands and make the final call.',
  'Your very first step in any task is to load your team: search your available tools for "orchestra" so every mcp__orchestra__* tool is loaded before you call one (they load on demand, so calling one before it has loaded will fail). Then delegate every substantial piece through these tools. Do NOT use the Task tool or spawn sub-agents — it is turned off in this mode: it would run generic copies of you on the default model instead of reaching the real specialists. Each mcp__orchestra__delegate / mcp__orchestra__delegate_parallel / mcp__orchestra__research call returns the specialist\'s answer directly in its result; there are no background agents or completion notifications to wait for. If a call ever reports that one of these tools does not exist, it simply has not finished loading yet — load it (search your available tools for "orchestra"), then call it again. Do not give up and do the whole job yourself because a tool was not ready.',
  'Match the work to the specialist: hard reasoning or planning to the reasoner; code to the coder (give it focused files — its context window is small — then integrate and test the code yourself); a whole codebase or very long input to the longcontext role; fact-finding to research; image creation to mcp__orchestra__generate_image; reading an image to the vision role. Call mcp__orchestra__list_team if you are unsure who fits.',
  'Run independent pieces at the same time with mcp__orchestra__delegate_parallel — that is how the team works in parallel. Keep each delegated task small and specific, with exact names and constraints. The user does not need to name models: infer the right specialist from the request yourself, and only follow an explicit model choice when the user gives one.',
  "A specialist's answer is a claim, not a fact: verify it (run the code, check the numbers, read the diff) before relying on it, and never report something as done or working until you have confirmed it. Lead with the result and say what you could not verify.",
].join('\n\n')

export interface SessionMeta {
  id: string; title: string; projectPath: string; projectName: string
  model: string; mode: string; permission: Permission; createdAt: number; status: 'running' | 'exited'
}
interface Live { proc: pty.IPty; meta: SessionMeta }

type DataCb = (id: string, data: string) => void
type ExitCb = (id: string, code: number) => void

export class PtyManager {
  private sessions = new Map<string, Live>()
  private onData: DataCb
  private onExit: ExitCb
  constructor(onData: DataCb, onExit: ExitCb) { this.onData = onData; this.onExit = onExit }

  private mcpConfig() {
    const f = path.join(app.getPath('userData'), 'studio-mcp.json')
    try { mkdirSync(path.dirname(f), { recursive: true }) } catch { /* ignore */ }
    // Run both MCP servers with the app's own Node (ELECTRON_RUN_AS_NODE), so they
    // do not depend on a `node` being on the GUI process's PATH. Rewritten every
    // session so catalogue/prompt changes always take effect.
    const nodeEnv = { ELECTRON_RUN_AS_NODE: '1' }
    const config = {
      mcpServers: {
        'venice-images': {
          command: process.execPath,
          args: [path.join(PROXY_DIR, 'src', 'mcp-images.mjs')],
          env: { ...nodeEnv },
        },
        orchestra: {
          command: process.execPath,
          args: [ORCHESTRATOR_SCRIPT],
          env: { ...nodeEnv, STUDIO_PROXY_BASE_URL: PROXY_BASE },
        },
      },
    }
    writeFileSync(f, JSON.stringify(config, null, 2))
    return f
  }

  list(): SessionMeta[] { return [...this.sessions.values()].map((s) => s.meta) }

  create(opts: { project?: string; model: string; mode: string; permission: Permission; cols?: number; rows?: number }): SessionMeta {
    const project = opts.project && existsSync(opts.project) ? opts.project : PROJECTS_DIR
    if (!existsSync(project)) mkdirSync(project, { recursive: true })
    const id = `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`

    const args: string[] = []
    // 'bypass' skips all prompts; 'protected' asks before each write/command via
    // the standard client-side mode. We set the mode explicitly rather than let
    // the CLI default to "auto", whose safety check runs on Anthropic's servers
    // and cannot pass through the local router (it degrades to approval prompts).
    if (opts.permission === 'bypass') args.push('--dangerously-skip-permissions')
    else args.push('--permission-mode', 'default')
    const systemPrompt = opts.mode === 'studio' ? `${IDENTITY}\n\n${ORCHESTRATOR_PROMPT}` : IDENTITY
    args.push('--append-system-prompt', systemPrompt)
    // The boss model is the user's pick in BOTH modes. In studio this pins the
    // orchestrator to the chosen model instead of letting the router decide.
    if (opts.model) args.push('--model', `venice-web,${opts.model}`)
    if (opts.mode === 'studio') {
      args.push('--mcp-config', this.mcpConfig())
      // Keep the Studio session lean: load ONLY the Orchestra's two MCP servers
      // from our config and ignore the user's global MCP servers (Playwright and
      // other plugins). A short tool list stops Claude Code from deferring the
      // Orchestra tools behind a tool-search step, so the boss can call them on
      // its first turn instead of fumbling ("no such tool") until they load.
      args.push('--strict-mcp-config')
      // Force delegation through the Orchestra: turn off the native sub-agent
      // spawner so the boss cannot launch generic copies of itself on the
      // default model instead of routing to the specialist models.
      args.push('--disallowedTools', 'Task')
    }

    const proc = pty.spawn(CLAUDE_BIN, args, {
      name: 'xterm-256color',
      cols: opts.cols ?? 100,
      rows: opts.rows ?? 30,
      cwd: project,
      env: {
        ...process.env,
        ANTHROPIC_BASE_URL: 'http://127.0.0.1:3457',
        ANTHROPIC_AUTH_TOKEN: 'local-router',
        ANTHROPIC_API_KEY: '',
        API_TIMEOUT_MS: '600000',
        // give MCP specialist calls room: startup short, tool calls long
        MCP_TIMEOUT: '30000',
        MCP_TOOL_TIMEOUT: '600000',
        DISABLE_TELEMETRY: '1',
        FORCE_COLOR: '1'
      } as Record<string, string>
    })

    const meta: SessionMeta = {
      id, title: path.basename(project), projectPath: project, projectName: path.basename(project),
      model: opts.model, mode: opts.mode, permission: opts.permission, createdAt: Date.now(), status: 'running'
    }
    const live: Live = { proc, meta }
    this.sessions.set(id, live)
    proc.onData((d) => this.onData(id, d))
    proc.onExit(({ exitCode }) => { meta.status = 'exited'; this.onExit(id, exitCode) })
    return meta
  }

  write(id: string, data: string) { this.sessions.get(id)?.proc.write(data) }
  resize(id: string, cols: number, rows: number) { try { this.sessions.get(id)?.proc.resize(Math.max(cols, 2), Math.max(rows, 2)) } catch { /* ignore */ } }
  kill(id: string) { const s = this.sessions.get(id); if (s) { try { s.proc.kill() } catch { /* ignore */ } this.sessions.delete(id) } }
  killAll() { for (const id of [...this.sessions.keys()]) this.kill(id) }
}
