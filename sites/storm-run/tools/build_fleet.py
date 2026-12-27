"""Six original Storm coachworks on the shared GT underbody, in metres.

python3 tools/build_fleet.py
blender -b --factory-startup -Y -P tools/build_fleet.py -- studio proof
"""
from pathlib import Path
from math import sin, cos, pi, tau
import runpy
import sys
import numpy as np

tools = Path(__file__).resolve().parent
sys.path.insert(0, str(tools))
sys.dont_write_bytecode = True
from build_variants import Edition, paint_color, norm

# Paint, secondary graphics and wheels.
palette = {
    'viper': ('00c47e', 'e2ff66', 'b68749'),
    'ember': ('df102c', 'ffb33e', '312a33'),
    'nova':  ('8632f7', '51ecff', 'aa94d6'),
    'tide':  ('02c8ee', 'ff5c0a', 'f3fafc'),
    'onyx':  ('373941', 'c6ff04', '7e9297'),
    'rose':  ('ff3d8e', 'faf2f9', 'f3eee4'),
}

sides = [-1, 1]


class Coachwork(Edition):
    def __init__(self, name):
        paint, stripe, rim = palette[name]
        super().__init__('rs', paint, 1)
        self.code = name
        self.g['asset']['generator'] = 'Storm ' + name.title()
        for m in ('Flame', 'Gold', 'Accent'):
            paint_color(self.m[m], stripe, .25, .23, .18)
        paint_color(self.m['Rim'], rim, .64, .19, .07)
        # The original shell is a single loft. Remove the separate GT canopy,
        # old engine louvres and LED guides, keeping mirrors and grille.
        for mat, parts in self.batch['Chassis'].items():
            keep = []
            for p, n, ix in parts:
                lo, hi = p.min(0), p.max(0)
                x, y, z = (lo + hi)*.5
                if lo[1] > .73 and -1.19 < lo[2] < 1.96 and abs(x) < .89:
                    if mat in ('Paint', 'Glass', 'Carbon', 'Trim', 'Rim'):
                        if not (mat == 'Carbon' and lo[2] < 0 and abs(x) > .76):
                            continue
                if mat in ('Brake', 'Lens') and y > .5:
                    continue
                keep.append((p, n, ix))
            parts[:] = keep
        self.batch['Chassis'] = {k:v for k,v in self.batch['Chassis'].items() if v}
        # Use the remaining chassis alone to find the skin under a new cabin.
        faces = np.concatenate([p[t] for p,n,t in self.batch['Chassis']['Paint'] if len(p)>1500])
        a, b, c = faces.transpose(1,0,2)
        b,c = b-a,c-a
        det = b[:,0]*c[:,2]-b[:,2]*c[:,0]
        ok = abs(det)>1.e-8
        self.tri = (a[ok], b[ok], c[ok], det[ok])

    def pipe(self, group, mat, path, radius):
        p = np.asarray(path, dtype=float)
        f = norm(np.gradient(p, axis=0))
        a = np.eye(3)[np.argmin(abs(f[0]))]
        rings = []
        for v, center in zip(f,p):
            b = norm(np.cross(v,a))
            a = np.cross(b,v)
            rings.append([center+radius*(a*cos(t)+b*sin(t)) for t in np.linspace(0,tau,9)])
        self.grid(group,mat,rings)
        self.panel(group,mat,rings[0][:-1])
        self.panel(group,mat,rings[-1][:-1])

    def lamp(self, sign, points, r=.014):
        for mat, depth, radius in [('Lens',.050,r*1.65), ('Brake',.071,r)]:
            self.pipe('Light guides',mat,[(sign*x,y,2.2-.13*x**3+depth) for x,y in points],radius)

    def loop(self,s,x,y,r):
        self.lamp(s,[(x+r*cos(a),y+r*sin(a)) for a in np.linspace(0,tau,25)],.016)

    def strut(self, name, mat, x, profile, thickness):
        for s in sides:
            self.prism(name,mat,[(s*x,y,z) for z,y in profile],(s*thickness,0,0))

    def bonnet(self, mat, offset, width):
        for s in sides:
            self.tape(mat,offset*s,(offset+width)*s,-2.18,-1.20)

    def arch(self, mat, height):
        for s in sides:
            for z,w in [(-1.345,1.002),(1.345,1.042)]:
                self.grid('Overfenders',mat,[[(s*(w+dx),.35+r*sin(a),z+r*cos(a))
                    for dx,r in [(-.04,.413),(.047,.391),(.058,.399),(.05,.42),(-.059,height)]]
                    for a in np.linspace(-.50,pi+.5,38)])

    def roof(self, sections, rear, colour='Paint', open_top=False):
        # z, crown y, top half-width, material. Interpolate every segment
        # from the same knots to keep the glass and painted rails watertight.
        def top(row,u,s):
            z,h,w = row[:3]
            return s*u*w,h-.038*u**4,z+.096*(1-u*u)*np.clip(z*1.5,-1,1)
        for s in sides:
            rails, bottoms = [], []
            for row in sections:
                z,h,w,mat = row
                rails.append(top(row,1,s))
                x = (.802+.054*np.clip(z,0,1))*s
                bottoms.append((x,self.skin(x,z)-.018,z))
            for i in range(1,len(sections)):
                prev, row = sections[i-1:i+1]
                mat = row[3]
                self.grid('Greenhouse',mat,[[top(r,u,s) for u in np.linspace(0,1,14)] for r in (prev,row)])
                side = 'Glass' if row[0] <= rear and i>1 else 'Paint'
                if .54 < row[0] < .69:
                    side = 'Black'
                self.grid('Greenhouse',side,[[rails[j],bottoms[j]] for j in [i-1,i]])
            self.pipe('Greenhouse',colour,rails,.024)
            self.pipe('Greenhouse','Black',bottoms,.022)
            for i in (0,-1):
                row = sections[i]
                mat = 'Paint' if i==0 or not open_top else colour
                path = [top(row,u,s) for u in np.linspace(0,1,14)]
                self.pipe('Greenhouse',mat,path,.022)
                if i == -1 and open_top:
                    self.pipe('Greenhouse',mat,[rails[i],bottoms[i]],.024)
                else:
                    self.grid('Greenhouse','Paint',[[a,(a[0],a[1]-.142,a[2])] for a in path])
            if not open_top:
                for j in range(1,len(sections)):
                    if sections[j][3]!=sections[j-1][3]:
                        self.pipe('Greenhouse','Black',[top(sections[j-1],u,s) for u in np.linspace(0,1,13)],.008)

    def two_seater(self,rose=False):
        trim = 'Accent' if rose else 'Carbon'
        h = 1.17 if rose else 1.02
        self.roof([(-1.032,.797,.773,'Glass'),(-.77,.842,.755,'Glass'),
                   (-.45,h-.106,.69,'Glass'),(-.228,h,.655,'Glass')],0,trim,True)
        # Bucket seats, twin roll hoops and a contrasting centre console.
        self.grid('Cockpit','Black',[[(x,self.skin(x,z)+.012,z) for x in np.linspace(-.69,.69,21)]
                                     for z in np.linspace(-.84,.82,26)])
        self.pipe('Cockpit',trim,[(0,.784,-.56),(0,.795,.53),(0,.84,.79)],.041)
        for s in sides:
            self.pipe('Cockpit',trim,[(.70*s,self.skin(.70,z)+.022,z) for z in np.linspace(-.6,.75,18)],.022)
            self.pipe('Cockpit',trim,[(.37*s+.212*cos(a),.832+.31*sin(a),.588)
                                     for a in np.linspace(-.27,pi+.27,21)],.032)
            for mat,width,dz in [('Black',.168,0),('Accent' if rose else 'Paint',.134,-.015)]:
                self.grid('Seats',mat,[[(.37*s+width*t*scale,y,z+dz-.064*t*t)
                        for t in np.linspace(-1,1,13)] for y,z,scale in
                        [(.764,.215,.99),(.93,.338,1.09),(.972,.353,.71),(1.067,.39,.65),
                         (1.085,.41,.61),(1.074,.442,.64),(.772,.48,.89)]])
            if not rose:
                rows = [[(.37*s+w*cos(a),.796+lift*sin(a),z) for a in np.linspace(0,pi,26)]
                    for z,w,lift in [(.52,.281,.34),(.61,.294,.38),(.76,.302,.37),(.94,.30,.34),
                                     (1.28,.276,.28),(1.62,.255,.175),(1.94,.186,.02)]]
                self.grid('Speed fairings','Paint',rows)
                self.panel('Speed fairings','Carbon',rows[0])
                self.grid('Speed fairings','Accent',[[tuple(np.array(p)+[0,.004,0]) for p in row[12:14]]
                                                       for row in rows])
        for i in range(6):
            z=.935+i*.149
            self.grid('Deck vents','Carbon',[[(x,self.skin(x,v)+dy,v) for v,dy in [(z,.027),(z+.088,.011)]]
                for x in np.linspace(-.56 if rose else -.093,.56 if rose else .093,22)])

    def viper(self):
        self.two_seater()
        self.bonnet('Accent',.029,.069)
        self.skirt('Accent')
        for s in sides:
            self.lamp(s,[(.14,.74),(.58,.735),(.886,.777),(.807,.671),(.5,.648)])
            self.lamp(s,[(.615,.599),(.784,.616)],.009)
        self.blade('Carbon',.824,2.063,.946,.145,.056)

    def rose(self):
        self.two_seater(True)
        for s in sides:
            for x in [.51,.76]:
                self.loop(s,x,.681,.084)
            self.pipe('Sills','Accent',[(s*.99,.16,-.9),(s*.971,.163,-.12),(s*1.016,.20,.86)],.023)
        self.strut('Lip support','Accent',.646,[(1.914,.809),(2.017,.917),
                    (2.142,.942),(2.118,.802)],.06)
        self.blade('Accent',.865,1.971,.946,.218,.043)
        self.bonnet('Porcelain',.048,.158)

    def ember(self):
        self.roof([(-.912,.795,.766,'Glass'),(-.755,.894,.73,'Glass'),(-.215,1.255,.653,'Glass'),
                   (-.119,1.287,.658,'Paint'),(.52,1.30,.694,'Paint'),(.643,1.293,.697,'Paint'),
                   (.815,1.279,.703,'Paint'),(.923,1.255,.708,'Paint'),(1.542,.884,.74,'Glass'),
                   (1.687,.844,.75,'Paint')],.815)
        self.bonnet('Black',.026,.221)
        self.bonnet('Accent',.256,.025)
        self.arch('Paint',.461)
        for i in range(5):
            z = .956+i*.11
            self.grid('Rear louvres','Carbon',[[(x,1.264-(z-.923)*.599-.031*x*x+v*.04,z+v)
                             for v in [0,.083]] for x in np.linspace(-.592,.592,16)])
        for s in sides:
            for i in range(3):
                x=.425+.162*i
                self.lamp(s,[(x,.57),(x+.068,.752)],.028)
            self.prism('Ducktail','Black',[(0,.837,2.11),(0,1.01,2.245),(.972*s,1.033,2.129),
                     (.971*s,.816,1.996)],(0,0,.033))
            self.pipe('Ducktail','Accent',[(0,1.01,2.268),(.972*s,1.033,2.152)],.009)
        self.skirt('Black')

    def nova(self):
        self.roof([(-1.074,.79,.75,'Glass'),(-.868,.876,.64,'Glass'),(-.44,1.045,.506,'Glass'),
                   (-.169,1.108,.454,'Glass'),(.077,1.135,.44,'Glass'),(.426,1.128,.446,'Carbon'),
                   (.769,1.05,.489,'Paint'),(1.32,.906,.588,'Paint'),(1.715,.868,.668,'Paint')],.426)
        self.bonnet('Accent',.061,.044)
        self.strut('Spine','Paint',0,[(.05,1.102),(.361,1.296),(.6,1.34),(1.947,1.247),
                       (2.054,.84),(1.044,.826),(.55,.985)],.027)
        self.strut('Spine','Accent',.029,[(.4,1.264),(.606,1.311),(1.909,1.228),(.612,1.274)],.004)
        self.blade('Black',1.186,1.859,1.06,.261,.115)
        self.strut('Flying buttresses','Paint',.91,[(.984,.871),(1.885,1.314),
                    (2.175,1.376),(2.115,1.023),(1.992,.85)],.064)
        self.strut('Flying buttresses','Accent',.975,[(1.197,.939),(1.905,1.264),
                    (2.111,1.296),(1.911,1.211)],.009)
        for s in sides:
            self.lamp(s,[(0,.756),(.62,.752),(.873,.707),(.684,.627),(.566,.624)],.012)
        self.skirt('Accent')

    def tide(self):
        self.roof([(-1.05,.802,.755,'Glass'),(-.871,.907,.729,'Glass'),(-.34,1.342,.666,'Glass'),
            (-.212,1.395,.66,'Porcelain'),(.069,1.424,.664,'Porcelain'),(.508,1.437,.681,'Porcelain'),
            (.613,1.435,.684,'Porcelain'),(1.342,1.41,.711,'Porcelain'),(1.563,1.396,.712,'Porcelain'),
            (1.712,1.365,.731,'Porcelain'),(1.987,1.063,.768,'Glass'),(2.036,.996,.779,'Paint'),
            (2.117,.85,.805,'Paint')],1.342)
        self.blade('Black',1.444,1.669,.917,.242,.006)
        self.strut('Hatch spoiler','Accent',.812,[(1.346,1.26),(1.668,1.526),(1.987,1.582),
                    (1.944,1.418),(1.773,1.173)],.039)
        self.strut('Hatch spoiler','Carbon',.419,[(1.55,1.362),(1.731,1.477),
                    (1.828,1.487),(1.773,1.333)],.043)
        self.arch('Black',.467)
        self.skirt('Accent')
        self.bonnet('Porcelain',.137,.197)
        for s in sides:
            self.lamp(s,[(.34,.609),(.742,.626),(.846,.716),(.817,.774),(.43,.767)],.018)
            self.pipe('Hatch spoiler','Brake',[(.758*s,1.006,2.08),(.716*s,1.246,1.888)],.015)
            for i in range(3):
                z=-.681+i*.277
                rows = []
                for u in np.linspace(0,1,21):
                    y = .2+.46*u
                    edge = z+.31*u
                    rows.append([(s*(self.flank(y,t)+.006),y,t)
                        for t in np.linspace(edge,edge+.114+.026*u,5)])
                self.grid('Flank flash','Accent' if i==0 else 'Porcelain',rows)

    def onyx(self):
        self.roof([(-1.034,.8,.756,'Glass'),(-.686,.941,.671,'Glass'),(-.15,1.224,.588,'Glass'),
            (.022,1.261,.581,'Carbon'),(.412,1.27,.593,'Carbon'),(.634,1.242,.614,'Carbon'),
            (1.033,1.138,.677,'Glass'),(1.752,.864,.749,'Glass')],1.033,'Accent')
        self.arch('Carbon',.489)
        self.blade('Black',1.303,1.818,1.092,.315,.048)
        self.blade('Accent',1.429,2.018,1.092,.156,.047)
        self.strut('Aero mounts','Carbon',.44,[(1.566,.841),(1.699,1.337),(2.031,1.351),
                    (2.133,.837)],.051)
        self.strut('Endplates','Accent',1.069,[(1.591,1.145),(1.804,1.421),
                    (2.236,1.634),(2.245,1.252)],.027)
        self.bonnet('Accent',.01,.21)
        self.skirt('Accent')
        for s in sides:
            for i in range(5):
                x=.362+i*.103
                self.lamp(s,[(x,.632),(x+.097,.756)],.013)
            for x in [.185,.347,.719,.891]:
                self.prism('Diffuser','Accent',[(s*x,y,z-.11*x**3) for y,z in
                        [(.084,2.04),(.228,2.212),(.178,2.36),(.084,2.364)]],(s*.015,0,0))


if __name__ == '__main__':
    selection = [name for name in palette if name in sys.argv]
    for name in selection or palette:
        if 'studio' in sys.argv:
            runpy.run_path(str(tools/'build_car_blend.py'), init_globals={'edition':name})
            stem = tools.parent/'models'/('Storm'+name.title())
            stem.with_name('Storm'+name.upper()+'.blend').replace(stem.with_suffix('.blend'))
            if 'proof' in sys.argv:
                proof = Path('/private/tmp')/('Storm'+name.upper()+'-proof.jpg')
                stem.with_suffix('.jpg').write_bytes(proof.read_bytes())
        else:
            car = Coachwork(name)
            getattr(car,name)()
            car.export()
