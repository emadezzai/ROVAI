---
description: Stage 03: implement, verify with real evidence, finish gate
---
<!-- emad-workflow-kit: generated -->

1. Run `python3 tools/emad.py enter action <NNN-slug>` and obey BLOCKED.
2. Start the live app once: `python3 tools/devloop.py start` (never package the app to verify).
3. Follow `.agents/skills/emad-03-action/SKILL.md`; finish only when `python3 tools/emad.py finish <NNN-slug>` prints READY.
