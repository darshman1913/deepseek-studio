<div align="center">

# DeepSeek Studio

**A premium desktop workspace for a Venice-backed coding agent.**

DeepSeek Studio runs the Claude Code CLI as its agent engine and routes it — through a local, OpenAI-compatible bridge — to the free web models on your [Venice.ai](https://venice.ai) account. The result is a polished, multi-model coding agent on your own machine, with no per-token API bill.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Platform: Windows](https://img.shields.io/badge/platform-Windows-0078D6?logo=windows&logoColor=white)
![Electron 33](https://img.shields.io/badge/Electron-33-47848F?logo=electron&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript 5.7](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)
[![Build](https://github.com/YOUR_USERNAME/deepseek-studio/actions/workflows/build.yml/badge.svg)](https://github.com/YOUR_USERNAME/deepseek-studio/actions/workflows/build.yml)

</div>

> [!IMPORTANT]
> **Unofficial and independent.** DeepSeek Studio is not affiliated with, endorsed by, or sponsored by Venice.ai, DeepSeek, or Anthropic. It reaches Venice through an unofficial community proxy, which may be against Venice's Terms of Service. Read the [Disclaimer](#disclaimer) before you use it.

<div align="center">
  <img src="assets/screenshots/overview.png" alt="DeepSeek Studio — overview" width="820">
</div>

## Overview

DeepSeek Studio is a standalone Windows desktop app that gives a capable coding agent a proper home: a real terminal, project and session management, a model picker, and image generation — all driven by models served from your Venice.ai web subscription instead of a metered API.

Under the hood it chains four pieces together (see [Architecture](docs/architecture.md)):

1. **The app** (Electron + React) spawns and supervises the agent and the local services.
2. **Claude Code CLI** acts as the agent "engine," pointed away from Anthropic at a local router.
3. **[claude-code-router](https://github.com/musistudio/claude-code-router)** picks the right model per task (fast, reasoning, long-context).
4. **[venice-web-proxy](https://github.com/Vednix/venice-web-proxy)** presents your Venice web session as an OpenAI-compatible endpoint.

## Features

- **Studio mode** — an orchestrator model plans the task and delegates each piece to the specialist best suited for it, through the built-in **Orchestra** (see below).
- **Solo mode** — work directly with a single model of your choice.
- **A real agent terminal** — a full xterm session, not a chat box, so the agent can read, write, and run commands in your project.
- **Model picker** — choose the main model in either mode; the Orchestra routes the rest automatically.
- **Image generation** — generate images through Venice's image models from inside a task.
- **Projects & sessions** — organize work, resume sessions, and track activity.
- **Local-first** — the agent, router, and proxy all run on `localhost`; telemetry is disabled.

## The Orchestra

In Studio mode the main model is the *orchestrator*. It reads the task, decides **which role** each piece needs, and delegates it — each role is pre-mapped to the model that is strongest at it, so you never have to name models yourself.

| Role | Model | Best at |
| --- | --- | --- |
| `coder` | Qwen3-Coder 480B | code, algorithms, exact APIs |
| `reasoner` | Nemotron 3 Ultra 550B | hard reasoning, maths, planning |
| `researcher` | GLM 5.3 Flash | research, synthesis, long material |
| `longcontext` | GLM 5.2 | whole codebases / very large inputs |
| `vision` | Qwen3-VL 235B | reading and analysing images |
| `writer` | DeepSeek V4.1 Flash | prose, docs, summaries |
| `fast` | Qwen3.5 35B | quick, cheap answers |

Image styles route the same way: `image` → Z-Image-Turbo (fast default), `quality` → Krea 2 Turbo, `anime` → WAI, `photo` → Stable Diffusion 3.5. If a role's model fails or returns nothing, it falls back to a backup automatically.

## How it works

```
DeepSeek Studio (Electron + React)
        │  spawns & supervises
        ▼
Claude Code CLI  ──ANTHROPIC_BASE_URL──▶  claude-code-router (:3457)
 (agent engine)                                   │ routes per task
        │ MCP                                      ▼
    Orchestra  ─────per-role model────▶  venice-web-proxy (:3456)
 (delegate · research · images)                   │ __client cookie
                                                  ▼
                                            Venice.ai web
                                   (DeepSeek · GLM · Qwen · Nemotron · …)
```

A full component diagram and request walkthrough live in [docs/architecture.md](docs/architecture.md).

## Screenshots

| Overview | Models |
| --- | --- |
| ![Overview](assets/screenshots/overview.png) | ![Models](assets/screenshots/models.png) |

| A Studio session | Settings |
| --- | --- |
| ![Session](assets/screenshots/session.png) | ![Settings](assets/screenshots/settings.png) |

## Installation

See [docs/installation.md](docs/installation.md) for the full guide (prerequisites, the Venice sign-in, and first run).

**Quick version:**

```powershell
# 1. Clone and install
git clone https://github.com/YOUR_USERNAME/deepseek-studio.git
cd deepseek-studio
npm install

# 2. Run in development
npm run dev

# 3. Or build a Windows installer
npm run dist
```

You also need the [venice-web-proxy](https://github.com/Vednix/venice-web-proxy) and [claude-code-router](https://github.com/musistudio/claude-code-router) installed and a signed-in Venice session — the installation guide covers both.

## Usage

See [docs/usage.md](docs/usage.md). In short: pick a project, choose **Studio** or **Solo** mode and a main model, start a session, and give the agent a task in the terminal.

## Tech stack

- **[Electron 33](https://www.electronjs.org/)** + **[electron-vite](https://electron-vite.org/)** + **[electron-builder](https://www.electron.build/)**
- **[React 19](https://react.dev/)** + **TypeScript** (renderer)
- **[xterm.js](https://xtermjs.org/)** + **[node-pty](https://github.com/microsoft/node-pty)** (the agent terminal)
- **MCP** (Model Context Protocol) for the Orchestra and image tools

## Project structure

```
src/
  main/        Electron main process — PTY sessions, service lifecycle, IPC
  preload/     context-isolated bridge
  renderer/    React UI — screens, components, state
resources/
  orchestrator/mcp-orchestrator.mjs   the Orchestra MCP server
build/         app icons
docs/          documentation
```

## Acknowledgements

DeepSeek Studio stands on excellent open-source work:

- **[venice-web-proxy](https://github.com/Vednix/venice-web-proxy)** by Vednix (MIT) — the OpenAI-compatible bridge to Venice's web models. *This is a separate, third-party project; it is not bundled in this repository.*
- **[claude-code-router](https://github.com/musistudio/claude-code-router)** by @musistudio — per-task model routing.
- **[Claude Code](https://claude.com/claude-code)** by Anthropic — the agent engine.
- **[Venice.ai](https://venice.ai)**, **[DeepSeek](https://www.deepseek.com/)**, and the open-weight model providers (Qwen, GLM/Z.ai, Nemotron/NVIDIA) whose models power the Orchestra.

## Disclaimer

This project is provided for educational and personal use.

- It is **unofficial** and **not affiliated** with Venice.ai, DeepSeek, or Anthropic.
- It reaches Venice through an **unofficial proxy** that uses your web-session cookie. This may violate Venice's Terms of Service and could put your account at risk. **Use it at your own risk.**
- You are responsible for complying with the terms of every service involved (Venice, DeepSeek, Anthropic, and the model providers).
- Your Venice session cookie is a credential. Never commit or share it. See [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © DeepSeek Studio contributors.
