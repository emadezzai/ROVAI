# Architecture

ROVAI is a Chrome Manifest V3 extension that acts as an autonomous browsing assistant powered by the MiniMax-M3 multimodal model.

## System architecture

```
[ Web Page (Content Script) ] <---- Port / Runtime IPC ----> [ Background Service Worker ]
       │                                                                  │
       ▼                                                                  ▼
[ Inline Popover & Overlay ]                                      [ Storage & State ]
                                                                   - Local & Session
                                                                   - IndexedDB (AES-GCM)
                                                                          │
                                                                          ▼
                                                              [ Sidecar Side Panel ]
                                                               - React UI & Chat
                                                               - Tool Dispatcher
                                                               - Voice Interaction
```

## Key components

1. **Background service worker (`src/background/sw.ts`)**:
   - Central message router and lifecycle manager.
   - CDP Tab Debugger wrapper for high-res screenshot capture and DOM inspection.
   - Tool execution engine (click, type, scroll, navigate, summarize).
   - Onboarding install/update event dispatcher.

2. **Sidecar UI (`src/sidecar/`)**:
   - Chrome Side Panel application built with React 18 and vanilla CSS.
   - Message streaming via the Anthropic-compatible protocol to MiniMax.
   - Tier gate enforcement, shortcuts listener, voice assistant UI.

3. **Inline assistant and overlay (`src/inline/`, `src/overlay/`)**:
   - Floating context-sensitive prompt triggered on text selection.
   - Multi-action buttons (Explain, Translate, Summarize, Rewrite).

4. **Security and cryptography (`src/shared/storage/encryption.ts`)**:
   - AES-GCM 256-bit encryption with PBKDF2 key derivation.
   - API keys and private sessions never leave the user's browser.
