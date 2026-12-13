# Contributing

Thanks for your interest in DeepSeek Studio. This guide covers local setup and the conventions the project follows.

## Development setup

```powershell
git clone https://github.com/YOUR_USERNAME/deepseek-studio.git
cd deepseek-studio
npm install
npm run dev
```

You also need the two local services running — see [docs/installation.md](docs/installation.md).

## Project layout

- `src/main/` — Electron main process (service lifecycle, PTY sessions, IPC)
- `src/preload/` — the context-isolated bridge
- `src/renderer/` — the React UI
- `resources/orchestrator/` — the Orchestra MCP server

A fuller tour is in [docs/architecture.md](docs/architecture.md).

## Conventions

- **TypeScript** throughout the app; keep the main/renderer boundary clean (no Node APIs in the renderer — go through the preload bridge).
- Match the existing style; keep changes focused and small.
- Don't introduce heavy dependencies without a good reason.

## Scope

- The **venice-web-proxy** and **claude-code-router** are separate upstream projects. Bugs or features there belong in [their](https://github.com/Vednix/venice-web-proxy) [repositories](https://github.com/musistudio/claude-code-router), not here.

## Before you open a pull request

- `npm run build` succeeds.
- You've run the app and exercised the change.
- **No secrets, cookies, logs, or personal paths** are in the diff. (Check against [.gitignore](.gitignore).)
- Describe what changed and why, and link any related issue.

## Reporting bugs and ideas

Use the issue templates. For anything security-related, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.
