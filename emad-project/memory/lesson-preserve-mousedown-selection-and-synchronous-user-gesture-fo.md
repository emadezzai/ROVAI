---
name: lesson-preserve-mousedown-selection-and-synchronous-user-gesture-fo
type: lesson
scope: project
description: Preserve mousedown selection and synchronous user gesture for MV3 inline sidePanel.open()
fingerprint: -
hits: 1
status: active
paths: 
created: 2026-11-28
updated: 2026-11-28
---

Inline popover buttons must call preventDefault() on mousedown so selectionchange does not collapse selection before click. Both content-script sendMessage and SW handlers (INLINE_ASK, SKILL_LAUNCH) must call openSidePanelForTab() synchronously before any await, persist pendingQuickAsk when no sidecar port is connected, and show a page toast if sidePanel.open() cannot auto-open.
