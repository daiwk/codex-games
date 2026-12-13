"""Package the Web export for static hosts with a 25 MiB single-file limit."""
from pathlib import Path
import gzip, shutil, json, hashlib
from zipfile import ZipFile, ZIP_DEFLATED
root = Path(__file__).resolve().parents[1]
out = root / 'build/ink-site/dist'
web = root / 'build/web'
out.mkdir(parents=True, exist_ok=True)
parts = {}
for pattern in ['index.wasm.part*','index.pck.part*']:
    for generated in out.glob(pattern):
        if generated.suffix[5:].isdigit(): generated.unlink()
with ZipFile(root / 'build/InkWanderer-Web.zip','w',ZIP_DEFLATED) as archive:
    for src in sorted(web.rglob('*')):
        if not src.is_file() or src.name.startswith('.'): continue
        dest = out / src.relative_to(web)
        dest.parent.mkdir(exist_ok=True,parents=True)
        archive.write(src,src.relative_to(web))
        if src.suffix in ['.wasm','.pck']:
            data = src.read_bytes()
            packed = gzip.compress(data,compresslevel=9,mtime=0)
            assert gzip.decompress(packed)==data
            filenames = []
            chunk = 7*1024*1024
            for offset in range(0,len(packed),chunk):
                name = src.name + '.part' + str(offset//chunk)
                (out/name).write_bytes(packed[offset:offset+chunk])
                # A cached prior game pack must not be paired with the new loader.
                filenames.append(name+'?v='+hashlib.sha256(packed[offset:offset+chunk]).hexdigest()[:16])
            parts[src.name]=filenames
        elif src.name!='index.html':
            shutil.copyfile(src,dest)
shell = (web/'index.html').read_text()
loader = """
// Serve a single-threaded Godot game on hosts with bounded asset sizes.
const parts = $PARTS;
const requestFile = window.fetch.bind(window);
window.fetch = async function (resource, opts) {
  const url = typeof resource === 'string' ? resource : resource.url;
  const key = new URL(url,location.href).pathname.split('/').pop();
  if (!parts[key]) return requestFile(resource,opts);
  const buffers = await Promise.all(parts[key].map(async file => {
    const response=await requestFile(file,opts);
    if (!response.ok) throw Error('资源加载失败 ' + file);
    return response.arrayBuffer();
  }));
  if (!window.DecompressionStream) throw Error('请升级浏览器以启用解压功能');
  const stream = new Blob(buffers).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream,{headers:{'Content-Type':key==='index.wasm'?'application/wasm':'application/octet-stream'}});
};
""".replace('$PARTS',json.dumps(parts))
(out/'index.html').write_text(shell.replace('const game = new Engine',loader+'\nconst game = new Engine'))
print('Static bytes',sum(p.stat().st_size for p in out.rglob('*') if p.is_file()))
