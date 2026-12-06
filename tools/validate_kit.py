"""Validate structural completeness, English-only discipline, anti-bloat consolidation, and upstream preservation of the kit.

Checks:
  1. The active skill set matches the 29 canonical unified skills (plus project-local emad-verify-kit)
  2. Every skill has valid frontmatter, metadata, English footer, resolvable references, and >= 45 lines (no 1-line placeholders)
  3. Zero Arabic characters in SKILL.md files, README.md, SKILLS-GUIDE.md, or PROJECT.md
  4. Pristine upstream copies are complete (guard-skills, mattpocock, ponytail, caveman, pstack MANIFEST hashes)
  5. Every pstack skill has a recorded disposition; 24 principles and 23 playbooks are generated
  6. Active skills match the generator output (assemble_upstream --check)
  7. Primary orchestrator wiring (Design, Plan, Action encompass all helpers including Ponytail, Caveman, Verification, Guards, Reviews)
"""
from pathlib import Path
import hashlib
import json
import re
from workflow_catalog import NEXT, NUMBERED, ROUTES
import pstack_catalog as PC

root = Path(__file__).resolve().parents[1]
active = root / '.agents/skills'
core = {'emad-ask', 'emad-01-design', 'emad-02-plan', 'emad-03-action', 'emad-live-testing', 'emad-review'}
natives = {'emad-setup', 'emad-principles', 'emad-verification', 'emad-playbooks'}
upstream = {
    'guard-skills/skills/clean-code-guard': 'emad-clean-code-guard',
    'guard-skills/skills/test-guard': 'emad-test-guard',
    'mattpocock-skills/skills/productivity/grilling': 'emad-grilling',
    'mattpocock-skills/skills/engineering/domain-modeling': 'emad-domain-modeling',
    'mattpocock-skills/skills/engineering/tdd': 'emad-tdd',
    'mattpocock-skills/skills/engineering/code-review': 'emad-code-review',
    'mattpocock-skills/skills/engineering/codebase-design': 'emad-codebase-design',
}
unified_vendor = {'emad-ponytail', 'emad-caveman', 'emad-watch', 'emad-reverse'}
pstack_active = {v[0] for v in PC.ACTIVE.values()}
expected = core | natives | set(upstream.values()) | unified_vendor | pstack_active
problems = []


def check(cond, msg):
    if not cond:
        problems.append(msg)


# 1. Exact skill set (ignoring project-local emad-verify-* and standalone skills in the kit comparison, and verifying emad-verify-kit + standalone skills exist)
STANDALONE_SKILLS = {'emad-web-explainer', 'emad-book-to-site'}
found_all = {p.name for p in active.iterdir() if p.is_dir()}
found = {name for name in found_all if not name.startswith('emad-verify-') and name not in STANDALONE_SKILLS}
check(found == expected, f'skill set mismatch: missing={sorted(expected - found)} unexpected={sorted(found - expected)}')
check((active / 'emad-verify-kit/SKILL.md').is_file(), 'project-local verifier .agents/skills/emad-verify-kit/SKILL.md missing')
for st_name in sorted(STANDALONE_SKILLS):
    st_dir = active / st_name
    check((st_dir / 'SKILL.md').is_file(), f'standalone skill {st_name}/SKILL.md missing')
    check((st_dir / 'agents/openai.yaml').is_file(), f'standalone skill {st_name}/agents/openai.yaml missing')
for req_rel in (
    'templates/zapier-theme.css',
    'templates/interactive-engine.js',
    'scripts/init_website.py',
    'scripts/extract_assets.py',
    'scripts/verify_website.py',
    'references/pedagogy-and-bidi-rules.md',
    'references/code-and-domain-patterns.md',
    'examples/sample-interactive-page.html',
):
    check((active / 'emad-web-explainer' / req_rel).is_file(), f'emad-web-explainer missing {req_rel}')

# 2. Per-skill structure, substantive depth (no 1-line wrappers), and English-only discipline
ARABIC_RE = re.compile(r'[\u0600-\u06FF]')
for name in sorted(found):
    p = active / name / 'SKILL.md'
    text = p.read_text(encoding='utf-8')
    lines = text.splitlines()
    check(len(lines) >= 45, f'{name}: skill too short ({len(lines)} lines) — no 1-line placeholder skills allowed')
    check(not ARABIC_RE.search(text), f'{name}: contains Arabic characters (all skill files must be 100% English)')
    check(text.startswith('---\n') and re.search(r'^name: ' + re.escape(name) + r'$', text, re.M), f'{name}: frontmatter name')
    check(re.search(r'^description: .+', text, re.M), f'{name}: description')
    metadata = active / name / 'agents/openai.yaml'
    check(metadata.is_file(), f'{name}: agents/openai.yaml')
    m = metadata.read_text(encoding='utf-8')
    if name in NUMBERED:
        check(f'display_name: "{name.split("-")[1]} ·' in m, f'{name}: numbered display_name')
    else:
        line = m.split('display_name:')[1].splitlines()[0] if 'display_name:' in m else ''
        check('display_name: "Emad ' in m and '·' not in line, f'{name}: display_name')
    check(text.count('## Emad output and next step') == 1, f'{name}: exactly one footer')
    check('### Output & Token Discipline' in text, f'{name}: footer Output & Token Discipline section')
    check('## Summary' in text, f'{name}: footer Summary block')
    check(text.rstrip().endswith('a handoff note is never a substitute for executed evidence.'), f'{name}: footer ending')
    for rel in re.findall(r'`((?:references|playbooks)/[^`]+?\.(?:md|mjs|sh))`', text):
        if '<' in rel or '>' in rel or '*' in rel:
            continue
        resolved = (
            (active / name / rel).is_file()
            or (active / 'emad-playbooks' / rel).is_file()
            or (active / 'emad-principles' / rel).is_file()
            or (active / 'emad-01-design' / rel).is_file()
            or (active / 'emad-setup' / rel).is_file()
            or (active / rel).is_file()
        )
        check(resolved, f'{name}: missing reference {rel}')
    if name in pstack_active | unified_vendor:
        check('## Emad project integration override' in text, f'{name}: integration override missing')

# 3. Pristine upstream completeness
for src, name in upstream.items():
    source = root / 'vendor' / src
    target = active / name
    for f in source.rglob('*'):
        if f.is_file():
            check((target / f.relative_to(source)).is_file(), f'{name}: missing upstream copy {f.relative_to(source)}')
for license_path in (
    'vendor/mattpocock-skills/LICENSE',
    'vendor/guard-skills/LICENSE',
    'vendor/pstack/LICENSE',
    'vendor/ponytail/LICENSE',
    'vendor/caveman/LICENSE',
    'vendor/claude-video/LICENSE',
    'vendor/reverse-skill/LICENSE',
):
    check((root / license_path).is_file(), f'missing {license_path}')
check((active / 'emad-caveman/scripts/compress.py').is_file(), 'emad-caveman missing caveman-compress scripts')
check((active / 'emad-watch/scripts/watch.py').is_file(), 'emad-watch missing watch scripts')
check((root / 'vendor/reverse-skill/skills/config/routing.json').is_file(), 'vendor/reverse-skill missing routing.json')
check((active / 'emad-verification/references/feature-map-example/README.md').is_file(), 'emad-verification missing feature-map-example')

# pstack MANIFEST hash verification
manifest_path = root / 'vendor/pstack/MANIFEST.json'
check(manifest_path.is_file(), 'vendor/pstack/MANIFEST.json missing')
if manifest_path.is_file():
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    check(manifest.get('commit') == PC.PSTACK_COMMIT, 'manifest commit differs from pstack_catalog.py')
    vend = root / 'vendor/pstack'
    listed = set(manifest['files'])
    ondisk = {p.relative_to(vend).as_posix() for p in vend.rglob('*') if p.is_file() and p.name != 'MANIFEST.json'}
    check(listed == ondisk, f'pstack vendor files drift: missing={sorted(listed - ondisk)[:5]} extra={sorted(ondisk - listed)[:5]}')
    for rel, sha in manifest['files'].items():
        data = (vend / rel).read_bytes()
        got = hashlib.sha1(b'blob %d\0' % len(data) + data).hexdigest()
        check(got == sha, f'pstack hash mismatch: {rel}')

# 4. Dispositions cover every vendored pstack skill
vskills = root / 'vendor/pstack/skills'
vdirs = {d.name for d in vskills.iterdir() if d.is_dir()}
undecided = vdirs - set(PC.ACTIVE) - set(PC.ABSORBED) - set(PC.VENDORED_ONLY) - {d for d in vdirs if d.startswith('principle-')}
check(not undecided, f'pstack skills without disposition: {sorted(undecided)}')

principles = PC.principle_names(vskills)
check(len(principles) == 24, f'expected 24 principles, found {len(principles)}')
pdir = active / 'emad-principles/references/principles'
gen_principles = {p.stem for p in pdir.glob('*.md')}
check(gen_principles == set(principles), 'generated principles differ from vendored set')

playbooks = sorted((vskills / 'poteto-mode/playbooks').glob('*.md'))
check(len(playbooks) == 23, f'expected 23 playbooks, found {len(playbooks)}')
gen_playbooks = {p.name for p in (active / 'emad-playbooks/playbooks').glob('*.md')}
check(gen_playbooks == {p.name for p in playbooks}, 'generated playbooks differ from vendored set')
for script in ('check-plan.mjs', 'worktree-audit.sh', 'bootstrap.ts', 'watch-pr/watch-pr'):
    check((active / 'emad-playbooks/scripts' / script).is_file(), f'missing playbook script {script}')

# statechart test fixtures excluded from active copy (`emad-formal-verification`) but present in vendor
sc_excl = PC.EXCLUDE_ACTIVE.get('statechart', ())
for e in sc_excl:
    check(not (active / 'emad-formal-verification' / e).exists(), f'emad-formal-verification should not carry {e}')
    check((vskills / 'statechart' / e).is_dir(), f'vendor statechart missing {e}')
check((active / 'emad-formal-verification/scripts/statechart.ts').is_file(), 'emad-formal-verification missing statechart scripts')

# 5. Drift check against generator
try:
    from assemble_upstream import check as drift_check
    problems.extend('DRIFT: ' + line for line in drift_check())
except Exception as e:
    problems.append(f'generator check failed to run: {e}')

# 6. Exhaustive ownership, timing, and entry-point contracts
check(set(ROUTES) == expected, 'automatic ownership map must cover every skill exactly once')
for name, (owner, trigger) in ROUTES.items():
    check(bool(owner and trigger), f'{name}: missing automatic owner/trigger')
    if name in found:
        body = (active / name / 'SKILL.md').read_text(encoding='utf-8')
        for required in ('automatic-delegation.md', 'timesheet.md', 'tools/timesheet.py', '- Timing:', '- Next step:'):
            check(required in body, f'{name}: missing shared contract {required}')
for reference in ('automatic-delegation.md', 'skill-ownership.md', 'timesheet.md'):
    check((active / 'emad-principles/references' / reference).is_file(), f'missing shared reference {reference}')
for pb in (active / 'emad-playbooks/playbooks').glob('*.md'):
    pb_text = pb.read_text(encoding='utf-8')
    check('automatic-delegation.md' in pb_text, f'{pb.name}: missing automatic delegation policy')
    check(not ARABIC_RE.search(pb_text), f'{pb.name}: playbook contains Arabic text')
check((root / 'tools/timesheet.py').is_file(), 'missing timesheet CLI')
check((root / 'tools/venture.py').is_file(), 'missing venture catalog CLI')
for skill, needle in (('emad-01-design', 'tools/venture.py check'), ('emad-01-design', 'tools/venture.py stale'),
                      ('emad-02-plan', 'PLANNED'), ('emad-03-action', 'tools/venture.py next'),
                      ('emad-03-action', 'VERIFIED')):
    check(needle in (active / skill / 'SKILL.md').read_text(encoding='utf-8'), f'{skill}: venture gate wiring missing {needle!r}')

# 7. Wiring across the 3 primary orchestrators, UI craft, stack profiles, human-gated push, INDEX, README, and SKILLS-GUIDE
check((active / 'emad-03-action/assets/audit.rtf').is_file(), 'audit.rtf missing')
check((active / 'emad-01-design/references/ui-craft.md').is_file(), 'emad-01-design/references/ui-craft.md missing')
check((active / 'emad-01-design/references/enterprise-venture-engine.md').is_file(), 'emad-01-design/references/enterprise-venture-engine.md missing')
check((active / 'emad-setup/references/stack-profiles.md').is_file(), 'emad-setup/references/stack-profiles.md missing')
check((active / 'emad-setup/references/wizard-template.sh').is_file(), 'emad-setup/references/wizard-template.sh missing')
design = (active / 'emad-01-design/SKILL.md').read_text(encoding='utf-8')
for name in ('emad-setup', 'emad-principles', 'emad-caveman', 'emad-grilling', 'emad-domain-modeling', 'emad-how', 'emad-why', 'emad-playbooks', 'ui-craft.md', 'enterprise-venture-engine.md', '000-venture-blueprint', 'stack-profiles.md', 'emad-watch', 'emad-reverse'):
    check(name in design, f'Design wiring missing {name}')
plan = (active / 'emad-02-plan/SKILL.md').read_text(encoding='utf-8')
for name in ('emad-setup', 'emad-principles', 'emad-ponytail', 'emad-caveman', 'emad-architect', 'emad-codebase-design', 'emad-arena', 'emad-verification', 'emad-formal-verification', '02-verification-plan.md', '05-architecture-spine.md', 'Database & Migration Safety Contract', 'emad-reverse'):
    check(name in plan, f'Plan wiring missing {name}')
action = (active / 'emad-03-action/SKILL.md').read_text(encoding='utf-8')
for name in ('emad-setup', 'emad-principles', 'emad-ponytail', 'emad-caveman', 'emad-tdd', 'emad-typescript-best-practices', 'emad-swarm', 'emad-clean-code-guard', 'emad-test-guard', 'emad-verification', 'emad-live-testing', 'emad-interrogate', 'emad-formal-verification', 'emad-code-review', 'emad-review', 'emad-watch', 'emad-reverse', 'Multi-Feature Enterprise Execution & Mandatory Per-Feature Verification Gate', 'Okay, push'):
    check(name in action, f'Action wiring missing {name}')
installer = (root / 'install.sh').read_text(encoding='utf-8')
for name in ('emad-ask', 'emad-01-design', 'emad-02-plan', 'emad-03-action', 'emad-watch', 'emad-reverse', '--with-reverse-tools', 'Okay, push'):
    check(name in installer, f'install.sh missing {name}')
check((active / 'emad-reverse/references/modules.md').is_file(), 'emad-reverse/references/modules.md missing')
review = (active / 'emad-review/SKILL.md').read_text(encoding='utf-8')
for name in ('emad-verification', '03-verification-report.md', 'DISCONNECTED'):
    check(name in review, f'Review wiring missing {name}')
ask = (active / 'emad-ask/SKILL.md').read_text(encoding='utf-8')
for key in ('emad-setup', 'emad-01-design', 'emad-02-plan', 'emad-03-action', 'emad-verification', 'emad-playbooks', 'emad-ponytail', 'emad-caveman', 'emad-watch', 'emad-reverse'):
    check(key in ask, f'ask wiring missing {key}')

check(set(NEXT) == expected, 'NEXT keys differ from skill set')
check(sorted(NUMBERED) == sorted(n for n in expected if re.match(r'emad-\d{2}-', n)), 'numbered set mismatch')
for name, (good, alternative) in NEXT.items():
    for target in re.findall(r'`(emad-[a-z0-9-]+)`', good + ' ' + alternative):
        if '<' in target:
            continue
        check(target in expected, f'{name}: NEXT points at unknown skill {target}')

index = (root / 'emad-project/INDEX.md').read_text(encoding='utf-8')
check('| Verification |' in index, 'INDEX.md lacks a Verification column')

for doc_rel in ('README.md', 'emad-project/SKILLS-GUIDE.md'):
    doc_path = root / doc_rel
    check(doc_path.is_file(), f'missing {doc_rel}')
    if doc_path.is_file():
        doc_text = doc_path.read_text(encoding='utf-8')
        check(not ARABIC_RE.search(doc_text), f'{doc_rel} contains Arabic characters (must be 100% English)')
        for skill_name in sorted(expected):
            check(f'`{skill_name}`' in doc_text, f'{doc_rel} missing `{skill_name}`')

for tool in ('validate_kit.py', 'validate_feature.py', 'assemble_upstream.py', 'sync_pstack.py', 'pstack_catalog.py', 'reverse_gate.py', 'visual_e2e_gate.py'):
    check((root / 'tools' / tool).is_file(), f'missing tool {tool}')
live = (active / 'emad-live-testing/SKILL.md').read_text(encoding='utf-8')
for needle in ('Visual Loop Feedback', 'visual_e2e_gate.py'):
    check(needle in live, f'emad-live-testing missing {needle}')
for skill in ('emad-verification', 'emad-03-action', 'emad-review'):
    check('visual_e2e_gate.py' in (active / skill / 'SKILL.md').read_text(encoding='utf-8'), f'{skill} missing visual_e2e_gate.py wiring')
for ov in sorted(pstack_active):
    check((root / 'tools/pstack_overrides' / f'{ov}.md').is_file(), f'missing override {ov}.md')

# 8. Trust layer: deterministic scan, evidence, security, memory, and stage gates are present and wired
for tool in ('emad.py', 'evidence.py', 'memory.py', 'project_scan.py', 'security_gate.py', 'test_map.py', 'devloop.py', 'cdp.py', 'agents_setup.py'):
    check((root / 'tools' / tool).is_file(), f'missing trust-layer tool {tool}')
for rel in ('emad-setup/references/constitution-template.md', 'emad-verification/references/evidence-protocol.md',
            'emad-principles/references/self-improvement.md'):
    check((active / rel).is_file(), f'missing reference {rel}')
TRUST_WIRING = {
    'emad-ask': ('tools/emad.py status', 'tools/emad.py route', 'tools/memory.py recall', 'reverse_required'),
    'emad-setup': ('tools/project_scan.py', 'CONSTITUTION.md', 'tools/memory.py check --init', 'tools/emad.py hooks install', 'tools/emad.py status',
                   'TEST-MAP.md', 'tools/devloop.py detect --write', 'tools/agents_setup.py install'),
    'emad-01-design': ('tools/emad.py enter design', 'reverse_required', 'Owner Summary', 'Non-Functional'),
    'emad-02-plan': ('tools/emad.py enter plan', 'Threat Model', 'UI impact', 'db-proof.json', 'tools/test_map.py for'),
    'emad-03-action': ('tools/emad.py enter action', 'tools/evidence.py', 'tools/emad.py finish', '04-owner-proof.md', 'new_feature.py --fix', 'tools/memory.py recall',
                       'tools/test_map.py for', 'tools/test_map.py affected', 'tools/devloop.py start', '## Tests Added or Updated', '--cdp'),
    'emad-live-testing': ('tools/devloop.py start', '--cdp', 'cdp.py eval'),
    'emad-verification': ('evidence-protocol.md', 'evidence.py verify', 'tools/test_map.py', 'tools/devloop.py start'),
    'emad-principles': ('self-improvement.md', 'tools/memory.py promote'),
    'emad-playbooks': ('new_feature.py --fix', 'tools/emad.py finish'),
    'emad-reverse': ('reverse_required',),
}
for skill, needles in TRUST_WIRING.items():
    text = (active / skill / 'SKILL.md').read_text(encoding='utf-8')
    for needle in needles:
        check(needle in text, f'{skill} missing trust-layer wiring: {needle}')
# Documented skill counts must match the real count (no 27-vs-29 drift).
for doc_rel in ('README.md', 'emad-project/SKILLS-GUIDE.md', 'emad-project/CODEBASE-MAP.md', '.agents/skills/emad-verify-kit/SKILL.md'):
    doc = root / doc_rel
    if doc.is_file():
        for n in re.findall(r'\b(?:All |all )?(\d{2}) (?:unified |active |canonical |deep |Unified )*(?:`emad-\*` )?(?:skills|Skills)\b', doc.read_text(encoding='utf-8')):
            check(int(n) == len(expected), f'{doc_rel} says {n} skills; the kit has {len(expected)}')
        for n in re.findall(r'\bAll (\d{2})\b', doc.read_text(encoding='utf-8')):
            check(int(n) == len(expected), f'{doc_rel} says All {n}; the kit has {len(expected)}')

if problems:
    for line in problems:
        print('FAIL:', line)
    raise SystemExit(1)
print(
    f'PASS: {len(expected)} active skills ({len(NUMBERED)} primary orchestrators) + project verifier emad-verify-kit; '
    f'{len(upstream) + len(unified_vendor)} upstream/unified + {len(pstack_active)} pstack-derived + {len(natives)} native; '
    f'{len(principles)} principles, {len(playbooks)} playbooks; 100% English; zero generator drift'
)
