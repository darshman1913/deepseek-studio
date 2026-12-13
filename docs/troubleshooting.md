# Troubleshooting

Most problems are one of the two local services being unreachable, or a slow model turn. The **Overview** screen shows live status for the proxy, router, and Venice sign-in — check it first.

## "Waiting for API response · will retry…"

Usually a **slow turn, not a crash.** Long Studio runs build up a large context, and heavy or multi-tool turns can take minutes, which the agent reports as a retry countdown before recovering on its own.

- Give it a moment — it typically continues.
- If it happens often, pick a cleaner tool-calling model as the orchestrator and keep tasks tighter in scope.
- Confirm the services are healthy:

  ```powershell
  curl http://127.0.0.1:3457/health   # router
  curl http://127.0.0.1:3456/health   # proxy
  ```

## Venice shows as "signed out"

The session cookie expired or was never set. Sign in again from the app (or run the proxy's browser login), then the app reloads the session. Nothing needs restarting.

## No models listed / "down"

The proxy isn't reachable on `3456`.

- Check the proxy path in [`src/main/services.ts`](../src/main/services.ts) points at your `venice-web-proxy` checkout.
- Check port `3456` isn't taken by something else.
- Look at the proxy log in the app's user-data folder (`proxy.log`).

## The router won't start / won't bind

`ccr` (claude-code-router) leaves a stale PID file after a crash, which can block a fresh start. The app clears it automatically, but if the router stays down:

- Confirm `@musistudio/claude-code-router` is installed globally.
- Check `~/.claude-code-router/config.json` is valid JSON and points at the proxy.
- Delete `~/.claude-code-router/.claude-code-router.pid` and relaunch.

## Startup "tool not found" retries

On the first turn of a Studio session, MCP tools load on demand, so a very early call can report a tool that "doesn't exist yet." The orchestrator is instructed to load its team first, which avoids this; if you see a brief retry, it resolves itself.

## Build problems

- Use **Node 22+**.
- `node-pty` ships prebuilt binaries — the build is configured **not** to rebuild native modules from source (`npmRebuild: false`). If a build tries to, check your Node version rather than installing build tools.
- Delete `node_modules` and `out/` and reinstall if a build gets into a bad state.

## Where the logs are

Service logs (`proxy.log`, `router.log`) and app state live in the app's user-data directory:

```
%APPDATA%\DeepSeek Studio\
```
