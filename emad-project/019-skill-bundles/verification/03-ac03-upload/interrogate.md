# Interrogate Brief — AC-03 Bundle Upload Allowlist, Size & Count Caps

- Threat: Upload mixes disallowed executable/HTML payloads (`.js`, `.html`) or malformed image headers alongside valid `.md`/`.csv` reference files, or exceeds 20 files / 2 MB.
- Control tested: `putSkillFile` validates extension against `ALLOWED_EXT`, sniffs PNG/JPEG/WEBP magic bytes, enforces 20-file count & 2 MB total byte ceiling before writing to `STORES.skillFiles`.
- Result: PASS — mixed batch added only `.md`/`.csv`, rejected `.js`/`.html` without executing or storing HTML/JS.
