<p align="center">
  <img src="ROVAI/icons/icon128.png" alt="ROVAI Logo" width="96" height="96" />
</p>

<h1 align="center">ROVAI</h1>

<p align="center">
  <strong>An open-source, privacy-first AI browsing assistant & autonomous web agent for Chrome (Manifest V3).</strong>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-orange.svg" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white" alt="Chrome MV3" />
  <img src="https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black" alt="React 18" />
  <img src="https://img.shields.io/badge/AI%20SDK-Anthropic%20Claude%20%2B%20Multi--Provider-FF4F01" alt="Anthropic Claude + Multi-Provider" />
</p>

---

ROVAI turns Chrome into an AI-native workspace. Built on **Chrome Manifest V3**, **React 18**, and the **Vercel AI SDK**, it pairs a fast side-panel assistant with an autonomous browser agent, reusable `/slash` skills, Model Context Protocol (MCP) server bindings, and bring-your-own-key multi-provider routing (**Anthropic Claude**, **OpenAI**, **Google Gemini**, **MiniMax**, **DeepSeek**, **OpenRouter**, **Ollama**, and more).

## Screenshots

### New Tab Workspace & Sidecar Chat
| New Tab Page | Sidecar Chat | Skills (`/`) Menu |
| :---: | :---: | :---: |
| <img src="docs/screenshots/new-tab-page.png" alt="ROVAI New Tab Page" width="420" /> | <img src="docs/screenshots/sidecar-chat.png" alt="ROVAI Sidecar Chat" width="210" /> | <img src="docs/screenshots/skills-slash-menu.png" alt="ROVAI Skills Slash Menu" width="210" /> |

### Multi-Provider AI Settings & Onboarding
| Model & AI Configuration | Onboarding Experience |
| :---: | :---: |
| <img src="docs/screenshots/options-settings.png" alt="Multi-Provider Model and AI Settings" width="420" /> | <img src="docs/screenshots/onboarding.png" alt="ROVAI Onboarding" width="420" /> |

---

## Key Capabilities

- **Sidecar Chat & Page Context**: Ask questions, summarize, explain, or rewrite content from the active tab in a Chrome Side Panel with streaming Markdown, KaTeX math, Mermaid diagrams, and PDF export.
- **Autonomous Browser Agent**: Multi-step page interaction (`browser_act`, `browser_read`, `page_snapshot`, tab/bookmark/history management) with an on-page visual border and instant user **Stop / Take Control** barrier.
- **Multi-Provider AI Routing**: Configure multiple providers simultaneously (Anthropic Claude, OpenAI, Google Gemini, MiniMax, DeepSeek, Groq, OpenRouter, Ollama) and assign different models per task (Chat, Fast, Agent, Voice, Image).
- **Custom Skills & Slash Commands**: Trigger built-in or user-authored `/slash` workflows from the Sidecar, Context Menu, Omnibox (`rovai`), Inline Popover, or pinned keyboard shortcuts, with version history and run logs.
- **MCP Server Support**: Connect remote Streamable HTTP / SSE Model Context Protocol servers and bind tools directly to skills with explicit approval controls.
- **Inline Selection Assistant**: Contextual popover on text selection for instant explain, translate, rewrite, and memory capture.
- **Voice Assistant**: Offscreen speech-to-text and text-to-speech with barge-in support.
- **Scheduled Tasks & New Tab Page**: Custom New Tab workspace and `chrome.alarms`-backed recurring skill schedules.

---

## Getting Started

All extension source code, tests, and build scripts live in [`ROVAI/`](ROVAI/).

```bash
cd ROVAI
cp .env.example .env   # optional, for local LLM test scripts only
npm install
npm run build          # production build -> ROVAI/dist/
```

### Load in Chrome

1. Open `chrome://extensions/`
2. Enable **Developer mode** (top-right toggle)
3. Click **Load unpacked** and select `ROVAI/dist/`

---

## Architecture

```text
ROVAI/
├── src/
│   ├── background/    # MV3 service worker, IPC router, LLM gateway, agent loop, skills & MCP runtime
│   ├── sidecar/       # Chrome Side Panel React app (chat, rail, slash menu, history, export)
│   ├── ntp/           # Custom New Tab Page workspace
│   ├── options/       # Settings UI (multi-provider AI, skills, MCP, schedules, privacy)
│   ├── onboarding/    # First-run interactive setup tour
│   ├── inline/        # Contextual text-selection popover
│   ├── overlay/       # On-page agent status pill & stop barrier
│   ├── content/       # Content scripts & DOM snapshot engine
│   ├── voice/         # Voice pipeline UI
│   └── shared/        # Typed IPC, storage encryption, schemas, UI primitives
└── tests/
    ├── unit/          # Vitest unit & contract tests
    └── integration/   # Playwright end-to-end extension tests
```

---

## Verification

```bash
cd ROVAI
npm run typecheck      # TypeScript check
npm run lint           # ESLint
npm run build          # Production Vite MV3 build
npm test               # Vitest unit tests
```

---

## Security & Privacy

- **Local-First Credentials**: API keys are entered in the extension UI, encrypted/stored locally in `chrome.storage` on your device, and sent only to the provider endpoints you configure. No keys are shipped in source.
- **Strict IPC Sender Trust**: Background handlers validate message senders and extension origin before accessing privileged capabilities.
- **Automated Secret Scanning**: Repository includes `.gitleaks.toml` and `tools/security_gate.py` enforced via GitHub Actions (`.github/workflows/ci.yml`).
- See [`ROVAI/store/PRIVACY.md`](ROVAI/store/PRIVACY.md) for the full privacy policy.

---

## License

MIT — see [`LICENSE`](LICENSE).
