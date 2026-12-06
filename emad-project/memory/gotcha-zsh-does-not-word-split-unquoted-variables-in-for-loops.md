---
name: gotcha-zsh-does-not-word-split-unquoted-variables-in-for-loops
type: gotcha
scope: project
description: zsh does not word-split unquoted variables in for loops
fingerprint: -
hits: 1
status: active
paths: 
created: 2026-11-24
updated: 2026-11-24
---

for p in $LIST with a space-separated string iterates once in zsh, so npm i got one bogus package arg and hung. Use a bash script with arrays (or zsh ${=LIST}) for multi-package installs. Also: never run git stash in the shared worktree.
