# Installation

DeepSeek Studio is the desktop shell. It relies on two local services — a model router and a Venice proxy — plus the Claude Code CLI as the agent engine. This guide sets up all of them.

> [!WARNING]
> This is an **unofficial** tool that reaches Venice through a community proxy, which may be against Venice's Terms of Service. See the [Disclaimer](../README.md#disclaimer) first.

## Prerequisites

- **Windows 10 or 11**
- **[Node.js 22+](https://nodejs.org/)** and **[Git](https://git-scm.com/)**
- A **[Venice.ai](https://venice.ai)** account you can sign into in a browser
- The **[Claude Code CLI](https://claude.com/claude-code)** (the agent engine)

## 1. Install the model router

[claude-code-router](https://github.com/musistudio/claude-code-router) routes each request to a model by task type.

```powershell
npm install -g @musistudio/claude-code-router
```

Then create its config at `~/.claude-code-router/config.json`, pointing the router at the Venice proxy (started in the next step). A working set of routes:

```json
{
  "HOST": "127.0.0.1",
  "PORT": 3457,
  "APIKEY": "local-router",
  "Providers": [
    {
      "name": "venice-web",
      "api_base_url": "http://127.0.0.1:3456/v1/chat/completions",
      "api_key": "local",
      "models": [
        "deepseek-v4-1-flash",
        "z-ai-glm-5-3-flash",
        "qwen3-coder-480b-a35b-instruct-turbo",
        "nvidia-nemotron-3-ultra-550b-a55b"
      ]
    }
  ],
  "Router": {
    "default": "venice-web,deepseek-v4-1-flash",
    "background": "venice-web,deepseek-v4-1-flash",
    "think": "venice-web,z-ai-glm-5-3-flash",
    "longContext": "venice-web,z-ai-glm-5-3-flash",
    "longContextThreshold": 400000
  }
}
```

The app starts the router for you (`ccr start`) when it launches; you only need it installed and configured.

## 2. Install the Venice proxy

[venice-web-proxy](https://github.com/Vednix/venice-web-proxy) presents your Venice web session as an OpenAI-compatible API on port `3456`.

```powershell
git clone https://github.com/Vednix/venice-web-proxy.git
cd venice-web-proxy
# Follow its README to install and sign in to Venice in a browser window.
```

Sign-in is a one-time browser login that stores a session cookie (as a `0600` file). You can also trigger it later from the app.

## 3. Configure the app's service paths

Copy `.env.example` to `.env` and point the app at your proxy checkout and projects folder:

```powershell
Copy-Item .env.example .env
```

```ini
DEEPSEEK_PROXY_DIR=C:\path\to\venice-web-proxy
DEEPSEEK_PROJECTS_DIR=C:\path\to\DeepSeek Projects
```

`.env` is gitignored, so your paths stay local. If you set nothing, the defaults are `~/venice-web-proxy` and `~/DeepSeek Projects`. The router is found automatically from the global npm install.

## 4. Clone, install, and run

```powershell
git clone https://github.com/YOUR_USERNAME/deepseek-studio.git
cd deepseek-studio
npm install
```

**Development:**

```powershell
npm run dev
```

**Build a Windows installer** (NSIS + portable, written to `release/`):

```powershell
npm run dist
```

## 5. First run

1. Launch the app. It starts the proxy (`:3456`) and router (`:3457`) and shows their status on the **Overview** screen.
2. If Venice shows as signed out, use the app's sign-in (or run the proxy's browser login) and sign into Venice once.
3. Pick a project, choose a mode and model, and start a session.

See [usage.md](usage.md) next.

## Roadmap

- Configure the proxy / projects paths from Settings (in addition to `.env`).
- Cross-platform packaging (macOS / Linux).
