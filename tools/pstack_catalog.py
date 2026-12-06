"""Mapping between the pristine pstack plugin (vendor/pstack) and active Emad skills.

Every pstack skill has a recorded disposition:
  ACTIVE     generated into .agents/skills/<emad name> by assemble_upstream.py (including multi-skill merges)
  ABSORBED   folded into a unified Emad skill (named here) to eliminate fragmentation and 1-line wrappers
  VENDORED   kept pristine in vendor/pstack only, with the reason it is not activated
tools/validate_kit.py fails when a vendored pstack skill has no disposition.
"""
import re
from pathlib import Path

PSTACK_COMMIT = '6b0300214a09fd6029cfb7077043125758cd1fd2'
PSTACK_VERSION = '0.15.36'
PSTACK_REPO = 'cursor/plugins'
PSTACK_PATH = 'pstack'

# Primary pstack skill dir -> (emad skill, display label, English short description, implicit invocation allowed)
ACTIVE = {
    'architect': ('emad-architect', 'Architect', 'Sketch types and module boundaries before code', False),
    'arena': ('emad-arena', 'Arena', 'Parallel attempts, pick a base, graft the best parts', False),
    'swarm': ('emad-swarm', 'Swarm', 'Fan out parallel workers and return one report', False),
    'interrogate': ('emad-interrogate', 'Interrogate', 'Adversarial V4 verification and shared-code blast-radius proof', False),
    'how': ('emad-how', 'How', 'Explain and teach how a subsystem works before changing it', False),
    'why': ('emad-why', 'Why', 'Trace why code or a decision is the way it is', False),
    'typescript-best-practices': ('emad-typescript-best-practices', 'Typescript Best Practices', 'TypeScript rules for .ts and .tsx work', True),
    'create-formal-verification-skill': ('emad-formal-verification', 'Formal Verification', 'Create, maintain, and model-check V5 formal properties and TLA+ statecharts', False),
}

# Secondary pstack skills whose full SKILL.md bodies and assets are merged into an ACTIVE pstack-derived skill
MERGED_INTO_ACTIVE = {
    'blast-radius': 'emad-interrogate',
    'teach': 'emad-how',
    'maintain-formal-verification-skill': 'emad-formal-verification',
    'statechart': 'emad-formal-verification',
}

# pstack skill dir -> unified Emad skill that absorbed it
ABSORBED = {
    'poteto-mode': 'emad-principles (rules, autonomy, subagents, reply discipline) + emad-playbooks (routing and playbooks)',
    'poteto-help': 'emad-ask (routing) and emad-principles (prompting guidance)',
    'setup-pstack': 'emad-setup (model roles live in emad-project/PROJECT.md)',
    'blast-radius': 'emad-interrogate (merged as Blast-Radius Proof section)',
    'teach': 'emad-how (merged as Progressive Visual Teaching section)',
    'maintain-formal-verification-skill': 'emad-formal-verification (merged lifecycle maintenance)',
    'statechart': 'emad-formal-verification (merged TLA+ statechart model checking and scripts)',
    'create-verification-skill': 'emad-verification (merged Project Verification Skill Lifecycle creation)',
    'maintain-verification-skill': 'emad-verification (merged Project Verification Skill Lifecycle maintenance)',
    'benchmark-checklist': 'emad-verification (merged Performance Benchmark Vetting gate)',
    'in-your-own-words': 'emad-grilling (merged Goal Restatement step)',
    'sharpen': 'emad-grilling (merged Prompt Sharpening step)',
    'tdd': 'emad-tdd (merged Failing-First Bug-Fix Regression TDD)',
    'unslop': 'emad-caveman (merged AI-Slop Removal and Clean Technical Prose)',
    'technical-writing': 'emad-caveman (merged Diataxis Technical Writing Standard)',
    'ketchup': 'emad-caveman (merged Concise Status Catch-Up)',
    'ketchup-video': 'emad-caveman (deprecated video bloat; replaced by terse text catch-up)',
    'bro': 'emad-caveman (removed 1-line wrapper; replaced by Caveman plain-language clarity)',
    'no-comments': 'emad-clean-code-guard and emad-principles (removed standalone skill; merged comment and workaround hygiene)',
    'reflect': 'emad-principles (merged Structural Self-Correction & Skill Evolution)',
    'correct': 'emad-principles (merged Structural Mistake Prevention)',
    'automate-me': 'emad-principles (merged Workflow Preference Capture)',
    'recall': 'emad-playbooks (merged Context Recall & Session Recovery)',
    'figure-it-out': 'emad-playbooks (merged Bespoke Autonomous Playbook Design)',
    'show-me-your-work': 'emad-playbooks (merged Reviewable Decision Trail TSV Logging)',
}

PRINCIPLE_DIRS = 'principle-'
PRINCIPLES_SKILL = 'emad-principles'
PLAYBOOKS_SKILL = 'emad-playbooks'

VENDORED_ONLY = {
    'make-bot-ui': 'Requires Cursor Grok Bot webhooks and the update_state tool; no equivalent exists outside that product.',
}
VENDORED_ONLY_OTHER = {
    'automations/benny': 'Cursor Automations Slack triage agent; not portable.',
    'agents/poteto-agent.md': 'Absorbed into emad-principles (Subagents section).',
    'agents/comment-sicko.md': 'Absorbed into emad-clean-code-guard comment hygiene rules.',
}

EXCLUDE_ACTIVE = {
    'statechart': ('scripts/test',),
}

ABSORBED_TARGET = {
    'poteto-mode': 'emad-principles',
    'poteto-help': 'emad-ask',
    'setup-pstack': 'emad-setup',
    'blast-radius': 'emad-interrogate',
    'teach': 'emad-how',
    'maintain-formal-verification-skill': 'emad-formal-verification',
    'statechart': 'emad-formal-verification',
    'create-verification-skill': 'emad-verification',
    'maintain-verification-skill': 'emad-verification',
    'benchmark-checklist': 'emad-verification',
    'in-your-own-words': 'emad-grilling',
    'sharpen': 'emad-grilling',
    'tdd': 'emad-tdd',
    'unslop': 'emad-caveman',
    'technical-writing': 'emad-caveman',
    'ketchup': 'emad-caveman',
    'ketchup-video': 'emad-caveman',
    'bro': 'emad-caveman',
    'no-comments': 'emad-clean-code-guard',
    'reflect': 'emad-principles',
    'correct': 'emad-principles',
    'automate-me': 'emad-principles',
    'recall': 'emad-playbooks',
    'figure-it-out': 'emad-playbooks',
    'show-me-your-work': 'emad-playbooks',
}


def emad_name(pstack_name):
    if pstack_name in ACTIVE:
        return ACTIVE[pstack_name][0]
    return ABSORBED_TARGET[pstack_name]


SKILL_NAMES = sorted(list(ACTIVE) + list(ABSORBED), key=len, reverse=True)


def principle_names(vendor_skills: Path):
    return sorted(
        d.name[len(PRINCIPLE_DIRS):]
        for d in vendor_skills.iterdir()
        if d.is_dir() and d.name.startswith(PRINCIPLE_DIRS)
    )


HARNESS_POINTER = (
    '\n\n## Emad harness adaptation\n\n'
    'Read `../emad-principles/references/harness-adaptation.md` once per run and apply its mapping table to every '
    'host-specific term below (subagent tool, model slugs, transcripts, `/loop`, built-in skills, `.cursor` paths).\n'
)
NEEDS_HARNESS = {
    'architect', 'arena', 'swarm', 'interrogate', 'how', 'why',
    'create-formal-verification-skill', 'statechart', 'blast-radius', 'teach',
}


def _principle_re(names):
    return '|'.join(re.escape(n) for n in sorted(names, key=len, reverse=True))


def transform_text(text, principles):
    """Rewrite pstack names, links and paths to Emad names. Pure function; no I/O."""
    P = _principle_re(principles)
    S = '|'.join(re.escape(n) for n in SKILL_NAMES)
    text = re.sub(
        r'\]\(\.\./principle-(' + P + r')/SKILL\.md',
        lambda m: f'](../emad-principles/references/principles/{m.group(1)}.md',
        text,
    )
    text = re.sub(
        r'\]\(\.\./(' + S + r')/',
        lambda m: f'](../{emad_name(m.group(1))}/',
        text,
    )
    text = re.sub(r'\*\*principle-(' + P + r')\*\* skill', r'**\1** principle', text)
    text = re.sub(r'\*\*principle-(' + P + r')\*\*', r'**\1**', text)
    text = re.sub(r'\(principle-(' + P + r')\)', r'(**\1**)', text)
    text = re.sub(r'(\*\*(?:' + P + r')\*\*) principle skills', r'\1 principles', text)
    text = re.sub(r'(\*\*(?:' + P + r')\*\*) principle skill', r'\1 principle', text)
    text = re.sub(
        r'(?<![\w/.~-])/(' + S + r')(?![\w/-])',
        lambda m: '/' + emad_name(m.group(1)),
        text,
    )
    text = re.sub(
        r'\*\*(' + S + r')\*\*',
        lambda m: '**' + emad_name(m.group(1)) + '**',
        text,
    )
    return text


MODEL_ROLES = 'the Model roles section of `emad-project/PROJECT.md`'
CURSOR_REWRITES = [
    (r'`~/\.cursor/rules/pstack-models\.mdc`', MODEL_ROLES),
    (r'the `pstack-models\.mdc` rule', MODEL_ROLES),
    (r'`pstack-models\.mdc` rule', MODEL_ROLES),
    (r'([Ii])f the rule or that line is missing', r'\1f that section or that line is missing'),
    (r'([Ii])f the rule or the line is missing', r'\1f that section or the line is missing'),
    (r'`grok-4\.7-xhigh-fast`', '`code-model`'),
    (r'`claude-opus-5-5-xhigh`', '`judgment-model`'),
    (r'~/\.cursor/skills/', '~/.agents/skills/'),
    (r'(?<![\w~])\.cursor/skills/', '.agents/skills/'),
    (r'the `deslop` skill from the `cursor-team-kit` plugin \(`/deslop`\)', 'the `emad-clean-code-guard` pass (`/emad-clean-code-guard`)'),
    (r'`/deslop` from `cursor-team-kit`', '`/emad-clean-code-guard`'),
    (r'`/deslop`', '`/emad-clean-code-guard`'),
    (r'the pstack \[`/emad-formal-verification`\]', 'the [`/emad-formal-verification`]'),
    (r'a `control-ui` or `control-cli` runtime check \(from `cursor-team-kit`\)', "a runtime check through the project's verification skill (`emad-verify-<app>`)"),
    (r'`control-ui` or `control-cli` from `cursor-team-kit`', "the project's verification skill (`emad-verify-<app>`, else `/emad-live-testing` for browsers)"),
    (r'`control-ui` from `cursor-team-kit`', "the project's verification skill (`emad-verify-<app>`, else `/emad-live-testing`)"),
    (r'`control-cli` from `cursor-team-kit`', "the project's verification skill (`emad-verify-<app>`)"),
    (r'`control-ui` or `control-cli`', "the project's verification skill (`emad-verify-<app>`)"),
    (r"Cursor's `/loop` command", "the host's recurring-schedule facility (written `/loop` in this text)"),
    (r'node pstack/skills/poteto-mode/scripts/check-plan\.mjs', 'node .agents/skills/emad-playbooks/scripts/check-plan.mjs'),
    (r'pstack/skills/poteto-mode/playbooks/', '.agents/skills/emad-playbooks/playbooks/'),
    (r'pstack/skills/swarm/SKILL\.md', '.agents/skills/emad-swarm/SKILL.md'),
    (r'pstack/skills/how/SKILL\.md', '.agents/skills/emad-how/SKILL.md'),
    (r'pstack/skills/interrogate/SKILL\.md', '.agents/skills/emad-interrogate/SKILL.md'),
    (r'pstack/skills/show-me-your-work/SKILL\.md', '.agents/skills/emad-playbooks/SKILL.md'),
    (r'pstack/skills/<each other leaf skill the program uses>', '.agents/skills/<each other emad skill the program uses>'),
    (r"as poteto-mode's\.", "as the rules in `emad-principles`."),
    (r'via poteto-mode', 'via `emad-principles`'),
    (r"This playbook replaces Cursor's built-in babysit skill for these requests, so do not route there even though its description matches the same words\.", 'This is the only babysit procedure in Emad.'),
    (r'Each owner is a Cursor cloud agent', 'Each owner is a delegated agent (a cloud or background subagent when the host offers one)'),
    (r'each a Cursor cloud agent', 'each a delegated agent'),
    (r"a hand-typed `myrepo-worktrees/x` misses one that lives at `\.cursor/worktrees/myrepo/x`", "a hand-typed `myrepo-worktrees/x` misses one that lives in the host's own worktree directory (for example `.cursor/worktrees/myrepo/x` or `.kilo/worktrees/myrepo/x`)"),
    (r'Explore in subagents with `subagent_type: "poteto-agent"` and an explicit model', "Explore in subagents with the host's subagent tool and an explicit model"),
    (r'Spawn `Task` with `subagent_type: "comment-sicko"`\. Pass the scope\.', 'Apply the comment hygiene rules in `emad-clean-code-guard` across the scope.'),
    (r'such as `pstack` or `poteto-mode`', 'such as `emad-playbooks` or `emad-verification`'),
    (r'`fix\(pstack\): retarget opening-a-pr babysit trigger`', '`fix(emad-playbooks): retarget opening-a-pr babysit trigger`'),
    (r"Cursor's built-in `create-skill` skill", 'the Emad skill-authoring rules (`.agents/skills/emad-playbooks/playbooks/authoring-a-skill.md`)'),
    (r"Cursor's built-in `create-skill`", 'the Emad skill-authoring rules (`.agents/skills/emad-playbooks/playbooks/authoring-a-skill.md`)'),
    (r"the \*\*create-skill\*\* skill \(Cursor's built-in for authoring SKILL\.md files\)", 'the Emad skill-authoring rules (`.agents/skills/emad-playbooks/playbooks/authoring-a-skill.md`)'),
    (r'via create-skill \+ unslop', 'via the Emad skill-authoring rules + `emad-caveman`'),
    (r'`create-skill`', 'skill-authoring'),
    (r'(?<![\w-])create-skill(?![\w-])', 'skill-authoring'),
    (r' runtime check \(from `cursor-team-kit`\)', ' runtime check'),
    (r'\(a built-in, not a pstack skill\)', '(a host built-in, not an Emad skill)'),
    (r'the `AskQuestion` tool', "the host's question tool"),
    (r'`AskQuestion`', "the host's question tool"),
    (r'~/\.cursor/plugins/', "the host's plugin directory"),
    (r'from the Cursor environment', 'from the host environment'),
    (r'inspect the `mcps/` directory Cursor exposes for enabled MCP servers', "inspect the host's tool listing for enabled MCP servers"),
]


def cursor_rewrite(text):
    for pattern, repl in CURSOR_REWRITES:
        text = re.sub(pattern, repl, text)
    return text


FILE_REWRITES = {
    'create-verification-skill/SKILL.md': [('verify-<app>', 'emad-verify-<app>')],
    'maintain-verification-skill/SKILL.md': [('verify-*', 'emad-verify-*'), ('verify-<app>', 'emad-verify-<app>')],
    'architect/SKILL.md': [('`how`', '`emad-how`')],
    'blast-radius/SKILL.md': [('`how`', '`emad-how`'), ('`why`', '`emad-why`'), ('`arena`', '`emad-arena`'), ('`unslop`', '`emad-caveman`')],
    'teach/SKILL.md': [('`how`', '`emad-how`'), ('`why`', '`emad-why`')],
    'why/SKILL.md': [('companion `how` skill', 'companion `emad-how` skill'), ('`why` answers', '`emad-why` answers')],
    'why/references/source-playbook.md': [('The why skill', 'The emad-why skill')],
    'recall/SKILL.md': [('`automate-me`', '`emad-principles`')],
    'technical-writing/SKILL.md': [("`unslop`'s", "`emad-caveman`'s")],
    'principle-type-system-discipline/SKILL.md': [('`typescript-best-practices`', '`emad-typescript-best-practices`')],
    'poteto-mode/playbooks/bug-fix.md': [('`how`', '`emad-how`'), ('`architect`', '`emad-architect`')],
    'poteto-mode/playbooks/feature.md': [('`how`', '`emad-how`'), ('`architect`', '`emad-architect`'), ('`interrogate`', '`emad-interrogate`')],
    'poteto-mode/playbooks/perf-issue.md': [('`how`', '`emad-how`'), ('`architect`', '`emad-architect`')],
    'poteto-mode/playbooks/prototype.md': [('`architect`', '`emad-architect`')],
    'poteto-mode/playbooks/investigation.md': [('`how`-shaped', '`emad-how`-shaped'), ('`architect`', '`emad-architect`')],
    'poteto-mode/playbooks/multi-phase-plan.md': [("CLIs and TUIs use the project's verification skill (`emad-verify-<app>`).", "CLIs and TUIs use the project's verification skill (`emad-verify-<app>`) or a direct PTY or HTTP drive per `emad-verification`.")],
}


def render(text, principles, filekey=None):
    text = cursor_rewrite(transform_text(text, principles))
    if filekey:
        for old, new in FILE_REWRITES.get(filekey, []):
            text = text.replace(old, new)
    return text
