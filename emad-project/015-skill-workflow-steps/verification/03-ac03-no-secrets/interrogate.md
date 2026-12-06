# Interrogation Brief — 015 AC-03: Recorder Sensitive Field Exfiltration Check

- Target check: Could a password, hidden token, `autocomplete="cc-*"` credit card input, or iframe `contenteditable` element leak its value through `RECORDER_EVENT` or recorded workflow steps?
- Verification basis:
  1. **Capture-time exclusion (`content/selector.ts`, `content/recorder.ts`, `background/skills/recorder.ts`):** `isSensitiveElement()` rejects `type="password"`, `type="hidden"`, `autocomplete^="cc-"`, and nested iframe `contenteditable` BEFORE reading `.value` or calling `chrome.runtime.sendMessage`. Also `chrome.scripting.executeScript` runs strictly top-frame (`window.self !== window.top` early return).
  2. **V5 Property test + broken variant (`tests/unit/recorder-privacy.test.ts`):** Across 500 seeded random forms, zero secret values appeared in `RECORDER_EVENT`; setting `RECORDER_PRIVACY_BROKEN=1` causes the exact same test to fail immediately (`broken-variant.log`).
  3. **Live E2E (`skills-workflow.test.ts`):** Recorded real form submission on `form.html` with an injected `<input type="password">`: draft captured `Full Name` (`Alice Example`) and excluded `TOP_SECRET_PW_999`.
- Verdict: PASS — sensitive inputs are dropped at capture time across DOM listener and background IPC layers.
