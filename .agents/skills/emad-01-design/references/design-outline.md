# Feature design outline

## Skeleton: use the Qoder structure

The design document's section order and headings come verbatim from
`references/qoder-design-structures.md`: detect the repository type, pick the
matching Documentation Structure, and keep its numbering and headings as-is
(`N/A — reason` for a section that does not apply). Qoder's own refine rules
apply: no plan section, no deploy section, no summary section, no code — use
modeling language, tables, Mermaid and sentences; stay under 800 lines.

## Emad additions on top of the skeleton

These blocks are required for the downstream workflow regardless of type;
append them after the Qoder sections (or inside Overview when trivially small):

- Header: feature ID, status DRAFT/CONFIRMED, date, links to decisions and project rules.
- Current state: code-backed entry points, actual routes, owners, dependencies — evidence, not guesses.
- Decision linkage: every rule/contract in the skeleton cites its `D-` IDs from `01-interview-decisions.md`; any orphan choice is resolved before confirmation.
- States and failure behavior: trigger → visible UI → permitted actions → persistence, plus loading/empty/error/duplicate/recovery where the type has a UI.
- Scope and explicit exclusions; assumptions and OPEN decisions with owner and impact.
- Acceptance scenarios: `AC-01`, `AC-02`, ... Given/When/Then including permission and negative cases, each naming its observable test seam and its risk class (R0–R4 from `emad-verification`), from which Plan derives the required verification level.
- Traceability matrix: decision ID → design section → AC → planned evidence; unanswered items and next action.

Specializations: Odoo: models/access.csv/record rules/views/actions/controllers/XML-RPC transactions, company context, upgrade scripts. Frontend: components/routes/state/API client. Backend: endpoints/domain/persistence. Full stack: both plus request/response flow. CLI: commands/options/exit codes. Desktop: process boundaries/IPC/platform packaging. Use relevant sections; explicitly mark N/A where appropriate.
