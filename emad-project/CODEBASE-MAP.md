# Codebase Map — comet-app (ROVAI)

## 1. System Diagram & Overview

`ROVAI` is a Chrome Manifest V3 AI browsing assistant extension written in TypeScript + React 18, bundled with Vite (`@crxjs/vite-plugin`), and backed by MiniMax-M3 / Anthropic-compatible LLM APIs.

```mermaid
flowchart LR
  user(["User (Chrome Browser)"])
  ui["Extension UI: Sidecar, NTP, Options, Onboarding, Overlay, Inline, PDF"]
  cs["Content Scripts (content.ts, events.ts, gdocs-main.ts)"]
  bg["Background Service Worker (sw.ts, agent/loop.ts, tools/, handlers/)"]
  off["Voice Offscreen (offscreen/)"]
  store["chrome.storage + IndexedDB"]
  llm["MiniMax / Anthropic-Compatible API + Remote MCP"]

  user --> ui
  user --> cs
  ui <--> bg
  cs <--> bg
  bg <--> off
  bg <--> store
  bg --> llm
```

## 2. Directory & Module Inventory

| Path | Responsibility | Entry Points |
|---|---|---|
| `ROVAI/src/manifest.json` | Chrome MV3 manifest (permissions, host permissions, content scripts, sidecar, NTP, options, commands) | `manifest.json` |
| `ROVAI/src/background/` | Service worker, autonomous agent loop, browser tools, capture/CDP, tab/bookmark/history handlers, MCP client, onboarding, skills runtime & launch (`skills/runtime.ts`, `skills/launch.ts`, `handlers/skills.ts`), voice orchestration | `sw.ts`, `agent/loop.ts`, `tools/registry.ts`, `skills/runtime.ts`, `skills/launch.ts` |
| `ROVAI/src/content/` | Page content script injection, DOM event listeners, Google Docs main-world bridge, page actions | `content.ts`, `events.ts`, `gdocs-main.ts` |
| `ROVAI/src/sidecar/` | Side Panel React chat UI, i18n, state, hooks, components (`SkillAttribution.tsx`, `SlashMenu.tsx`, `SkillSuggestions.tsx`) | `sidecar/` |
| `ROVAI/src/ntp/` | Custom New Tab Page React UI, AI news digest, pinned skill pills (`PinnedSkills.tsx`), hooks | `index.html` |
| `ROVAI/src/options/` | Extension Settings, API key, & Skills list–detail UI (`sections/skills/`, `SkillSites.tsx`, `SkillSurfaces.tsx`, `SkillFiles.tsx`) | `options.html` |
| `ROVAI/src/onboarding/` | First-run onboarding wizard UI | `onboarding/` |
| `ROVAI/src/overlay/` | On-page agent control overlay & pause/take-control barrier | `overlay/` |
| `ROVAI/src/inline/` | Text-selection contextual inline assistant popover | `inline/` |
| `ROVAI/src/voice/` | Offscreen speech-to-text and MiniMax `t2a_v2` TTS components | `voice/offscreen/` |
| `ROVAI/src/pdf/` | PDF viewer / document extraction integration (`pdfjs-dist`) | `pdf/` |
| `ROVAI/src/export/` | Conversation & content export utilities | `export/` |
| `ROVAI/src/shared/` | Shared IPC contracts, LLM config/storage, MCP schemas, skills (`schema.ts`, `registry.ts`, `catalog.ts`, `match.ts`, `muted.ts`, `surfaces.ts`, `files.ts`, `frontmatter.ts`, `limits.ts`, `icons.ts`), storage (`conversations.ts`, `settings.ts`, `idb.ts`), sync (`folder.ts`), types, UI (`skill-icons.tsx`), utilities | `ipc/types.ts`, `llm/storage.ts`, `skills/schema.ts` |
| `ROVAI/tests/` | Vitest unit/component tests (`unit/`, `llm/`), Playwright E2E extension tests (`integration/`), HTML fixtures (`fixtures/pages/`) | `vitest.config.ts`, `playwright.config.ts` |
| `ROVAI/scripts/` | Build, watch dev (`dev.mjs`), packaging (`package-crx.mjs`, `package-zip.mjs`), release, and test runners | `dev.mjs`, `build.mjs` |

## 3. Data, IPC, Storage & Env Vars

- **IPC & Messaging:** Typed extension message passing between UI surfaces, content scripts, offscreen voice document, and background service worker in `ROVAI/src/shared/ipc/types.ts`.
- **Persistence:** `chrome.storage` (settings, API key, preferences) and `IndexedDB` (conversations, memories, scheduled tasks) via `ROVAI/src/shared/storage/`.
- **External Services:** MiniMax / Anthropic-compatible LLM API (`@anthropic-ai/sdk`), optional remote Streamable HTTP / SSE MCP servers.
- **Environment Variables (from `ROVAI/.env.example` & `STACK.json`):** `MINIMAX_API_KEY`, `MINIMAX_BASE_URL`, `MINIMAX_MODEL`, `SENTRY_DSN`, `ANALYTICS_ENDPOINT` (plus `ANTHROPIC_API_KEY` for local LLM test scripts).

## 4. Architecture Health & Known Gaps

- **Current Baseline (2026-11-24):** `typecheck` passes. `npm run lint` = 0 errors, 247 `no-explicit-any` warnings at ceiling 247 (see 012).
- **Security Gate Baseline:** `security_gate.py` flagged `ROVAI/src/shared/llm/storage.ts:7` (`API_KEY: 'llm.apiKey'` — storage key constant, false positive) and `gitleaks` findings in the working tree; review before any push.
- **Health Scorecard Follow-ups (`ARCHITECTURE-HEALTH.md`):** No CI workflow (`.github/workflows/ci.yml`), no Dependabot, no production error tracking/structured logging, and undocumented env vars in `.env.example`.
