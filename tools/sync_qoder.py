"""Fetch the original public Qoder prompt files into this project's private vendor folder.
The upstream repository provides no LICENSE file. This command does not bundle
or redistribute their text in the ZIP; run it yourself when using the kit.
"""
from pathlib import Path
from urllib.request import urlopen
from urllib.parse import quote
import hashlib, sys
REVISION='1e4203a7d88873c1b37ab2d1c07074fea498c274'
BASE=f'https://raw.githubusercontent.com/x1xhlol/system-prompts-and-models-of-ai-tools/{REVISION}/Qoder/'
FILES=('Quest Design.txt','Quest Action.txt')
root=Path(__file__).resolve().parents[1]/'vendor/qoder'
if '--dry-run' in sys.argv:
    for name in FILES: print(BASE+quote(name))
    raise SystemExit(0)
root.mkdir(parents=True,exist_ok=True)
for name in FILES:
    with urlopen(BASE+quote(name),timeout=30) as response:
        data=response.read()
    if len(data)<5000: raise RuntimeError(f'Unexpectedly short prompt: {name}')
    (root/name).write_bytes(data)
    print(name,len(data),'sha256',hashlib.sha256(data).hexdigest())
