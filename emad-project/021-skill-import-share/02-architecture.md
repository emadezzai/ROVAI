# 021 skill-import-share — Architecture

Status: CONFIRMED · Inherits spine AD-01..AD-25. Depends on 014, 019 (bundle format, `skillFiles`), 022 (requirements for capability list) DONE. Reverse required: NO.

## 1. Current → target
Verified 2026-11-24:
- `options/sections/Skills.tsx` export-all JSON + import JSON → `importSkill()` (`shared/skills/registry.ts`) writes directly after zod parse; no review.
- Folder sync (`shared/sync/folder.ts`) imports remote skill JSON silently.
- Manifest `host_permissions: <all_urls>` → SW/options can fetch GitHub over https.

Target: every import (file, zip, URL, paste, folder sync) produces a `SkillPackage` → capability derivation → Review dialog → install. Imported skills start `invocation:'user'` until first manual run.

```mermaid
flowchart LR
  F[file/folder] --> P[parsePackage]
  Z[.zip via fflate] --> P
  U[URL: GitHub tree/raw/zip] --> FE[fetchPackage https only] --> P
  T[pasted SKILL.md] --> P
  SY[folder sync new skill] --> PR[(pendingReview)]
  P --> CAP[capabilities(pkg)]
  CAP --> RV[Review dialog]
  PR --> RV
  RV -->|Install| INS[installPackage: skill + files, invocation=user, source, reviewedCapabilities]
  UPD[checkUpdates ≤1/day] --> DIFF[diff + capability delta] --> RV
```

## 2. Caller usage sketch
```ts
const pkg = await parsePackage(input);                 // throws import-invalid {reason}
const caps = capabilities(pkg);                        // Capability[] (kind, sentence, risky)
const clash = await findClash(pkg.skill.slug);
await installPackage(pkg, { as: clash ? 'copy' : 'new', reviewed: caps.map(c => c.id) });
const blob = await exportZip(skillId);                 // share
```

## 3. Candidates
| | A: one `SkillPackage` pipeline for all sources | B: per-source importers writing directly |
|---|---|---|
| Single review gate | yes | must be duplicated, easy to miss (folder sync today) |
Winner: **A** (R1).

## 4. Contracts
- `ROVAI/src/shared/skills/package.ts` (new): `SkillPackage {skill: Skill, files: {path, bytes, mime}[], source}`; `parsePackage(input: File[] | Blob(zip) | string)` (uses 019 `fromSkillMd`, file rules); `exportZip(skillId)`, `exportSkillMd(skillId)`; `fflate` `unzipSync/zipSync` (AD-23, only new dependency; max uncompressed 2 MB enforced before inflate via entry sizes).
- `ROVAI/src/shared/skills/fetch-package.ts` (new): accepts `https://github.com/<o>/<r>/tree/<ref>/<path>` (GitHub contents API, unauthenticated, ≤20 files), `raw.githubusercontent.com/.../SKILL.md`, any https `.zip`; no cookies (`credentials:'omit'`); records `commit` (tree ref resolved via `/commits/<ref>` sha).
- `ROVAI/src/shared/skills/capabilities.ts` (new): derive from `allowedTools` (act on pages if any mutating browser tool), `steps` (act/approval), `matches`, `requires.mcp` (send data out; write class), `output`; plus text heuristic (URLs, MCP names in instructions) — heuristics only add.
- Install (`registry.ts`): `invocation` stored as `'user'`, `declaredInvocation` kept; first manual run (014 attribution `by:'user'`) flips to declared (R2). Collision: `copy` → slug suffix `-2..`, `replace` → keeps id, creates version (023 later).
- Updates: `checkUpdates()` on Skills page open, ≤1/day per skill (`source.lastCheckedAt`); diff text-only via line diff helper (`shared/skills/diff.ts`, LCS, ≤500 lines); capability delta → re-review (R4).
- Policy: `chrome.storage.managed.get('skills.importDisabled')` → locked (R6); managed schema file `ROVAI/src/managed_schema.json` + manifest `storage.managed_schema`.
- Folder sync: unknown remote skill → `chrome.storage.local['skills.pendingReview']` (ids + parsed package cached in IDB `skillFiles` under `pending:<id>:` prefix); known skill updates keep current behaviour.

## 5. Schema (AD-13)
`source: z.object({kind: z.enum(['url','file','paste','sync']), url: z.string().optional(), commit: z.string().optional(), importedAt: z.number(), lastCheckedAt: z.number().optional()}).optional()`, `reviewedCapabilities: z.array(z.string()).default([])`, `declaredInvocation: z.enum(['both','user','agent']).optional()`.

## 6. UI contract
New `options/sections/skills/ImportDialog.tsx`, `ReviewDialog.tsx`, `UpdateCard.tsx`; share items in `SkillList.tsx` row menu; Pending review tab in `SkillsPage.tsx`. Native `<dialog>`; focus trap; `esc` closes; Install disabled while parsing.

## 7. Threat model
| Threat | Entry | Abuse | Control | Verified by |
|---|---|---|---|---|
| Tampering | imported description | hijacks agent catalog | starts `invocation:'user'` until manual run | AC-03 |
| Elevation | update adds MCP write | silent new capability | capability delta forces review | AC-04 |
| Info disclosure | URL fetch | credentials/cookies sent | `credentials:'omit'`, https only | unit |
| DoS | zip bomb | huge inflate | entry size precheck, 2 MB cap, 20 files | unit + interrogate |
| Spoofing | sync folder drop | other app writes skill JSON | pendingReview gate | AC-06 |

## 8. Budgets
Parse+review ≤1 s for 20 files; update check ≤1 request/skill/day.

## 9. Constitution compliance
Only dependency `fflate` (AD-23, recorded in owner proof); tests in project layout.

## 10. Ponytail cuts
No marketplace, no hosted links (D-04), no signing (D-06).
