# Architecture

DeepSeek Studio is a thin, well-behaved desktop shell around an agent engine and two local services. The app itself holds no model logic — it supervises processes, manages sessions, and gives the agent a real terminal.

## The stack at a glance

```mermaid
flowchart TD
    subgraph app["DeepSeek Studio (Electron)"]
        UI["Renderer<br/>React 19 + xterm.js"]
        Main["Main process<br/>services.ts · pty.ts"]
        UI <-->|"IPC (preload bridge)"| Main
    end

    Main -->|spawns & supervises| Boss["Claude Code CLI<br/>(agent engine)"]
    Main -->|starts| Router["claude-code-router<br/>:3457"]
    Main -->|starts| Proxy["venice-web-proxy<br/>:3456"]

    Boss -->|ANTHROPIC_BASE_URL| Router
    Router -->|routes per task| Proxy
    Proxy -->|"__client cookie"| Venice[("Venice.ai web")]
    Venice --> Models["DeepSeek · GLM · Qwen · Nemotron · …"]

    Boss -.->|MCP| Orch["Orchestra MCP<br/>delegate · research · generate_image"]
    Orch -->|per-role model| Proxy
    Orch -.->|MCP| Img["venice-images MCP"]
    Img --> Proxy
```

## Components

### The app (this repository)

**Main process** — `src/main/`

- `index.ts` — application entry. On launch it starts the proxy and router, registers IPC handlers, and creates the window.
- `services.ts` — lifecycle for the local services (proxy + router), persisted app state (model, mode, permission, theme), and the external-launch path.
- `pty.ts` — the `PtyManager`. It spawns the Claude Code CLI as a pseudo-terminal child with the right environment (router base URL, timeouts, telemetry off) and, in Studio mode, writes the MCP config that wires in the Orchestra and image tools.

**Preload** — `src/preload/` — a context-isolated bridge exposing a minimal, typed API to the renderer.

**Renderer** — `src/renderer/` — a React 19 + TypeScript UI with screens for Overview, Projects, Sessions, Models, Activity, and Settings; an `AgentTerminal` built on xterm.js; a command palette; and a small state store.

### The agent engine

The **Claude Code CLI** runs as the agent. Its `ANTHROPIC_BASE_URL` points at the local router instead of Anthropic, and it authenticates with a local placeholder token — no Anthropic subscription is involved. In Studio mode it runs as the *orchestrator* and delegates through the Orchestra; in Solo mode it talks to one model directly.

### The Orchestra — `resources/orchestrator/mcp-orchestrator.mjs`

An MCP server that gives the orchestrator its team. It exposes `list_team`, `delegate`, `delegate_parallel`, `research`, and `generate_image`. Each role maps to a specific Venice model (with a fallback), so the orchestrator picks a *role* and the Orchestra resolves the *model*. It ships unpacked (run by its own Node process) and is resolved at runtime from the app's resources path.

### Local services (external projects)

- **[claude-code-router](https://github.com/musistudio/claude-code-router)** (`:3457`) — routes each request to a model by task shape: a default model, a background model, a reasoning ("think") model, and a long-context model past a size threshold.
- **[venice-web-proxy](https://github.com/Vednix/venice-web-proxy)** (`:3456`) — presents your Venice **web** session as an OpenAI-compatible API, including tool-call emulation and image generation. It is a separate, third-party project and is **not** part of this repository.

## Request lifecycle (Studio mode)

1. You give the agent a task in the terminal.
2. The orchestrator loads its team (the Orchestra MCP tools) and decides how to split the work.
3. For each piece it calls `delegate` / `delegate_parallel` with a **role**; the Orchestra resolves the role to a model and calls the proxy.
4. The router and proxy forward each call to Venice using your web-session cookie; Venice runs the chosen model and streams the result back.
5. The orchestrator assembles the pieces, writes files, runs commands, and reports back in the terminal.

## Studio vs Solo

- **Solo** — the main model answers every request directly. Simple and fast for focused work.
- **Studio** — the main model orchestrates a team. Better for multi-part tasks (research + code + images) where different models each do what they are best at.

The main model is **your pick** in both modes; the Orchestra decides the specialists.

## Security boundaries

- The app, router, and proxy all bind to `localhost` only.
- The proxy contacts only two hosts upstream (`clerk.venice.ai` and `outerface.venice.ai`) and sends only the `__client` session cookie.
- The Venice session is stored by the proxy as a `0600` file and is never read by, or stored in, this app.
- Telemetry is disabled for the agent process.

See [SECURITY.md](../SECURITY.md) for the credential-handling rules and the Terms-of-Service caveat.
