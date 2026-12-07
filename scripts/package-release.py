#!/usr/bin/env python3
"""Package a committed source snapshot without local state or dependencies."""
from pathlib import Path
import argparse
import hashlib
import json
import subprocess
import zipfile

root = Path(__file__).resolve().parent.parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--commit', default='HEAD')
options = parser.parse_args()

def git(*args):
    return subprocess.check_output(['git', '-C', str(root), *args])

commit = git('rev-parse', '--verify', options.commit + '^{commit}').decode().strip()
metadata = json.loads(git('show', commit + ':package.json'))
version = metadata['version']
fixed = {
    '.env.example', '.gitignore', 'README.md', 'CHANGELOG.md',
    'package.json', 'package-lock.json', 'scripts/package-release.py',
    'skills/send-message/SKILL.md',
    'skills/send-message/agents/openai.yaml',
}
tracked = git('ls-tree', '-r', '--name-only', commit).decode().splitlines()
selected = sorted(name for name in tracked if name in fixed or (
    len(Path(name).parts) == 2 and (
        (Path(name).parts[0] in ('src', 'test') and name.endswith('.js')) or
        (Path(name).parts[0] == 'docs' and name.endswith('.md'))
    )
))
if not fixed.issubset(selected):
    raise SystemExit('Required release source files are missing from the commit')

out = root / 'release'
out.mkdir(exist_ok=True)
archive = out / ('telegram-user-mcp-' + version + '.zip')
manifest = []
with zipfile.ZipFile(archive, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zipped:
    for name in selected:
        content = git('show', commit + ':' + name)
        info = zipfile.ZipInfo('telegram-user-mcp-' + version + '/' + name, date_time=(2026, 1, 1, 0, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = (0o100644 << 16)
        zipped.writestr(info, content)
        manifest.append({'path': name, 'bytes': len(content), 'sha256': hashlib.sha256(content).hexdigest()})
build = {'name': metadata['name'], 'version': version, 'sourceCommit': commit, 'archive': archive.name, 'includesRuntime': False, 'includesDependencies': False, 'files': manifest}
(out / 'BUILD.json').write_text(json.dumps(build, ensure_ascii=False, indent=2) + '\n')
checksums = ''.join(hashlib.sha256(p.read_bytes()).hexdigest() + '  ' + p.name + '\n' for p in (archive, out / 'BUILD.json'))
(out / 'SHA256SUMS.txt').write_text(checksums)
print(json.dumps({'archive': str(archive), 'bytes': archive.stat().st_size, 'sourceCommit': commit, 'files': len(selected)}))
