# 020 skill-structured-output — feature design

- Feature ID: 020 · Status: CONFIRMED · Date: 2026-11-24
- Depends on: 014; 015 (step outputs reuse the same shape)
- UI impact: YES — Options › Skills › Details "Output", Sidecar table result + actions
- Surface mode: Operate
- UI mockup: `ui/mockup.html` (rules: `../skills-design-kit/README.md`)
- Reverse required: NO — conceptual reference only.

## 1. Baseline (verified 2026-11-24)
- Skills return free Markdown. `extract` built-in (`shared/skills/builtins.ts`) asks for structure in prose only.
- Export exists for conversations (`background/tools/export-conversation.ts`, `src/export/`), not for skill results.
- 013 added AI SDK provider seam (`streamText`/`generateText`); structured output (`generateObject`/JSON schema) is available through it.

## 2. Scope
In: output definitions Text / Table (columns: text, number, one-of, yes/no, link, date) / JSON (schema); validation + up to 2 repair retries; table renderer; Copy CSV, Download CSV/JSON; "Send to skill…" by matching input names; step outputs in 015 use the same definition.
Out: spreadsheet/Docs export integrations; charts.

## 3. User journeys
- UJ-1 Author defines 5 columns, saves. Running on a shop page returns a validated table.
- UJ-2 User clicks Send to skill › Price alert → that skill starts with rows as input.
- UJ-3 Model returns "from $999" in a number column twice → raw answer with banner, Try again.

## 4. Flow
```mermaid
flowchart LR
  RUN[skill turn] --> GEN[model output with schema]
  GEN --> V{validate}
  V -->|ok| R[render table/JSON]
  V -->|fail, tries<2| FIX[repair prompt with errors] --> GEN
  V -->|fail, tries=2| RAW[raw answer + banner]
  R --> EXP[Copy CSV / Download]
  R --> CH[Send to skill: match columns ⊇ target inputs]
```

## 5. UI / UX
1. Output section: segmented Text / Table / JSON; columns table (drag, name mono, type, required, description); "Edit as JSON Schema" switches view.
2. Result: table in a single bordered container (no nested cards), numbers right-aligned tabular; missing required cell shows "missing" on warning tint; toolbar under the table; row count in attribution.
3. Send to skill: menu of skills whose inputs are covered by the columns; others greyed with "no match".
4. Large results: first 50 rows shown, "Show all 312" expands; export always includes all rows.

| State | Options | Sidecar |
|---|---|---|
| Loading | — | Table header renders immediately with skeleton rows (streamed rows fill in) |
| Empty | Text selected, no columns | 0 rows → "No rows found on this page" with the skill's description |
| Populated | Columns table | Table + toolbar |
| Pending | — | Repairing → attribution "Checking shape (2/2)" |
| Validation | Duplicate/invalid column names; JSON schema parse error inline | Missing required values marked in cells |
| Failure | — | Mismatch after 2 tries → raw + banner + Try again / Edit output definition |
| Locked | Built-in skills: Duplicate to edit | Send to skill disabled when no skill matches |
| Keyboard | Column rows `↑↓`, `⌥↑↓` move | Table cells reachable; `⌘C` copies selection as TSV |

## 6. Business rules
- R1 Column names: `^[a-z][a-z0-9_]{0,31}$`, unique, ≤20 columns.
- R2 Validation is strict on type; missing required values are allowed but flagged (counted in toolbar).
- R3 Max 2 repair retries; each retry sends only the validation errors, not the full page again.
- R4 CSV: RFC 4180, UTF-8 with BOM (Excel opens Arabic correctly).
- R5 Chaining: target skill inputs must be a subset of source columns (by name); rows pass as JSON input `{{rows}}`.

## 7. Data
- `SkillSchema`: `output: {format:'text'|'table'|'json', columns?: Column[], schema?: JSONSchema}`; `Column = {name, type, required, description, options?: string[]}`.
- Message part `{type:'skill-table', columns, rows, missingCount}` stored with the conversation.

## 8. Acceptance criteria
AC-01: Given a table output definition When the skill runs Then the sidecar renders a table with the defined columns in order
AC-02: Given a row missing a required value When rendered Then the cell shows "missing" and the toolbar counts it
AC-03: Given invalid output twice When the second repair fails Then the raw answer and banner show and no table is rendered
AC-04: Given Arabic text in rows When Download CSV Then the file opens in Excel with correct Arabic (UTF-8 BOM)
AC-05: Given a target skill whose inputs are covered by the columns When Send to skill Then it starts with rows as {{rows}} input
AC-06: Given duplicate column names When saving Then save is blocked with an inline error
