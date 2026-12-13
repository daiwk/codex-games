"""Pack only the selected shared animation takes and a single rest mesh.
All tracks share bone order and bone axes. Keep the proportions and root of
the unarmoured rig; UV2 records rest coordinates for clothing dye masks.
"""
from pathlib import Path
from struct import pack, unpack_from
import json
import numpy as np
root = Path(__file__).resolve().parents[1]
src = root.parent/'shared-assets/runtime/wenfeng-web/assets/characters'

def read(name):
    raw = (src/(name+'.glb')).read_bytes()
    end = 20 + unpack_from('<I', raw, 12)[0]
    return json.loads(raw[20:end]), raw[end+8:]

rig, body = read('bandit')
moves, library = read('zhaoyun')
assert [n['name'] for n in rig['nodes'][:-1]] == [n['name'] for n in moves['nodes'][:-1]]
data = bytearray()
views = []
accessors = []

def store(block):
    views.append(dict(buffer=0, byteOffset=len(data), byteLength=len(block)))
    data.extend(block)
    data.extend(bytes(-len(data)%4))
    return len(views)-1

def block(g, raw, ix):
    v = g['bufferViews'][ix]
    p = v.get('byteOffset',0)
    return raw[p:p+v['byteLength']]

cache = {}
def copy(g, raw, ix):
    key = (id(g),ix)
    if key not in cache:
        a = g['accessors'][ix].copy()
        a['bufferView'] = store(block(g,raw,a['bufferView']))
        cache[key] = len(accessors)
        accessors.append(a)
    return cache[key]

prim = rig['meshes'][0]['primitives'][0]
pos = np.frombuffer(block(rig,body,rig['accessors'][0]['bufferView']),'<f4').reshape(-1,3)
uv = np.ascontiguousarray(np.column_stack((abs(pos[:,0]),pos[:,1])),dtype='<f4')
prim['attributes'] = {k:copy(rig,body,i) for k,i in prim['attributes'].items()}
prim['indices'] = copy(rig,body,prim['indices'])
prim['attributes']['TEXCOORD_1'] = len(accessors)
accessors.append(dict(bufferView=store(uv.tobytes()), componentType=5126,count=len(pos), type='VEC2'))
s = rig['skins'][0]
s['inverseBindMatrices'] = copy(rig, body, s['inverseBindMatrices'])
img = rig['images'][rig['textures'][0]['source']]
img['bufferView'] = store(block(rig,body,img['bufferView']))
img['name'] = 'Linen'
rig.update(images=[img], textures=[dict(source=0)], materials=[dict(name='Cloth',pbrMetallicRoughness=dict(baseColorTexture=dict(index=0)))])
animations = []
for g,raw,names in [(rig,body,('Idle','Attack1','Hit','Death','Dodge','GuardBreak')),
                    (moves,library,('RPGSlash','RPGSpin','RPGChop','DuelMocapRun','DuelMocapWalkBack','DragonSlip'))]:
    for clip in g['animations']:
        if clip['name'] not in names: continue
        for sp in clip['samplers']:
            for k in ('input','output'):
                sp[k] = copy(g,raw,sp[k])
        animations.append(clip)
rig.update(animations=animations,accessors=accessors,bufferViews=views,buffers=[dict(byteLength=len(data))])
chunk = json.dumps(rig,separators=(',',':')).encode()
chunk += b' '*(-len(chunk)%4)
(root/'assets/traveller.glb').write_bytes(pack('<4sIII4s',b'glTF',2,28+len(data)+len(chunk),len(chunk),b'JSON')+chunk+pack('<I4s',len(data),b'BIN')+data)
