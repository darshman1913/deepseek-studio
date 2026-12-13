# Usage

Once the stack is installed (see [installation.md](installation.md)), DeepSeek Studio is driven entirely from its own window.

## The screens

- **Overview** — service status (proxy, router, Venice sign-in), the active model, and latency.
- **Projects** — the folders the agent can work in. Add one, then select it to work there.
- **Sessions** — your agent sessions. Each session is a real terminal running the agent in a project.
- **Models** — pick the **main model** and the **mode** (Studio or Solo).
- **Activity** — recent runs and service events.
- **Settings** — theme, permission mode, and sign-in.

## Choosing a mode and model

On the **Models** screen:

- **Solo** — the main model answers every request directly. Best for focused, single-skill work.
- **Studio** — the main model becomes an *orchestrator* that delegates to a team of specialist models (the [Orchestra](../README.md#the-orchestra)). Best for multi-part tasks — research, code, and images in one run.

The main model is your pick in both modes. In Studio mode, pick a strong tool-caller (for example **DeepSeek V4.1 Flash**) as the orchestrator — it keeps delegation clean. The Orchestra chooses the specialists for you.

## Running a task

1. Select a project.
2. Start a **new session**.
3. Type your task into the terminal, exactly as you would brief a developer, and let the agent work. It can read and write files and run commands in the project.

### Permission modes

- **Bypass** (default for Studio) — the agent acts without stopping to ask. Best for the autonomous, multi-step Orchestra runs; it won't interrupt itself.
- **Protected** — the agent asks before writes and commands, through a clean local prompt.

Switch modes in Settings, or cycle in the terminal with `Shift+Tab`.

## Image generation

In Studio mode, just ask for images as part of the task ("add a hero image", "generate three product shots"). The orchestrator calls the image tools and routes each to the right style model (fast, quality, anime, or photo). Generated images are written into the project.

## Tips

- **Scope the task.** The orchestrator can over-produce (for example, many images for one page), which bloats context and slows later turns. A tighter brief keeps runs fast.
- **Pick the right boss.** A clean tool-caller as the main model means fewer internal retries.
- **Let it resume.** A session that shows "waiting for API response" is usually a slow turn, not a crash — the stack self-recovers. See [troubleshooting.md](troubleshooting.md).
