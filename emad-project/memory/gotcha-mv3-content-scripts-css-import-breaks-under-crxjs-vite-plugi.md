---
name: gotcha-mv3-content-scripts-css-import-breaks-under-crxjs-vite-plugi
type: gotcha
scope: project
description: MV3 content_scripts CSS @import breaks under @crxjs/vite-plugin
fingerprint: -
hits: 1
status: active
paths: 
created: 2026-11-28
updated: 2026-11-28
---

Manifest content_scripts[].css files are copied verbatim into dist/ without resolving CSS @import. Chrome MV3 resolves relative @import against the host page origin (404/CSP blocked). Declare each content CSS file directly in manifest.json content_scripts[].css instead of @import, and pair .hidden class with element.hidden = true and style.display = 'none'.
