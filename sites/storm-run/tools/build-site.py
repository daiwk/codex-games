"""Build the standalone Sites directory from the checked runtime list."""
import hashlib
import json
from pathlib import Path
import sys

source = Path(__file__).resolve().parents[1]
dist = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else source / 'dist'
manifest = json.loads((source / 'manifest.json').read_text(encoding='utf-8'))
license_file = 'vendor/three-LICENSE.txt'
expected = {*manifest, license_file}
extra = {p.relative_to(dist).as_posix() for p in dist.rglob('*') if p.is_file()} - expected
if extra:
    raise SystemExit(f'Unexpected files in {dist}: {sorted(extra)}')
for name in sorted(expected):
    target = dist / name
    if not target.resolve().is_relative_to(dist) or not (source / name).resolve().is_relative_to(source):
        raise SystemExit(f'Invalid path: {name}')
    data = (source / name).read_bytes()
    if name in manifest and hashlib.sha256(data).hexdigest() != manifest[name]['sha256']:
        raise SystemExit('Refresh manifest.py before publishing ' + name)
    target.parent.mkdir(exist_ok=True, parents=True)
    target.write_bytes(data)
print(f'Verified and copied {len(expected)} files to {dist}')
