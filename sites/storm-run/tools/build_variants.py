"""Read car.glb and generate three independent Storm GT race editions.

Python 3 + NumPy. Geometry and paint are baked into self-contained GLBs.
The master, original Blender studio, runtime code and texture files are untouched.
"""
from collections import defaultdict
from copy import deepcopy
from math import sin, cos, pi
import json
import struct
from pathlib import Path
import numpy as np

assets = Path(__file__).resolve().parents[1] / 'assets'
raw = (assets/'car.glb').read_bytes()
size = struct.unpack_from('<I',raw,12)[0]
master = json.loads(raw[20:20+size])
buf = raw[28+size:]

def read(i):
    a = master['accessors'][i]
    v = master['bufferViews'][a['bufferView']]
    dtype = '<u2' if a['type']=='SCALAR' else '<f4'
    return np.frombuffer(buf,dtype,count=v['byteLength']//np.dtype(dtype).itemsize,
                         offset=v['byteOffset']).reshape(-1,3).astype(float if dtype=='<f4' else int)

def rgb(c):
    return [((x/255+.055)/1.055)**2.4 for x in bytes.fromhex(c)]

def norm(n):
    return n/np.maximum(np.linalg.norm(n,axis=-1,keepdims=True),1.e-9)

def chunks(idx):
    heads = np.flatnonzero(idx[1:].min(axis=1)>np.maximum.accumulate(idx.max(axis=1))[:-1])+1
    return np.split(idx,heads)

def paint_color(mat,color,metal,rough,glow):
    mat['pbrMetallicRoughness']=dict(baseColorFactor=rgb(color)+[1],metallicFactor=metal,
                                            roughnessFactor=rough)
    mat['emissiveFactor']=[v*glow for v in rgb(color)]

class Edition:
    def __init__(self,code,color,width):
        self.code=code
        self.width=width
        self.g=deepcopy(master)
        self.g.update(meshes=[],bufferViews=[],accessors=[])
        self.g['asset']['generator']='Storm '+code.upper()
        self.binary=bytearray()
        self.batch=defaultdict(lambda:defaultdict(list))
        self.m={m['name']:m for m in self.g['materials']}
        paint_color(self.m['Paint'],color,.30 if code=='rs' else .39,.23,.115)
        paint_color(self.m['Rim'],{'r':'627794','rs':'24242c','x':'393e45'}[code],.72,.235,.02)
        paint_color(self.m['Gold'],{'r':'e0efff','rs':'f5262c','x':'ffde0c'}[code],.46,.24,.075)
        for name,col in [('Porcelain','f5faff'),('Flame','ff1829'),('Black','090d13'),('Accent','14eaff')]:
            mat=dict(name=name,doubleSided=True)
            paint_color(mat,col,.25,.25,.115)
            self.m[name]=mat
            self.g['materials'].append(mat)
        for node in self.g['nodes']:
            node['translation'][0]*=width
        tops=[]
        sides=[]
        for prim in master['meshes'][0]['primitives']:
            mat=master['materials'][prim['material']]['name']
            pos=read(prim['attributes']['POSITION'])
            n=read(prim['attributes']['NORMAL'])
            pos[:,0]*=width
            n[:,0]/=width
            n=norm(n)
            idx=read(prim['indices'])
            for tri in chunks(idx):
                used,local=np.unique(tri.ravel(),return_inverse=True)
                pts=pos[used]
                lo,hi=pts.min(axis=0),pts.max(axis=0)
                x,y,z=(lo+hi)*.5
                # Replace the original wing, including the endplates and supports.
                if z>1.8 and lo[1]>.776 and mat!='Brake':
                    continue
                outmat=mat
                if abs(x)>.93 and .78<y<1.01 and -.76<z<-.43 and mat=='Paint':
                    outmat={'r':'Porcelain','rs':'Flame','x':'Black'}[code]
                if mat=='Paint' and abs(x)>.8 and abs(z)>1.05 and hi[1]<.5:
                    outmat={'r':'Accent','rs':'Flame','x':'Paint'}[code]
                self.batch['Chassis'][outmat].append((pts,n[used],local.reshape(-1,3)))
                if lo[0]<.26 and hi[0]>-.26 and hi[1]>.5:
                    tops.extend(pos[tri])
                if mat=='Paint' and hi[0]>0 and hi[2]-lo[2]>4:
                    sides.extend(pos[tri])
        for prim in master['meshes'][1]['primitives']:
            mat=master['materials'][prim['material']]['name']
            self.batch['Wheels'][mat].append((read(prim['attributes']['POSITION']),
                read(prim['attributes']['NORMAL']),read(prim['indices'])))
        # Sample actual upper body facets so tape hugs the original curvature.
        a,b,c=np.array(tops).transpose(1,0,2)
        b,c=b-a,c-a
        det=b[:,0]*c[:,2]-b[:,2]*c[:,0]
        sel=abs(det)>1.e-8
        self.tri=(a[sel],b[sel],c[sel],det[sel])
        a,b,c=np.array(sides).transpose(1,0,2)
        b,c=b-a,c-a
        det=b[:,1]*c[:,2]-b[:,2]*c[:,1]
        sel=abs(det)>1.e-8
        self.side_tri=(a[sel],b[sel],c[sel],det[sel])

    def skin(self,x,z):
        a,b,c,det=self.tri
        u=((x-a[:,0])*c[:,2]-(z-a[:,2])*c[:,0])/det
        v=((z-a[:,2])*b[:,0]-(x-a[:,0])*b[:,2])/det
        y=(a[:,1]+u*b[:,1]+v*c[:,1])[(u>=0)&(v>=0)&(u+v<=1)]
        return y.max()

    def flank(self,y,z):
        a,b,c,det=self.side_tri
        u=((y-a[:,1])*c[:,2]-(z-a[:,2])*c[:,1])/det
        v=((z-a[:,2])*b[:,1]-(y-a[:,1])*b[:,2])/det
        x=(a[:,0]+u*b[:,0]+v*c[:,0])[(u>=0)&(v>=0)&(u+v<=1)]
        return x.max()

    def add(self,group,mat,v,ix):
        p=np.array(v,dtype=float).reshape(-1,3)
        f=np.array(ix).reshape(-1,3)
        a,b,c=p[f].transpose(1,0,2)
        normal=np.cross(b-a,c-a)
        good=np.linalg.norm(normal,axis=1)>1.e-10
        f,normal=f[good],normal[good]
        n=np.zeros_like(p)
        for i in range(3):
            np.add.at(n,f[:,i],normal)
        self.batch[group][mat].append((p,norm(n),f))

    def grid(self,group,mat,v):
        j=np.arange(len(v)*len(v[0])).reshape(len(v),-1)
        a,b,c,d=j[:-1,:-1],j[:-1,1:],j[1:,1:],j[1:,:-1]
        self.add(group,mat,v,np.stack((a,b,c,a,c,d),axis=-1))

    def panel(self,group,mat,v):
        self.add(group,mat,v,[(0,k,k+1) for k in range(1,len(v)-1)])

    def prism(self,group,mat,v,delta):
        u=np.array(v)+delta
        self.panel(group,mat,v)
        self.panel(group,mat,u[::-1])
        for i in range(len(v)):
            self.panel(group,mat,[v[i-1],v[i],u[i],u[i-1]])

    def tape(self,mat,x1,x2,z1,z2):
        self.grid('Livery',mat,[[(x,self.skin(x,z)+.0055,z) for x in np.linspace(x1,x2,4)]
                   for z in np.linspace(z1,z2,2+round(45*(z2-z1)))])

    def blade(self,mat,y,z,w,chord,lift=.038):
        row=[]
        for t in np.linspace(-1,1,34):
            row.append([(w*t,y+h+lift*t*t,z+.05*t*t+u*chord) for u,h in
                        [(0,0),(0,.019),(.27,.036),(1,.071),(1,.047),(.26,.006),(0,0)]])
        self.grid('Wing',mat,row)
        for r in (row[0],row[-1]):
            self.panel('Wing',mat,r[:-1])

    def skirt(self,mat):
        for s in [-1,1]:
            self.prism('Sills',mat,[(s*x*self.width,y,z) for x,y,z in
              [(.978,.117,-.929),(1.012,.138,-.9),(1.04,.138,.72),(1.057,.205,.907),
               (1.057,.108,.907),(1.012,.09,-.914)]],(-s*.123,0,0))

    def racing(self):
        # Twin tape bands interrupted at the glass and engine cover.
        for s in [-1,1]:
            for z0,z1 in [(-2.195,-1.172),(-.117,.751),(1.944,2.195)]:
                self.tape('Porcelain',.037*s,.178*s,z0,z1)
                self.tape('Accent',.194*s,.211*s,z0,z1)
            for z,y0,y1 in [(-2.203,.342,.538),(2.205,.793,.859)]:
                self.panel('Livery','Porcelain',[(x*s,y,z) for x,y in
                           [(.037,y0),(.178,y0),(.178,y1),(.037,y1)]])
            for x in [.479]:
                self.prism('Wing','Black',[(s*x,y,z) for y,z in
                      [(.815,1.902),(.873,2.108),(1.224,2.086),(1.209,1.981)]],(s*.034,0,0))
            self.prism('Wing','Paint',[(s*1.11,y,z) for y,z in
                       [(1.161,1.912),(1.363,1.953),(1.404,2.268),(1.199,2.21)]],(s*.022,0,0))
            self.panel('Wing','Porcelain',[(s*1.135,y,z) for y,z in
                       [(1.196,2.087),(1.363,2.135),(1.377,2.217),(1.217,2.165)]])
            self.grid('Wing','Accent',[[(s*t*1.121,y+t*t*.039,2.244+.05*t*t)
                      for y in (1.261,1.275)] for t in np.linspace(0,.989,20)])
            # Wide carbon eyebrow extensions above both axles.
            for f in [-1.345,1.345]:
                width=1.054 if f<0 else 1.092
                arc=np.linspace(-.415,pi+.415,37)
                for mat,r1,r2,x1,x2 in [('Black',.38,.393,.024,.039),
                                        ('Paint',.393,.433,.039,.023),('Paint',.433,.457,.023,-.085)]:
                    self.grid('Overfenders',mat,[[(s*(width+dx),.35+r*sin(a),f+r*cos(a))
                              for r,dx in [(r1,x1),(r2,x2)]] for a in arc])
        self.blade('Black',1.21,1.949,1.121,.292,.039)
        self.skirt('Accent')

    def pearl(self):
        # Low upswept lip, black pinstripe and red shoulder accents.
        self.blade('Black',.817,1.981,.951,.196,.018)
        self.blade('Flame',.832,2.094,.945,.096,.018)
        for z0,z1 in [(-2.195,-1.175),(-.12,.76),(1.948,2.001)]:
            self.tape('Black',-.139,.142,z0,z1)
            self.tape('Flame',.159,.205,z0,z1)
        for s in [-1,1]:
            for mat,y0,y1 in [('Black',.283,.414),('Flame',.428,.462)]:
                band=[]
                for t in np.linspace(0,1,44):
                    row=[]
                    for y in np.linspace(y0,y1,7):
                        h=y+.232*t
                        z=-.88+1.33*t+(y-.283)*(.13+1.23*t)
                        row.append((s*(self.flank(h,z)+.0032),h,z))
                    band.append(row)
                self.grid('Livery',mat,band)
            self.prism('Livery','Flame',[(s*x,y,z) for x,y,z in
                       [(.279,.518,2.225),(.497,.434,2.209),(.732,.498,2.175),
                        (.732,.516,2.175),(.497,.456,2.209),(.279,.538,2.225)]],(0,0,-.018))
        self.prism('Tail bridge','Brake',[(x,y,2.255) for x,y in
                   [(-.147,.73),(.147,.73),(.147,.742),(-.147,.742)]],(0,0,-.02))
        self.skirt('Flame')

    def extreme(self):
        # Split rear aero blades, centerline spine and high mounted airbox.
        for s in [-1,1]:
            for j in range(3):
                z=-2.059+j*.075
                self.prism('Canards','Black',[(s*x,y,t) for x,y,t in
                       [(.839,.188+.058*j,z-.104),(1.123,.234+.055*j,z),
                        (1.015,.327+.053*j,z+.171),(.875,.301+.05*j,z+.15)]],(0,-.017,0))
            self.prism('Fin','Black',[(s*.025,y,z) for y,z in
                    [(1.165,.469),(1.322,.531),(1.178,1.951),(.81,2.051)]],(-s*.025,0,0))
            self.prism('Wing','Black',[(s*.654,y,z) for y,z in
                    [(.822,1.774),(.815,2.122),(1.076,2.147),(1.034,1.921)]],(s*.049,0,0))
            self.prism('Wing','Paint',[(s*1.064,y,z) for y,z in
                    [(.891,1.61),(1.213,1.932),(1.228,2.19),(.89,2.09)]],(-s*.043,0,0))
            row=[]
            for t in np.linspace(0,1,20):
                row.append([(s*(.152+.907*t),1.04+.084*t*t+h,1.922-.108*t*t+z)
                            for z,h in [(0,0),(.035,.034),(.291,.066),(.291,.038),(.067,.003),(0,0)]])
            self.grid('Wing','Black',row)
            for r in [row[0],row[-1]]:
                self.panel('Wing','Black',r[:-1])
            self.grid('Wing','Paint',[[r[2],r[3]] for r in row])
            for x in [.375,.761,.97]:
                self.prism('Aero vanes','Paint',[(s*x,y,z) for y,z in
                          [(.08,2.018),(.445,2.09),(.28,2.267),(.096,2.302)]],(s*.022,0,0))
        scoop=[]
        for z,y,w,h in [(-.033,1.166,.221,.151),(.013,1.169,.225,.182),(.101,1.17,.22,.19),
                   (.352,1.173,.195,.17),(.687,1.11,.147,.159),(.98,1.012,.077,.097)]:
            scoop.append([(w*x,y+h*t,z) for x,t in
                     [(-1,0),(-.958,.706),(-.679,.946),(0,1),(.679,.946),(.958,.706),(1,0)]])
        self.grid('Airbox','Paint',scoop)
        self.panel('Airbox','Black',scoop[0])
        self.panel('Airbox','Black',scoop[-1])
        self.skirt('Black')

    def write(self,a,kind):
        scalar=kind=='SCALAR'
        a=np.array(a,dtype='<u2' if scalar else '<f4')
        assert np.isfinite(a).all()
        self.binary.extend(bytes(-len(self.binary)%4))
        self.g['bufferViews'].append(dict(buffer=0,byteOffset=len(self.binary),byteLength=a.nbytes))
        self.binary.extend(a.tobytes())
        entry=dict(bufferView=len(self.g['bufferViews'])-1,type=kind,
                   componentType=5123 if scalar else 5126,count=a.size if scalar else len(a))
        if not scalar:
            entry.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
        self.g['accessors'].append(entry)
        return len(self.g['accessors'])-1

    def export(self):
        for name,group in self.batch.items():
            mesh=dict(name=name,primitives=[])
            if name not in ('Chassis','Wheels'):
                self.g['scenes'][0]['nodes'].append(len(self.g['nodes']))
                self.g['nodes'].append(dict(name=name,mesh=len(self.g['meshes']),
                                       scale=[1,1,1],translation=[0,0,0]))
            for mat,parts in group.items():
                pos,n,idx=[],[],[]
                for p,q,t in parts:
                    idx.extend(t+len(pos))
                    pos.extend(p)
                    n.extend(q)
                assert len(pos)<65535
                attr=dict(POSITION=self.write(pos,'VEC3'),NORMAL=self.write(n,'VEC3'))
                mesh['primitives'].append(dict(attributes=attr,indices=self.write(idx,'SCALAR'),
                                               material=self.g['materials'].index(self.m[mat])))
            self.g['meshes'].append(mesh)
        self.binary.extend(bytes(-len(self.binary)%4))
        self.g['buffers']=[dict(byteLength=len(self.binary))]
        js=json.dumps(self.g,separators=(',',':')).encode()
        js+=b' '*(-len(js)%4)
        out=assets/(self.code+'.glb')
        out.write_bytes(struct.pack('<4sIIII',b'glTF',2,28+len(js)+len(self.binary),len(js),0x4e4f534a)+
                     js+struct.pack('<II',len(self.binary),0x004e4942)+self.binary)
        print(out.name,out.stat().st_size)

if __name__=='__main__':
    for code,color,width,build in [('r','0871ff',1.062,Edition.racing),
                                    ('rs','fffef5',1,Edition.pearl),('x','ffe400',1.023,Edition.extreme)]:
        model=Edition(code,color,width)
        build(model)
        model.export()
