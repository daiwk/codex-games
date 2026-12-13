"""Import project and export selected release builds. No network access required."""
from pathlib import Path
import os, shutil, sys, subprocess, json
root = Path(__file__).resolve().parents[1]
def executable(key, candidates):
    for f in [os.getenv(key),*candidates]:
        if f and (shutil.which(str(f)) or Path(f).is_file()):
            return str(f)
    raise SystemExit('Set '+key+' to the executable path')

def godot():
    return executable('GODOT', ['godot', 'godot4', '/Applications/Godot.app/Contents/MacOS/Godot',
                                 Path.home()/'Downloads/Godot.app/Contents/MacOS/Godot'])
def run(*args):
    subprocess.run(args,cwd=root,check=True)

if __name__=='__main__':
    targets = sys.argv[1:] or ['Web','macOS']
    if set(targets)-{'Web','macOS'}: raise SystemExit('build.py [Web] [macOS]')
    g = godot()
    (root/'build/web').mkdir(parents=True,exist_ok=True)
    (root/'build/.gdignore').touch()
    run(g,'--headless','--import')
    # The two source maps are much larger than the visible saddle and mount.
    # Preserve their embedded sources while keeping GPU and Web downloads small.
    changed = False
    for source in (root/'assets/mounts').glob('*.jpg.import'):
        before = source.read_text()
        after = before.replace("process/size_limit=0\n","process/size_limit=768\n").replace("compress/mode=0\n","compress/mode=1\n")
        if before != after:
            source.write_text(after)
            changed = True
    if changed:
        run(g,'--headless','--import')
    if 'Web' in targets:
        from zipfile import ZipFile
        out = root/'build/web'
        for template in [os.getenv('GODOT_WEB_TEMPLATE'),root/'.cache/web_nothreads_release.zip',
                         root.parent/'sites/wenfeng-web/.cache/web_nothreads_release.zip']:
            if template and Path(template).is_file():
                run(g,'--headless','--export-pack','Web',out/'index.pck')
                with ZipFile(template) as z:
                    for ext in ['.js','.wasm','.audio.worklet.js','.audio.position.worklet.js']:
                        (out/('index'+ext)).write_bytes(z.read('godot'+ext))
                break
        else:
            run(g,'--headless','--export-release','Web',out/'index.html')
        sizes={name:(out/name).stat().st_size for name in ['index.pck','index.wasm']}
        shell = (root/'tools/shell.html').read_text()
        (out/'index.html').write_text(shell.replace('$SIZES',json.dumps(sizes)))
        shutil.copy2(root/'icon.svg',out/'icon.svg')
        shutil.copytree(root/'assets/licenses',out/'licenses',dirs_exist_ok=True)
    if 'macOS' in targets:
        run(g,'--headless','--export-release','macOS',root/'build/InkWanderer.app')
