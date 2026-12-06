# 020 skill-structured-output — Architecture

Status: CONFIRMED · Inherits spine AD-01..AD-25. Depends on 014 DONE, 015 DONE (step outputs reuse the shape). Reverse required: NO.

## 1. Current → target
- Skills answer in Markdown via `AgentTask` text; nothing typed. Tool calls are native (Anthropic-shaped, `loop.ts`), so a tool's `input_schema` is the cheapest structured-output channel across all providers wired in 013.
- Target: when the active skill has `output.format ∈ {table,json}`, the runtime adds a tool `skill_output` whose `input_schema` is generated from the definition; the result is validated with zod; invalid → `tool_result is_error` with errors (repair), max 2; message part `skill-table` rendered in sidecar.

```mermaid
sequenceDiagram
  participant M as Model
  participant RT as skills/runtime
  participant SC as Sidecar
  M->>RT: tool_use skill_output {rows:[...]}
  RT->>RT: zod validate (types strict, required → flagged)
  alt invalid & tries<2
    RT-->>M: tool_result is_error "price: expected number at row 3"
  else valid
    RT-->>SC: SKILL_OUTPUT {columns, rows, missingCount}
    RT-->>M: tool_result "ok" → task_complete
  else invalid & tries=2
    RT-->>SC: SKILL_OUTPUT {mismatch:true, errors}
  end
```

## 2. Caller usage sketch
```ts
const def = skill.output;                         // {format:'table', columns:[...]}
const tool = outputTool(def);                     // ToolDefinition with JSON schema
const r = validateOutput(def, input);             // {ok, rows, missing:[{row,col}], errors:[]}
downloadCsv(def.columns, r.rows, 'price-table.csv');
const targets = chainTargets(skills, def.columns); // skills whose args ⊆ column names
```

## 3. Candidates
| | A: `skill_output` tool with generated schema | B: ask for fenced JSON in text and parse |
|---|---|---|
| Provider-agnostic validation | schema enforced by tool calling | brittle parsing |
| Repair loop | natural (tool_result error) | extra prompt plumbing |
Winner: **A**.

## 4. Contracts
- `ROVAI/src/shared/skills/output.ts` (new): `OutputSchema`, `ColumnSchema {name regex ^[a-z][a-z0-9_]{0,31}$, type: text|number|enum|bool|link|date, required, description, options?}`, `toJsonSchema(def)`, `validateOutput(def, input)`, `toCsv(columns, rows)` (RFC 4180, CRLF, UTF-8 BOM), `chainTargets`.
- `runtime.ts`: when `active.output.format !== 'text'` add `skill_output` to step tools; handler validates; tries counter on runtime; emits `MSG.SKILL_OUTPUT {conversationId, messageId?, columns, rows, missingCount, mismatch?, errors?}` (AD-17); persists as message part `{type:'skill-table', …}` in conversation messages (existing `messages` store) — rows capped 2,000 (export from stored rows).
- Workflow (015): extract steps with `output` and a skill-level column definition use the same validator; step output stored as validated rows.
- Chaining: "Send to skill" → sidecar `useSend` with `skillId=target`, `skillArgs={rows: JSON}` (≤64 KB; beyond → first 2,000 rows + note).
- Save validation: duplicate/invalid names, >20 columns, JSON Schema parse error → `skill-invalid`.

## 5. Schema (AD-13)
`output: z.object({ format: z.enum(['text','table','json']).default('text'), columns: z.array(ColumnSchema).max(20).default([]), schema: z.record(z.unknown()).optional() }).default({format:'text'})`.

## 6. UI contract
| Component | File |
|---|---|
| Output section (segmented, columns table, JSON Schema view) | new `options/sections/skills/SkillOutput.tsx` |
| Table result + toolbar (Copy CSV, Download, Send to skill…), 50-row window + "Show all", missing cell styling | new `sidecar/components/SkillTable.tsx` rendered by `Message.tsx` for `skill-table` parts |
| Mismatch banner + Try again / Edit output definition | inside `SkillTable.tsx` |
Numbers `tabular-nums`, right-aligned; `⌘C` on selection copies TSV.

## 7. Threat model
| Threat | Entry | Abuse | Control | Verified by |
|---|---|---|---|---|
| Tampering (CSV injection) | cell starting `=`,`+`,`-`,`@` | formula executes in Excel | prefix `'` on such cells in CSV | AC-04 unit |
| DoS | huge rows | 100k rows | cap 2,000 stored, 64 KB chain payload | unit |

## 8. Budgets
Validation of 2,000 rows ≤50 ms; table render of 50 rows ≤16 ms frame.

## 9. Constitution compliance
No dependency (own CSV); tests in project layout.

## 10. Ponytail cuts
No Sheets export (D-05); no charts; JSON Schema view is a text editor only.
