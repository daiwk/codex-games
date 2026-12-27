"""Copy just the verified runtime files to the static site directory."""
import hashlib
import json
from pathlib import Path
import sys

root = Path(__file__).resolve().parents[1]
dist = Path(sys.argv[1]) if len(sys.argv) == 2 else root / 'dist'
manifest = json.loads((root / 'manifest.json').read_text(encoding='utf-8'))
extra = {p.relative_to(dist).as_posix() for p in dist.rglob('*') if p.is_file()} - manifest.keys()
if extra:
    raise SystemExit(f"Choose a clean output directory. Unexpected files in {dist}: {sorted(extra)}")
for name, spec in manifest.items():
    data = (root / name).read_bytes()
    if hashlib.sha256(data).hexdigest() != spec["sha256"]:
        raise SystemExit("Refresh manifest.py before publishing " + name)
    target = dist / name
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
print(f"Verified and copied {len(manifest)} files to {dist}")
