"""Refresh the local launcher's offline file list after editing the game."""
import hashlib
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
files = [root/'index.html', root/'style.css', *root.glob('*.js'),
         *(root/'vendor').glob('*.js'), root/'vendor/three-LICENSE.txt', *(root/'assets').glob('*.glb'),
         *(root/'assets').glob('*.webp')]
manifest = {
    path.relative_to(root).as_posix(): {
        'bytes': path.stat().st_size,
        'sha256': hashlib.sha256(path.read_bytes()).hexdigest()
    }
    for path in sorted(files)
}
(root / 'manifest.json').write_text(json.dumps(manifest, indent=2)+'\n',encoding='utf-8')
