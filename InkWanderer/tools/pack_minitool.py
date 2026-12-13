"""Verify standalone ES2017 Canvas files and create the RedNote upload artifact."""
from pathlib import Path
import sys, subprocess, re, json, zipfile
from html.parser import HTMLParser

root=Path(__file__).resolve().parents[1]
audit=root.parent/'.codex/skills/minitool-zip-builder/scripts/audit_artifact.py'
src=root/'minitool'
out=root/'build/InkWanderer-MiniTool.zip'
out.parent.mkdir(exist_ok=True)
class Entry(HTMLParser):
    def __init__(self):
        super().__init__()
        self.scripts=[]
    def handle_starttag(self,tag,attrs):
        attr=dict(attrs)
        assert tag not in ['base','iframe','object','form','link'],tag
        assert not any(k.startswith('on') for k in attr),tag
        if tag=='script':
            assert 'src' in attr and attr.get('type') is None and 'defer' in attr
            self.scripts.append(attr['src'])
        if tag=='meta': assert not attr.get('http-equiv')
entry=Entry()
html=(src/'index.html').read_text()
entry.feed(html)
assert 'viewport-fit=cover' in html
assert entry.scripts==['./traces.js','./game.js']
js=''
for name in entry.scripts:
    subprocess.run(['node','--check',str(src/name)],check=True)
    js+=(src/name).read_text()
deny=r'''https?:|data:|blob:|javascript:|\b(fetch|XMLHttpRequest|WebSocket|EventSource|RTCPeerConnection|geolocation|watchPosition|clipboard|execCommand|bluetooth|usb|hid|serial|getBattery|connection|credentials|locks|enumerateDevices|getDisplayMedia|storage|serviceWorker|Worker|SharedWorker|Accelerometer|Gyroscope|Magnetometer|DeviceMotionEvent|DeviceOrientationEvent|devicemotion|deviceorientation|requestFullscreen|webkitRequestFullscreen|eval|(?-i:Function)|WebAssembly|prompt|location|download|localStorage|indexedDB|import|export|BigInt)\b|window\.open|\?\.|\?\?|\.\.\.|\*\*=|<script>'''
assert not re.search(deny,js+html,re.I),re.search(deny,js+html,re.I)
trace=json.loads((src/'traces.js').read_text().split('=',1)[1].strip().rstrip(';'))
assert set(trace)==set(['hero','horse','boss','enemy'])
for arr in trace.values(): assert len(arr)==64 and all(len(x)==4 for x in arr)
pics=set(re.findall(r"imageResource\('([a-z]+)'\)",js))
assert pics==set(trace)|{'lake'}
files={'index.html','traces.js','game.js'}|{'art/'+pic+'.webp' for pic in pics}
actual={p.relative_to(src).as_posix() for p in src.rglob('*') if p.is_file() and not p.name.startswith('.')}
assert files==actual,(files-actual,actual-files)
assert audit.is_file(),'Install minitool-zip-builder under .codex/skills'
def report(path): subprocess.run([sys.executable,str(audit),str(path)],check=True)
report(src)
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as package:
    for file in sorted(files):
        package.writestr(zipfile.ZipInfo(file,(2026,12,13,0,0,0)),(src/file).read_bytes(),zipfile.ZIP_DEFLATED)
with zipfile.ZipFile(out) as package:
    assert package.testzip() is None and set(package.namelist())==files
    size=sum(f.file_size for f in package.infolist())
report(out)
print('PASS classic scripts, closed resource set, capability scan, trace shape, ZIP root & CRC')
print(out, out.stat().st_size,'bytes,',size,'unpacked')
