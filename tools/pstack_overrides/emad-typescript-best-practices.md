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
