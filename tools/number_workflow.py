"""Migration: rename skills to the new scheme (3 numbered orchestrators +
unnumbered helpers), rewrite cross-references, frontmatter and footers."""
from pathlib import Path
import re
from workflow_catalog import ORDER, NUMBERED, RENAME, footer
root=Path(__file__).resolve().parents[1]
active=root/'.agents/skills'
for old,new in RENAME.items():
    src=active/old;dest=active/new
    if src.exists() and not dest.exists():src.rename(dest)
    assert dest.joinpath('SKILL.md').is_file(),dest
# Match complete skill names so one name is not replaced inside another token.
pattern=re.compile(r'(?<![a-z0-9-])(?:'+'|'.join(map(re.escape,sorted(RENAME,key=len,reverse=True)))+r')(?![a-z0-9-])')
sub=lambda s:pattern.sub(lambda match:RENAME[match.group()],s)
for p in active.rglob('*'):
    if not p.is_file() or p.suffix not in ('.md','.yaml'):continue
    s=p.read_text(encoding='utf-8')
    s=sub(s)
    p.write_text(s,encoding='utf-8')
for name,_,_ in ORDER:
    skill=active/name/'SKILL.md';s=skill.read_text(encoding='utf-8')
    s=re.sub(r'(?m)^name: .+$',f'name: {name}',s,count=1)
    if '## Emad output and next step' in s:s=s.split('## Emad output and next step')[0].rstrip()+'\n'
    s+=footer(name)
    skill.write_text(s,encoding='utf-8')
    metadata=active/name/'agents/openai.yaml'
    if metadata.is_file():
        m=sub(metadata.read_text(encoding='utf-8'))
        base=name[len('emad-'):]
        label=(base.split('-',1)[1] if name in NUMBERED else base).replace('-',' ').title()
        display=f'{base.split("-")[0]} · Emad {label}' if name in NUMBERED else f'Emad {label}'
        if re.search(r'(?m)^  display_name:',m):
            m=re.sub(r'(?m)^  display_name:.*$',f'  display_name: "{display}"',m,count=1)
        else:
            m=m.replace('interface:\n',f'interface:\n  display_name: "{display}"\n',1)
        metadata.write_text(m,encoding='utf-8')
readme=root/'README.md'
if readme.exists():readme.write_text(sub(readme.read_text(encoding='utf-8')),encoding='utf-8')
print('Migrated',len(RENAME),'skills to the new naming scheme')
