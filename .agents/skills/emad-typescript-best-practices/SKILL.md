---
name: emad-typescript-best-practices
description: TypeScript best practices. Use when reading or editing any .ts or .tsx file.
paths: ["**/*.ts", "**/*.tsx"]
disable-model-invocation: true
---

# TypeScript best practices

Apply the **type-system-discipline** principle first.

| Rule | Summary |
|------|---------|
| Discriminated unions | Model variants with a `kind` literal discriminant so impossible states can't be represented. No optional-field bags. |
| Branded types | Brand primitives with `& { readonly __brand: "X" }` so they can't be mixed up. Validate once at the boundary. A brand comes from a verifying type guard (`input is AgentId`), never from `as`. |
| Constructive modeling | Build the shape so the illegal value can't be constructed. `[T, ...T[]]` for non-empty, `[T, T][]` for even length, `start` plus `duration` for a range. Not a runtime guard, not a wish for refinement types. |
| Simplest total type | Keep `T[]` while every operation on it stays total. Strengthen to `NonEmpty<T>` only where the loose type forces `!`, a cast, or a "should never happen" throw. |
| `unknown` over `any` | External data is `unknown`. |
| Schemas before guards | Before hand-writing a property-by-property type guard, use the repository's runtime schema library and infer the type from the schema, such as `z.infer`. |
| No `as` casts | Every `as` is a runtime crash waiting. Cast only after validation. |
| Narrowing hierarchy | Discriminant switch > `in` operator > `typeof`/`instanceof` > user-defined type guard > `as`. |
| Type guards | Must verify the claim. A lying guard is worse than `as` because the bug hides behind a name that says it's safe. Name them `isX` or `hasX`. |
| Exhaustiveness | Inline `const _exhaustive: never = x;` in default arms so the compiler errors when a new variant is added. |
| `satisfies` over `as` | Validates the value without widening literal types. |
| Boundary validation | Parse where data crosses in, into a named domain type. `Record<string, unknown>` (however spelled) stops at that parse. Trust types inside. See the **boundary-discipline** principle. |
| Schema-derived types | Reach for `Pick`/`Omit`/`Parameters`/`ReturnType`/`Awaited`/`typeof` before declaring a new interface. |
| Object args | Pass objects, not positional, so argument order is self-documenting. Skip on hot paths (per-frame render, tokenizers, parsers). |
| Real tests | Don't mock what you can run. Prefer the framework's real test primitives with leak/disposable checks, and verify UI in a running build. Mock only what you can't run locally. |
| Structured telemetry | Prefer structured logger diagnostics with enough context to debug from an id. No `console.log` in shipped code. |

Examples: `references/patterns.md`.

## Emad project integration override

- Automatically active inside `emad-02-plan` and `emad-03-action` whenever `.ts`, `.tsx`, React, or Next.js files are created or modified.
- Run the project's `typecheck` command from `emad-project/PROJECT.md` after every slice and record the V1 pass in `03-verification-report.md`.

---

## Part 2 — Advanced TypeScript Type-System Patterns (Merged `typescript-advanced-types`)

1. **Generics & Constraints:** Use constrained type parameters (`<T extends HasId>`) to preserve exact caller types instead of widening to `Record<string, any>` or `unknown`.
2. **Conditional, Mapped & Template Literal Types:**
   - Use mapped modifiers (`readonly`, `-?`), key remapping (`as`), and template literal types (e.g., `` `${Domain}:${Action}` ``) to enforce compile-time route, event, and config invariants.
   - Avoid deeply nested recursive conditional types that degrade `tsc` performance; keep type utilities flat and composable.
3. **Compile-Time Type Assertion Tests:**
   - For critical public SDK/contract types, lock behavior with zero-runtime-cost type tests:
     ```ts
     type AssertEqual<T, U> = [T] extends [U] ? ([U] extends [T] ? true : false) : false;
     type Expect<T extends true> = T;
     ```

---

## Part 3 — Next.js App Router & Vercel React Performance Rules (Merged `nextjs-app-router-patterns` & `vercel-react-best-practices`)

When the project uses React or Next.js (`nextjs-react` Stack Profile):

1. **Eliminating Async Waterfalls (`CRITICAL`):**
   - Never await independent promises sequentially in Server Components, Route Handlers, or Server Actions; start promises early and use `Promise.all()` or `<Suspense>` streaming boundaries.
   - Check cheap synchronous conditions before awaiting remote flags or database queries (`async-cheap-condition-before-await`).
2. **Server vs Client Component Discipline (`HIGH`):**
   - Default to Server Components (`app/page.tsx`, `app/layout.tsx`) for data fetching and secret access; push `'use client'` down to the smallest interactive leaf component.
   - Authenticate every Server Action (`'use server'`) inside the action body just like a public HTTP endpoint (`server-auth-actions`).
   - Minimize RSC prop serialization across Server -> Client boundaries; pass only the primitive fields the client component actually renders (`server-serialization`).
   - Use `React.cache()` for per-request deduplication of shared server queries (`server-cache-react`), and never store request-specific mutable state at module scope (`server-no-shared-module-state`).
3. **Bundle Size Optimization (`CRITICAL`):**
   - Import directly from source modules; avoid barrel files (`index.ts` re-exports) that pull unused trees into client bundles (`bundle-barrel-imports`).
   - Use `next/dynamic` for heavy below-the-fold or modal-only client components (`bundle-dynamic-imports`).
4. **Re-Render & Rendering Hygiene (`MEDIUM`):**
   - Derive computed values during render instead of syncing state inside `useEffect` (`rerender-derived-state-no-effect`).
   - Never declare a React component function inside another component's render body (`rerender-no-inline-components`).
   - Use functional `setState(prev => ...)` for stable callbacks and `startTransition` / `useDeferredValue` to keep inputs responsive during heavy transitions.
   - Use explicit ternary `cond ? <A /> : null` instead of `count && <A />` to prevent rendering stray `0`s (`rendering-conditional-render`).

## Emad output and next step

**Integrated Helper — TypeScript Advanced Types, Next.js App Router & React Performance.** Output: Illegal states unrepresentable, discriminated unions, RSC boundaries, and zero-waterfall React performance.

- **On pass:** Run the project typechecker after `.ts`/`.tsx` edits and return the clean result to `emad-03-action`.
- **On gap/fail:** If existing repository conventions conflict with a rule, follow repository conventions at the boundary and note the exception.

- Load `.agents/skills/emad-principles/references/automatic-delegation.md` and `timesheet.md` only when coordinating helpers or recording time; automatically execute applicable helpers within the current stage without asking the user to pick internal skills.
- Record start, pause, resume, and stop in `emad-project/timesheet.jsonl` via `tools/timesheet.py` with measured AI working time and an explicit ordinary-developer human estimate.

### Output & Token Discipline

- All files written to `emad-project/` and all technical artifacts must be in concise **English** (`emad-caveman` & `emad-ponytail` discipline: zero fluff, zero duplicate files).
- **Human-Gated GitHub Push:** Never execute `git push` automatically; always run all pre-push checks first and wait for explicit human approval ("Okay, push").
- End every orchestrator run with this concise summary block only:

```text
## Summary
- Status: DONE | IN_PROGRESS | BLOCKED (reason)
- Next step: <concrete next action + owning stage (`emad-01-design` | `emad-02-plan` | `emad-03-action`)>
- Timing: AI actual <duration>; Human actual <duration or N/A>; Human estimate <minutes + basis>; Ledger `emad-project/timesheet.jsonl`
- Ready for next stage: YES | NO — <reason>
```

State the actual verified artifact paths before handing off; a handoff note is never a substitute for executed evidence.
