# Reverse-Skill Specialist Modules & Emad Workflow Map

This catalog is auto-generated from `vendor/reverse-skill/skills/config/routing.json` (`44` priority-ordered routes). Following the progressive-disclosure design of `reverse-skill`, only ONE `PRIMARY` specialist `SKILL.md` is opened per task after running `tools/reverse_gate.py route` / `master-route.sh`.

## Priority Routing Table (R0-R45)

| Priority | Route ID | Domain Label | Specialist Skill | Default Emad Stage |
|---:|---|---|---|---|
| 1 | `R4` | DSL VM reverse | `vendor/reverse-skill/skills/reverse-engineering/dsl-vm-reverse/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 2 | `R1` | APK reverse | `vendor/reverse-skill/skills/apk-reverse/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 3 | `R2` | Mobile reverse (Android+iOS) | `vendor/reverse-skill/skills/mobile-reverse/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 4 | `R3` | JS / frontend reverse | `vendor/reverse-skill/skills/js-reverse/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 5 | `R30` | Browser extension reverse | `vendor/reverse-skill/skills/browser-extension-reverse/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 6 | `R31` | macOS / Mach-O reverse | `vendor/reverse-skill/skills/macos-reverse/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 7 | `R33` | Go / Rust reverse | `vendor/reverse-skill/skills/go-rust-reverse/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 8 | `R5` | .NET reverse | `vendor/reverse-skill/skills/dotnet-reverse/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 9 | `R9` | Malware analysis | `vendor/reverse-skill/skills/malware-analysis/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 10 | `R21` | Protocol reverse | `vendor/reverse-skill/skills/protocol-reverse/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 11 | `R22` | Ghidra reverse | `vendor/reverse-skill/skills/ghidra-reverse/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 12 | `R45` | Binary Ninja reverse | `vendor/reverse-skill/skills/binary-ninja-reverse/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 13 | `R6` | IDA reverse | `vendor/reverse-skill/skills/ida-reverse/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 14 | `R7` | radare2 | `vendor/reverse-skill/skills/radare2/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 15 | `R8` | Firmware pentest | `vendor/reverse-skill/skills/firmware-pentest/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 16 | `R34` | Hardware / debug interfaces | `vendor/reverse-skill/skills/hardware-security/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 17 | `R28` | OT / ICS | `vendor/reverse-skill/skills/ot-ics/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 18 | `R17` | Pwn chain | `vendor/reverse-skill/skills/pwn-chain/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 19 | `R16` | Patch-diff / N-day | `vendor/reverse-skill/skills/patch-diff-exploit/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 20 | `R18` | EDR bypass RE | `vendor/reverse-skill/skills/edr-bypass-re/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 21 | `R24` | Windows / AD | `vendor/reverse-skill/skills/windows-ad/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 22 | `R37` | Identity federation (SAML/OIDC) | `vendor/reverse-skill/skills/identity-federation/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 23 | `R23` | Cloud / K8s | `vendor/reverse-skill/skills/cloud-k8s/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 24 | `R35` | Database security | `vendor/reverse-skill/skills/database-security/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 25 | `R25` | Digital forensics | `vendor/reverse-skill/skills/digital-forensics/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 26 | `R44` | Threat intelligence / OSINT | `vendor/reverse-skill/skills/threat-intelligence/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 27 | `R36` | Email / phishing analysis | `vendor/reverse-skill/skills/email-security/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 28 | `R29` | Wi-Fi / wireless | `vendor/reverse-skill/skills/wifi-wireless/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 29 | `R38` | RF / SDR research | `vendor/reverse-skill/skills/radio-sdr/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 30 | `R32` | Thick client security | `vendor/reverse-skill/skills/thick-client/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 31 | `R26` | Code audit / SAST | `vendor/reverse-skill/skills/code-audit/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 32 | `R27` | Threat hunting | `vendor/reverse-skill/skills/threat-hunting/SKILL.md` | `emad-01-design / emad-02-plan` |
| 33 | `R10` | Attack chain | `vendor/reverse-skill/skills/attack-chain/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 34 | `R11` | Pentest tools | `vendor/reverse-skill/skills/pentest-tools/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 35 | `R12` | API security | `vendor/reverse-skill/skills/api-security/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 36 | `R13` | Supply chain | `vendor/reverse-skill/skills/supply-chain-security/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 37 | `R14` | LLM / Agent security | `vendor/reverse-skill/skills/llm-security/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 38 | `R15` | Binary diff / symbol migrate | `vendor/reverse-skill/skills/binary-diff/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 39 | `R19` | Browser / desktop automation | `vendor/reverse-skill/skills/browser-automation/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 40 | `R40` | Case evidence review | `vendor/reverse-skill/skills/case-review/SKILL.md` | `emad-03-action / emad-review` |
| 41 | `R20` | Docs generator | `vendor/reverse-skill/skills/docs-generator/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 42 | `R39` | Diagram generation | `vendor/reverse-skill/skills/diagram-generator/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 43 | `R41` | CTF sandbox orchestrator | `vendor/reverse-skill/skills/ctf-sandbox/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |
| 44 | `R0` | General reverse-engineering | `vendor/reverse-skill/skills/reverse-engineering/SKILL.md` | `emad-01-design (deconstruct) / emad-03-action (execute)` |

## Helper Sub-Skills & CTF Sandbox Modules

- Sub-skills under `vendor/reverse-skill/skills/`: `reverse-engineering/dsl-vm-reverse/SKILL.md`, `pentest-tools/src-hunter/SKILL.md`
- Sidecar CTF modules under `vendor/reverse-skill/CTF-Sandbox-Orchestrator/` (42 modules): `competition-ad-certificate-abuse`, `competition-agent-cloud`, `competition-android-hooking`, `competition-browser-persistence`, `competition-bundle-sourcemap-recovery`, `competition-cloud-metadata-path`, `competition-container-runtime`, `competition-crypto-mobile`, `competition-custom-protocol-replay`, `competition-dpapi-credential-chain`, `competition-file-parser-chain`, `competition-firmware-layout`, `competition-forensic-timeline`, `competition-graphql-rpc-drift`, `competition-identity-windows`, `competition-ios-runtime`, `competition-jwt-claim-confusion`, `competition-k8s-control-plane`, `competition-kerberos-delegation`, `competition-kernel-container-escape`, `competition-linux-credential-pivot`, `competition-lsass-ticket-material`, `competition-mailbox-abuse`, `competition-malware-config`, `competition-oauth-oidc-chain`, `competition-pcap-protocol`, `competition-prompt-injection`, `competition-queue-worker-drift`, `competition-race-condition-state-drift`, `competition-relay-coercion-chain`, `competition-request-normalization-smuggling`, `competition-reverse-pwn`, `competition-runtime-routing`, `competition-ssrf-metadata-pivot`, `competition-stego-media`, `competition-supply-chain`, `competition-template-render-path`, `competition-web-runtime`, `competition-websocket-runtime`, `competition-windows-pivot`, `competition-zip-archive`, `ctf-sandbox-orchestrator`
