# Changelog

All notable changes to this project are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Public documentation set (README, architecture, installation, usage, troubleshooting) and repository metadata.

## [1.0.0] — 2026-12-12

### Added
- Desktop app (Electron 33 + React 19 + TypeScript) with Overview, Projects, Sessions, Models, Activity, and Settings screens.
- **Studio mode** — an orchestrator model that delegates to a team of specialist models through the **Orchestra** MCP server (`delegate`, `delegate_parallel`, `research`, `generate_image`).
- **Solo mode** — direct single-model sessions.
- A real agent terminal (xterm.js + node-pty).
- Model picker that selects the main model in both Studio and Solo modes.
- Image generation through Venice image models, routed by style.
- Managed local services: starts and supervises the Venice proxy (`:3456`) and claude-code-router (`:3457`), with a watchdog that revives a crashed service.
- Windows packaging via electron-builder (NSIS installer + portable).
