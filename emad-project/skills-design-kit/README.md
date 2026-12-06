# Skills design kit (features 014–023)

Shared visual rules and stylesheet for the skills UI mockups. Open `index.html` for the gallery.
Tokens mirror `ROVAI/src/sidecar/styles/tokens.css` (Midad). Mockups are design references, not shipped code.

## Visual rules (apply to every skills surface)
- UI-01 No emoji anywhere in product chrome. Skill icons come from a fixed line-icon set (1.6px stroke, 16px).
- UI-02 No gradients, glows, sparkles, "AI"/"magic"/"smart" labels, or decorative status pills.
- UI-03 One accent (`--accent`) and only for: primary button, focus ring, current selection, running state.
- UI-04 Status uses a 6px dot + word (Succeeded, Failed, Running, Paused). Never colour alone.
- UI-05 Numbers, durations, times, counts, slugs: `IBM Plex Mono` or `tabular-nums`.
- UI-06 Hairline dividers over boxes; no card inside card inside panel.
- UI-07 Sentence case. Buttons are verbs ("Run skill", "Save schedule"). Errors say what happened and how to fix it.
- UI-08 Keyboard first: every list `↑↓ ↵ esc`, visible 2px focus ring, shortcuts shown with `.kbd`.
- UI-09 Density: 13px body, 32px inputs, 30px buttons, 10–14px row padding.
- UI-10 Every surface specifies the 8 states (loading, empty, populated, pending, validation, failure, locked, keyboard).
