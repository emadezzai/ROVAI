# Interview Protocol

1. **Size gate first:** Before the first decision round, ask whether the feature is **Small** (~3–4 questions, 1 round), **Large** (dependency-aware rounds), or **Mega** (phased roadmap). Record the size as `D-00`.
2. **Empirical fork rule:** Never ask the user a question that can be answered by reading the repo (`emad-how` / `emad-why`) or running a quick prototype (`emad-playbooks` prototype). Ask only genuine product, scope, and preference decisions.
3. **Frontier rounds:** Group independent questions whose prerequisites are settled into a numbered round (`Q1`, `Q2`, ...). Present a clear recommended option first (`(Recommended) <option> — <1-line tradeoff>`). Use the host's native multiple-choice question tool when available.
4. **Decision ledger:** Record every answer in `01-interview-decisions.md` (`D-01`, `D-02`, ...) alongside domain glossary terms and ADRs (`emad-domain-modeling`). Mark unresolved choices `OPEN`.
