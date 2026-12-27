"""Generate the original Storm GT in metres with +Y up, nose along -Z.
Run with Python 3 and NumPy. All geometry, lettering and lighting are local.
"""
from math import cos, sin, pi, tau, sqrt
from pathlib import Path
import json
import struct
import numpy as np

out = Path(__file__).resolve().parents[1] / 'assets' / 'car.glb'
glb = dict(asset=dict(version='2.0', generator='Storm GT'), scene=0, scenes=[dict(nodes=[])],
           nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[],
           extensionsUsed=['KHR_materials_clearcoat'])
data = bytearray()
batches = {}
def color(s):
    return [((x/255+.055)/1.055)**2.4 if x > 10 else x/(255*12.92) for x in bytes.fromhex(s)]

def surface(name, rgb, metal, rough, coat=0, emission=None):
    pbr = dict(baseColorFactor=color(rgb)+[1], metallicFactor=metal, roughnessFactor=rough)
    m = dict(name=name, doubleSided=True, pbrMetallicRoughness=pbr)
    if emission:
        m['emissiveFactor'] = emission
    if coat:
        m['extensions'] = dict(KHR_materials_clearcoat=dict(clearcoatFactor=coat, clearcoatRoughnessFactor=.12))
    glb['materials'].append(m)
    return len(glb['materials'])-1

paint = surface('Paint', 'fc4a0c', .48, .245, .96)
glass = surface('Glass', '142333', .48, .135, .9)
carbon = surface('Carbon', '20252a', .34, .36, .48)
trim = surface('Trim', '080a0e', .08, .64)
alloy = surface('Alloy', 'acafb1', .87, .23)
tire = surface('Tire', '1e1f22', .03, .74)
rim = surface('Rim', '383e48', .77, .245)
badge = surface('Gold', 'f4b442', .49, .31)
brake = surface('Brake', 'b00a02', .21, .18, .7, [1,.012,.002])
beam = surface('Headlight', 'cde8ff', .3, .2, .7, [.6,.78,1])
red = surface('Lens', '950405', .37, .27, 1)

def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1.e-10)

def mesh(m, pos, ix):
    pts = np.reshape(pos, (-1,3))
    idx = np.reshape(ix, (-1,3))
    a,b,c = pts[idx].transpose(1,0,2)
    n = np.cross(b-a, c-a)
    keep = np.sum(n*n, axis=1) > 1.e-18
    idx, n = idx[keep], n[keep]
    normals = np.zeros_like(pts, dtype=float)
    for j in range(3):
        np.add.at(normals, idx[:,j], n)
    ps,ns,indices = batches.setdefault(m, ([],[],[]))
    indices.extend(idx + len(ps))
    ps.extend(pts)
    ns.extend(unit(normals))

def grid(m, points, close=False):
    p = np.array(points)
    idx = np.arange(len(p) * p.shape[1]).reshape(p.shape[:2])
    if close:
        idx = np.c_[idx,idx[:,0]]
    a,b,c,d = idx[:-1,:-1],idx[:-1,1:],idx[1:,1:],idx[1:,:-1]
    mesh(m, p, np.stack([a,b,c,a,c,d],axis=-1))

def panel(m, pts):
    mesh(m, pts, [(0,i,i+1) for i in range(1,len(pts)-1)])

def extrude(m, pts, depth, bevel=.0):
    p = np.array(pts)
    q = p + depth
    if bevel:
        center = p.mean(axis=0)
        inset = unit(center-p)*bevel
        for side,step in [(p,depth),(q,-np.array(depth))]:
            panel(m,side+inset)
            grid(m, [side+inset, side+unit(step)*bevel], True)
        p,q = p+unit(depth)*bevel, q-unit(depth)*bevel
    else:
        panel(m,p)
        panel(m,q[::-1])
    for i in range(len(p)):
        panel(m,[p[i-1],p[i],q[i],q[i-1]])

def tube(m, path, radius, n=7):
    p = np.asarray(path, dtype=float)
    f = unit(np.gradient(p, axis=0))
    a = np.eye(3)[np.argmin(abs(f[0]))]
    rings=[]
    for i,v in enumerate(f):
        b = unit(np.cross(v,a))
        a = np.cross(b,v)
        r = radius[i] if isinstance(radius, list) else radius
        rings.append([p[i] + r * (a*cos(t*tau/n)+b*sin(t*tau/n)) for t in range(n)])
    grid(m,rings, True)
    panel(m, rings[0][::-1])
    panel(m,rings[-1])

def view(a, scalar=False):
    a = np.array(a,dtype='<u2' if scalar else '<f4')
    assert np.all(np.isfinite(a))
    a = a.flatten() if scalar else a
    raw = a.tobytes()
    glb['bufferViews'].append(dict(buffer=0, byteOffset=len(data), byteLength=len(raw)))
    data.extend(raw)
    data.extend(bytes(-len(data)%4))
    acc = dict(bufferView=len(glb['bufferViews'])-1,componentType=5123 if scalar else 5126,
               count=len(a),type='SCALAR' if scalar else 'VEC3')
    if not scalar:
        acc.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
    glb['accessors'].append(acc)
    return len(glb['accessors'])-1

def finish():
    prim = []
    for mat, (p,n,idx) in batches.items():
        assert len(p) < 65535
        prim.append(dict(material=mat, attributes=dict(POSITION=view(p), NORMAL=view(n)),
                         indices=view(idx,True)))
    glb['meshes'].append(dict(primitives=prim))
    batches.clear()
    return len(glb['meshes'])-1

def place(name, model, pos=(0,0,0), scale=(1,1,1)):
    glb['scenes'][0]['nodes'].append(len(glb['nodes']))
    glb['nodes'].append(dict(name=name, mesh=model, translation=pos, scale=scale))

def interp(rows, z):
    # Cubic Hermite interpolation with non-uniform knot spacing.
    i = max(0, min(sum(1 for row in rows if row[0]<=z)-1,len(rows)-2))
    a,b,c,d = [np.array(rows[max(0,min(j,len(rows)-1))]) for j in range(i-1,i+3)]
    l = c[0]-b[0]
    u = max(0,min((z-b[0])/l,1))
    return ((b*(1-u)**2*(1+2*u)+c*u*u*(3-2*u))+
            l*u*(1-u)*((1-u)*(c-a)/(c[0]-a[0])-u*(d-b)/(d[0]-b[0])))[1:]

# Four flared wheel openings, with a recessed rocker panel and curved hood.
sections = [
    # station, half-width, centreline height, fender crown height
    (-2.2,.913,.535,.513),(-2.06,.956,.582,.608),(-1.86,.986,.628,.73),
    (-1.60,1.001,.667,.811),(-1.34,1.002,.698,.848),(-1.09,.99,.734,.833),
    (-.78,.965,.757,.787),(-.38,.935,.754,.76),(.08,.925,.753,.767),
    (.49,.946,.766,.819),(.93,1.006,.818,.899),(1.27,1.035,.854,.946),
    (1.60,1.035,.839,.949),(1.9,1.003,.823,.908),(2.2,.966,.861,.868)]
wheels = (-1.345,1.345)

def body_z(z,x):
    return z - .13 * (z/2.2)**11 * abs(x)**3

def skin(z,s=1):
    w,c,h = interp(sections,z)
    d = min(abs(z-f) for f in wheels)
    arch = .35+sqrt(max(0,.388**2-d**2)) if d<.388 else .139+max(0,.211-(d-.388)*7)
    swell = max(0,min(1,(.47-d)*14))
    shoulder = h-.055
    fl = min(.08, .63*(shoulder-arch))
    half = [(0,c),(.24,c-.003),(.49,c-.014),(.565,c-.017),(.596,c-.012),
            (.65,c+.33*(h-c)),(.754,h-.017),(.841,h),(.9,h-.002),
            (.952,h-.016),(.985,shoulder+.01),(.996,shoulder),
            (.998,shoulder-.007),(.994,shoulder-fl*.8),
            (.963+.028*swell,shoulder-.53*(shoulder-arch)),
            (.958+.032*swell,arch+.087*(shoulder-arch)),
            (.99+.011*swell,arch+.029*(shoulder-arch)),(1,arch),(.967,arch-.005)]
    return [(x*w*s,y,body_z(z,x*w)) for x,y in half]

stations = sorted(set(np.linspace(-2.2,2.2,78).tolist()+[f+s*d for f in wheels
                  for s in [-1,1] for d in (.418,.39,.388,.386,.379,.368,.351,.327,.31)]))
for s in [-1,1]:
    grid(paint,[skin(z,s)[:-1] for z in stations])
    grid(trim,[skin(z,s)[-2:]+[(s*.63,skin(z,s)[-2][1]-.02,z)] for z in stations])
    for f in wheels:
        pts = [skin(z,s)[-2] for z in stations if abs(z-f)<.419]
        tube(paint,pts,.009)
        panel(trim,[(s*.636,.11,f+.42),(s*.636,.11,f-.42)]+[(s*.636,p[1],p[2]) for p in pts])
    for z in [-2.2,2.2]:
        # The bumper follows the same planform as the shut lines.
        ring = skin(z,s)
        grid(paint,[[p,(p[0],.139,p[2])] for p in ring[:12]])
        grid(paint,[[p,(s*.884,p[1],body_z(z,.884))] for p in ring[11:-1]])

    # Tapered carbon side blades flanking the hot air exit.
    extrude(carbon,[(s*x,.142,z) for x,z in [(.8,-.94),(1,-.923),(.985,.08),(1.025,.93),(.86,.93)]],(0,-.044,0),.006)
    panel(trim,[(s*x,y,z) for x,y,z in [(.918,.219,.15),(.998,.616,.783),(1.01,.704,.923),(.998,.263,.917)]])
    tube(paint,[(s*x,y,z) for x,y,z in [(.97,.169,-.89),(.951,.195,-.1),(.956,.25,.259),(.994,.58,.727),(1.017,.686,.909)]],[.02,.021,.031,.025,.012])
    for u in [.32,.39,.46,.53]:
        tube(carbon,[(s*1.004,u,.925),(s*.994,u,.34+(u-.32)*1.29)],.01)
    tube(trim,[(s*x,y,z) for x,y,z in [(.948,.742,-.69),(.934,.58,-.735),(.908,.282,-.66),
          (.918,.237,-.54),(.918,.227,.12),(.956,.258,.32),(.964,.632,.566),(.934,.756,.537)]],.004,4)
    tube(carbon,[(s*.934,.675,.247),(s*.941,.684,.423)],.012)
    # Curved split shutters above the front wheel.
    for i in range(3):
        z = -1.435 + i*.061
        tube(carbon,[skin(z,s)[k] for k in (7,8,9)],.011)

# Tinted wraparound canopy, flying buttresses and engine-cover glass.
roof = [(-1.05,.789,.738,.79),(-.88,.849,.815,.745),(-.43,1.054,1.011,.643),
        (-.175,1.156,1.112,.601),(.012,1.194,1.153,.587),(.38,1.203,1.169,.604),
        (.687,1.163,1.131,.628),(.948,1.08,1.052,.652),(1.36,.954,.933,.664),(1.84,.827,.827,.679)]

def roof_pt(z,u,s):
    c,h,w = interp(roof,z)
    x = u*w
    return (s*x,c+(h-c)*(u**2.8),z+.114*(1-u**2)*(min(1,max(-1,z*1.6))))

def side_pt(z,u,s):
    a = np.array(roof_pt(z,1,s))
    w,c,h = interp(sections,z)
    b = np.array((.852*w*s,h-.004,z))
    return a*(1-u) + b*u + np.array((s*.042,0,0))*sin(pi*u)

for s in [-1,1]:
    for a,b,m in [(-1.05,-.121,glass),(-.121,.702,carbon),(.702,1.84,glass)]:
        grid(m,[[roof_pt(z,u,s) for u in np.linspace(0,1,13)] for z in np.linspace(a,b,17)])
    for a,b,m in [(-1.05,-.81,paint),(-.81,.561,glass),(.561,.615,carbon),(.615,.858,glass),(.858,1.84,paint)]:
        grid(m,[[side_pt(z,u,s) for u in np.linspace(0,1,10)] for z in np.linspace(a,b,18)])
    tube(paint,[roof_pt(z,1,s) for z in np.linspace(-.976,1.85,45)],.023)
    tube(trim,[side_pt(z,.97,s) for z in np.linspace(-.8,.85,29)],.014)
    for z in [-.121,.702]:
        tube(trim,[roof_pt(z,u,s) for u in np.linspace(0,1,12)],.008)
    # Mirror and LED repeater.
    tube(carbon,[(s*.804,.793,-.561),(s*.99,.874,-.602),(s*1.064,.89,-.615)],.021)
    for m,y,r in [(carbon,.894,.044),(paint,.91,.047)]:
        grid(m,[[(s*(1.069+.119*cos(t)),y+r*sin(t)*cos(q),-.605+.102*sin(t)*sin(q))
                for q in np.linspace(0,tau,16,endpoint=False)] for t in np.linspace(0,pi,13)],True)
    tube(beam,[(s*1.16,.888,-.669),(s*1.17,.891,-.642)],.006)
    tube(alloy,[(s*1.015,.892,-.529),(s*1.126,.887,-.521)],.015)

for i in range(7):
    z = .841 + i*.139
    y = interp(roof,z)[0]-.009
    w = .56-i*.015
    def slat(x,off):
        return (x*w,y-.029*x*x-off*.004,z+.094*(1-x*x)+off*.091)
    for d,e,m in [(0,.84,carbon),(.84,1,rim)]:
        grid(m,[[slat(x,d),slat(x,e)] for x in np.linspace(-1,1,16)])
    grid(trim,[[slat(x,1), np.array(slat(x,1))-[0,.053,0]] for x in np.linspace(-1,1,16)])

# Rear light signature and flowing front fascia.
def face(x,y,d=.01,side=1):
    return x, y, side*(body_z(2.2,x)+d)

def strip(m, xy, d, s=1, end=1):
    grid(m,[[face(x*s,y,d,end),face(x*s,y2,d,end)] for x,y,y2 in xy])

def lamp(m,xy,d,r,s=1,end=1):
    tube(m,[face(x*s,y,d,end) for x,y in xy],r)

for s in [-1,1]:
    strip(trim,[(0,.564,.788),(.25,.553,.793),(.53,.51,.803),(.755,.518,.818),
        (.862,.552,.818),(.94,.63,.79),(.952,.718,.761)],.012,s)
    strip(carbon,[(0,.709,.769),(.48,.72,.786),(.75,.733,.802),(.909,.735,.794)],.019,s)
    # Paired red light guides, swept back into the shoulders.
    for track in [[(.107,.735),(.294,.74),(.53,.754),(.746,.769),(.896,.766),(.832,.701),(.664,.683)],
                  [(.439,.68),(.49,.657),(.613,.665),(.817,.687),(.881,.718)]]:
        lamp(red,track,.035,.026,s)
        lamp(brake,track,.053,.014,s)
    for k in range(12):
        x = .277+.042*k
        lamp(rim,[(x,.561-.019*k/11),(x+.052,.624)],.025,.005,s)
    lamp(carbon,[(0,.779),(.39,.789),(.754,.811),(.916,.802)],.024,.008,s)
    strip(carbon,[(0,.137,.521),(.271,.137,.501),(.479,.137,.405),
                  (.667,.137,.483),(.793,.137,.482),(.919,.137,.376),
                  (.948,.137,.227)],.02,s)
    strip(trim,[(0,.124,.301),(.308,.124,.296),(.509,.117,.361),(.83,.117,.348),
                (.918,.114,.199)],.037,s)
    lamp(red,[(.776,.454),(.849,.442),(.9,.391)],.037,.014,s)
    for i in range(3):
        strip(trim,[(.687,.312-i*.052,.355-i*.052),(.808,.312-i*.052,.355-i*.052),
              (.923,.284-i*.052,.327-i*.052)],.045,s)
    for x in (.134,.293,.441,.645,.824):
        z = body_z(2.2,x)
        extrude(carbon,[(s*x,y,zt) for y,zt in [(.088,z-.367),(.27,z+.031),
                   (.228,z+.138),(.098,z+.138)]],(s*.026,0,0),.005)
    # Rolled titanium exhaust tips with a recessed black bore.
    for x in [.535]:
        def bore(r,d):
            return [(s*x+.125*r*cos(t),.339+.1*r*sin(t),2.2+d+.024*sin(t))
                    for t in np.linspace(0,tau,28,endpoint=False)]
        grid(trim,[bore(1.17,-.02),bore(1.12,.057)],True)
        grid(rim,[bore(1.08,.034),bore(1.04,.105)],True)
        grid(alloy,[bore(1.04,.105),bore(.967,.111),bore(.889,.108)],True)
        grid(trim,[bore(.889,.108),bore(.862,.034)],True)
        panel(trim,bore(.862,.034))
        grid(rim,[bore(.75,.04),bore(.762,.086),bore(.736,.086)],True)
    # Brake light, raised gliding wing and supports.
    lamp(brake,[(0,.212),(.069,.212)],.09,.013,s)
    extrude(carbon,[(s*.477,y,z) for y,z in [(.83,1.866),(.803,2.062),(.986,2.141),(.971,2.037)]],(s*.043,0,0),.01)
    extrude(carbon,[(s*.981,y,z) for y,z in [(.942,1.918),(1.046,1.947),(1.092,2.211),(.991,2.17)]],(s*.014,0,0),.004)
    tube(paint,[(s*1.001,1.037,1.963),(s*1.001,1.074,2.188)],.007)
    # Cutouts in front bumper.
    strip(trim,[(0,.143,.327),(.202,.143,.322),(.425,.143,.298),(.591,.143,.194)],.015,s,-1)
    strip(trim,[(.461,.313,.39),(.601,.17,.418),(.811,.17,.409),(.902,.158,.275)],.017,s,-1)
    for i in range(3):
        lamp(carbon,[(.574+i*.04,.31-i*.048),(.817,.321-i*.045)],.033,.011,s,-1)
    strip(carbon,[(.36,.47,.49),(.561,.431,.508),(.747,.416,.505),(.865,.423,.47)],.017,s,-1)
    lamp(beam,[(.417,.474),(.597,.446),(.78,.447),(.85,.465)],.034,.013,s,-1)
    for i in [.609,.682,.755]:
        lamp(beam,[(i,.479),(i+.037,.486)],.035,.015,s,-1)
    # Swept hood vents and panel gaps.
    for z in [-2.025,-1.973,-1.921]:
        tube(carbon,[skin(z,s)[k] for k in (4,5,6)],.012)
    tube(trim,[skin(z,s)[3] for z in np.linspace(-2.153,-.988,24)],.0035)
    tube(paint,[(0,.141,-2.251),(.535*s,.156,-2.218),(.921*s,.142,-2.146)],.022)
    # Brake calipers do not rotate with the wheel.
    for f in wheels:
        extrude(paint,[(s*.932,.35+y,f+z) for y,z in [(-.104,.12),(.086,.125),(.092,.184),(.013,.21),(-.112,.176)]],(-s*.062,0,0),.013)

for end in [-1,1]:
    blade = [[face(x,y,d,end) for y,d in [(.14,-.182),(.14,.095),(.105,.108),(.105,-.241)]]
             for x in np.linspace(-.956,.956,37)]
    grid(carbon,blade,True)
    panel(carbon,blade[0])
    panel(carbon,blade[-1])

wing = []
for x in np.linspace(-.982,.982,31):
    wing.append([(x,y+.04*x*x,z-.044*x*x) for y,z in
        [(.97,1.956),(.991,1.957),(1.011,2.074),(1.033,2.224),(1.014,2.224),(.978,2.108)]])
grid(carbon,wing,True)
grid(rim,[[p[3],p[4]] for p in wing])
tube(brake,[(x,.862,2.226) for x in [-.207,0,.207]],.009)
# Central plate in its beveled frame. Custom geometric lettering.
extrude(trim,[(-.251,.319,2.246),(.251,.319,2.246),(.251,.477,2.246),(-.251,.477,2.246)],(0,0,-.052),.01)
extrude(badge,[(-.233,.335,2.258),(.233,.335,2.258),(.233,.463,2.258),(-.233,.463,2.258)],(0,0,-.02),.005)
for x in [-.214,.214]:
    tube(rim,[(x,.401,2.259),(x,.401,2.265)],.008)
letters = [
    [(1,1),(0,1),(0,.52),(1,.52),(1,0),(0,0)],
    [(0,1),(1,1),(.5,1),(.5,0)],[(0,0),(0,1),(1,1),(1,0),(0,0)],
    [(0,0),(0,1),(1,1),(1,.5),(0,.5),(.43,.5),(1,0)],
    [(0,0),(0,1),(.5,.46),(1,1),(1,0)]]
for i,letter in enumerate(letters):
    for a,b in zip(letter,letter[1:]):
        tube(trim,[((i-2)*.075+(u-.5)*.046,.36+v*.078,2.264) for u,v in [a,b]],.0065,6)
# Winged diamond mark on the grille.
for s in [-1,1]:
    lamp(alloy,[(0,.625),(.065,.717),(.026,.711),(0,.677)],.035,.009,s)
    lamp(badge,[(0,.66),(.009,.678)],.035,.007,s)

extrude(trim,[(x,.116,z) for x,z in [(-.651,-2.131),(.651,-2.131),(.651,2.14),(-.651,2.14)]],(0,.28,0))
place('Chassis',finish())

# Wheel assemblies in local axle coordinates, shared on both sides.
def radial(x,r,t):
    return x,r*cos(t),r*sin(t)

def lathe(m, profile, n=48):
    grid(m,[[radial(x,r,t) for t in np.linspace(0,tau,n,endpoint=False)] for x,r in profile],True)
lathe(tire,[(.127,.264),(.14,.29),(.142,.312),(.136,.333),(.114,.348),(.094,.35),
            (-.095,.35),(-.115,.348),(-.134,.333),(-.142,.297),(-.132,.26)])
lathe(rim,[(-.135,.28),(.127,.283),(.137,.273),(.132,.251),(.095,.246),(-.121,.246)])
lathe(alloy,[(.141,.27),(.142,.265),(.138,.262)])
for r in [.286,.318]:
    lathe(trim,[(.143,r),(.143,r+.004)])
for x in [-.076,-.028,.028,.076]:
    lathe(trim,[(x-.006,.3503),(x+.006,.3503)])
for i in range(35):
    t = i*tau/35
    for s in [-1,1]:
        panel(trim,[radial(x*s,r,t+q) for x,r,q in [(.077,.3507,0),(.077,.3507,.024),
                    (.113,.3495,.083),(.134,.336,.128),(.135,.335,.086),(.106,.351,.039)]])
lathe(alloy,[(.084,.084),(.084,.207),(.076,.219),(.063,.219)],40)
lathe(rim,[(.052,.074),(.1,.082),(.114,.061),(.114,.036)])
lathe(badge,[(.117,.04),(.118,.032),(.12,0)],20)
for i in range(5):
    t = i*tau/5
    for s in [-1,1]:
        pts = [radial(x,r,t+s*q) for x,r,q in [(.106,.062,.025),(.123,.109,.025),
            (.151,.265,.192),(.151,.267,.299),(.136,.099,.24),(.115,.068,.289)]]
        extrude(rim,pts,(-.027,0,0))
        tube(alloy,pts[1:3],.004,5)
    tube(alloy,[radial(x,.051,t+.61) for x in (.113,.124)],.008,6)
    for j in range(6):
        t2 = t + j*tau/30
        for r in [.171,.196]:
            panel(trim,[radial(.0843,r+.006*cos(a),t2+.033*sin(a)) for a in np.linspace(0,tau,6,endpoint=False)])
wheel_mesh = finish()
for s,side in [(-1,'L'),(1,'R')]:
    for f,end in zip(wheels,'FR'):
        place('Wheel_'+end+side,wheel_mesh,[s*(.853 if end=='F' else .884),.35,f],[s,1,1])

glb['buffers']=[dict(byteLength=len(data))]
js=json.dumps(glb,separators=(',',':')).encode()
js+=b' '*(-len(js)%4)
out.write_bytes(struct.pack('<4sIIII',b'glTF',2,28+len(js)+len(data),len(js),0x4e4f534a)+js+
                struct.pack('<II',len(data),0x004e4942)+data)
for m in glb['meshes']:
    print(sum(glb['accessors'][p['indices']]['count']//3 for p in m['primitives']),'triangles')
print(out, out.stat().st_size)
