# Security Policy

## Reporting a vulnerability

Please report security issues privately rather than in a public issue. Use the repository's **Security → Report a vulnerability** tab (GitHub Security Advisories). Include steps to reproduce and the impact you observed. You will get an acknowledgement as soon as possible.

Do not include real credentials or session cookies in a report.

## Supported versions

This is an early-stage project; only the latest release receives fixes.

| Version | Supported |
| --- | --- |
| 1.0.x | ✅ |

## Credentials and privacy

DeepSeek Studio is **local-first**, but it handles one sensitive credential: your **Venice web-session cookie**.

- The cookie grants access to your Venice account. Treat it like a password.
- It is stored by the [venice-web-proxy](https://github.com/Vednix/venice-web-proxy) as a file with `0600` permissions. This app never reads, copies, or stores it.
- **Never commit or share it.** `session.json`, `.env`, and related files are excluded in [`.gitignore`](.gitignore). Verify your working tree is clean before pushing.
- The proxy's log can contain conversation text at `full` verbosity — keep it at `standard` and never share a `full` log.

## Network boundaries

- The app, router (`:3457`), and proxy (`:3456`) bind to `localhost` only.
- Upstream, the proxy contacts only `clerk.venice.ai` and `outerface.venice.ai`, and sends only the `__client` cookie.
- Telemetry is disabled for the agent process.

## Terms-of-Service caveat

This project reaches Venice through an **unofficial** proxy that uses your web session rather than the official API. This may violate Venice's Terms of Service and could put your account at risk. Using it is your decision and your responsibility. See the [Disclaimer](README.md#disclaimer).
