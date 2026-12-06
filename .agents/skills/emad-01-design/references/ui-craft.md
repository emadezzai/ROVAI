# UI/UX Craft, Frontend Excellence & Visual Reference Rules

Merged from `impeccable`, `web-design-guidelines`, and `image-to-code`. Apply these rules automatically in `emad-01-design`, `emad-02-plan`, `emad-03-action`, and `emad-live-testing` whenever a feature creates or modifies a user interface (web, desktop, mobile, or ERP views).

---

## 1. Surface Modes (`impeccable`)

Choose the mode from the specific surface being built (not the whole company) and record it in `<NNN>-<slug>-design.md`:

| Mode | Visitor Goal | Surfaces | Design Priority |
|---|---|---|---|
| **Persuade** | Decide and act | Landing pages, marketing, pricing, hero sections | Distinct art direction, clear focal point, high-contrast CTA, zero clutter |
| **Operate** | Complete a task accurately & fast | Dashboards, app shells, forms, tables, admin, ERP views | Scanability, keyboard speed, density control, predictable state feedback |
| **Read** | Understand information | Docs, guides, articles, changelogs, reports | Typographic hierarchy, measure (60–75ch), clear rhythm, quiet chrome |
| **Experience** | Engage with the artifact itself | Media players, canvases, portfolios, interactive tools | Artifact fills the viewport; chrome recedes until needed |

---

## 2. Image-First Visual Reference Rule (`image-to-code`)

When designing a visually important web page, landing page, hero, or major redesign where image generation is available:
1. **Generate section-specific visual references first** (1 clear image per section rather than a tiny compressed board). Never crop old images when a closer detail view is needed — generate a fresh standalone section image.
2. **Deeply extract the design system before coding:**
   - Exact headline, subheadline, and CTA wording
   - Typography scale, weights, line count (1–3 lines max for hero headlines), and tracking
   - Section padding, grid gutters, card proportions, and border-radius logic
   - Color tokens (surface, elevated surface, primary text, muted text, accent, border, semantic status)
3. **Translate faithfully into code** using semantic HTML and CSS variables/tokens.

---

## 3. Structural & Layout Discipline (Anti-Slop Rules)

1. **Hero & Above-the-Fold Cleanliness:**
   - Keep the first viewport clean, breathable, and immediately readable on a small laptop screen (`1280x800`).
   - Use one unmistakable focal point and a short headline (1–3 lines max).
   - Never stuff the hero with fake stats, decorative status pills, or pseudo-system jargon (e.g., `"00 orchestration layer"`).
2. **Anti-Nested-Box Rule:**
   - Never build box-in-box-in-box layouts (bordered cards inside bordered panels inside rounded outer containers).
   - Prefer open layouts, whitespace, subtle hairline dividers, and a single framing container where grouping is functionally required.
3. **Reduce Micro-UI Clutter:**
   - Eliminate unnecessary badges, chips, metadata rows, and decorative icons that do not help the user make a decision or complete a task.

---

## 4. Complete Interactive State & Accessibility Matrix (`web-design-guidelines`)

Every UI surface specified in `<NNN>-<slug>-design.md` and implemented in `emad-03-action` must handle all 8 states explicitly:

1. **Initial / Skeleton Loading:** Avoid layout shift (CLS); preserve container dimensions and use `content-visibility` or Suspense boundaries where appropriate.
2. **Empty State:** Explain why the view is empty and provide a direct primary action to populate it (first-run onboarding).
3. **Populated / Happy Path:** Clear visual hierarchy, alignment, and scannable data formatting (tabular numerals `font-variant-numeric: tabular-nums` for numbers/dates/currency).
4. **Pending / Mutation In-Flight:** Disable or guard duplicate submissions, show inline progress on the triggering control, and preserve user input if an error occurs.
5. **Validation & Field Errors:** Inline field-level error message linked via `aria-describedby`, specific guidance on how to fix the input, and focus moved to the first invalid field.
6. **System / Network Failure:** Actionable retry affordance without losing unsaved form state.
7. **Permission / Locked State:** Clear explanation of required role/permission instead of a dead button or silent no-op.
8. **Keyboard, Focus & Responsive Behavior:**
   - Every interactive element must be reachable via keyboard (`Tab`, `Enter`/`Space`, `Escape` to close modals/popovers) with a visible `:focus-visible` ring.
   - Use native semantic elements (`<button>`, `<a>`, `<dialog>`, `<label>`) before custom ARIA widgets.
   - Verify layout at both desktop (`1440x900` / `1280x800`) and mobile (`390x844`) viewports in **at most 2 bounded visual QA passes** (`emad-live-testing`).

