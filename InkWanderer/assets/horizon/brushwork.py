"""Rebuild the four original monochrome inks, in metres, with numpy and OpenCV."""
from pathlib import Path
from math import sin, cos, radians
import random
import numpy as np
import cv2

OUT = Path(__file__).parent
S = 64
W, H = 64 * S, 10 * S
rand = random.Random(412).uniform
twig = random.Random(151).uniform
stream = np.random.default_rng(477)
clip = lambda a: np.clip(a, 0., 1.)
def grain(w, h):
    small = stream.standard_normal((int(h), int(w)), dtype=np.float32)
    return cv2.resize(small, (W, H), interpolation=cv2.INTER_CUBIC)

jag = .16*grain(100, 6) + .074*grain(237, 31) + .036*grain(671, 62) + .015*grain(1994, 245)
wash = .56*grain(188, 21) + .32*grain(612, 46) + .24*grain(1270, 146)
vellum = .5*grain(97, 42) + .27*grain(512, 162) + .13*grain(2081, 467) + .16*grain(W, H)
fissure = .52*grain(415, 11) + .28*grain(945, 26) + .2*grain(2710, 111)
def xy(pt):
    return (round(W/2+pt[0]*S), round(H-pt[1]*S))

def mark(a,b,r,d):
    cv2.line(canvas, xy(a), xy(b), float(d), max(1,round(r*S)))

def solid(points,d):
    cv2.fillPoly(canvas, [np.array([xy(pt) for pt in points],np.int32)], float(d))

def pine(x,y,h,d,lean=0):
    # Weathered joints and irregular, flattened needle pads.
    t = [(x,y)]
    side = rand(-.19,.19)
    for fraction, offset in ((.27,.39),(.38,.79),(.44,.88),(.69,1.),(.78,.67),(.95,.88)):
        p = (x + h*(offset*lean+rand(-.092,.092)+fraction*side), y+fraction*h)
        mark(t[-1], p, h*(1.34-fraction)*.041, d)
        if h>1:
            for n in range(13):
                a = twig(.05,.97)
                xx = t[-1][0]+(p[0]-t[-1][0])*a
                yy = t[-1][1]+(p[1]-t[-1][1])*a
                mark((xx,yy),(xx+twig(-.024,.024)*h, yy+twig(-.015,.015)*h),.012,d*.89)
            if twig(.0,1.)<.7:
                prev = p
                for _ in range(4):
                    tip = prev[0]+twig(-.101,.051)*h,prev[1]+twig(.014,.066)*h
                    mark(prev,tip,.013,d)
                    mark(tip,(tip[0]-.041*h,tip[1]+.052*h),.009,d)
                    prev = tip
        t.append(p)
    for j in range(4,11):
        ratio = j/11.
        base = t[round(6*ratio)]
        spread = h*(1.26 - ratio)*rand(.35,.71)*(1 if j%2 else -1)
        if j==10: spread = .036*h
        peak = base[0]+spread,base[1]+h*rand(.025,.1)
        elbow = base[0]+spread*.71,base[1]+h*rand(-.08,.061)
        mark(base, elbow, h*.013,d)
        mark(elbow,peak,h*.011,d)
        for k in range(10):
            m = rand(-.186,.186)*h
            n = rand(.023,.122)*h-abs(m)*.24
            r = h*rand(.03,.095)
            a,b = peak[0]+m,peak[1]+n
            ink = rand(.63,1.)*d
            if k<6:
                mark(elbow,(a,b),h*.008,ink)
            if h>.67:
                for _ in range(9):
                    theta = radians(rand(-168.,-9.))
                    mark((a,b),(a+r*cos(theta),b-r*sin(theta)*.77),.007,ink)
            cv2.ellipse(canvas, xy((a,b)),(round(r*S*.76),round(r*S*.34)),rand(-12,12),0,360,ink,-1)

def pagoda(x,y,h,d,count):
    level = h/(count+.55)
    w = level*(1.55 if count>2 else .65)
    for i in range(count):
        a = w*(1.-.066*i)
        top = y+level*.61
        for off in [-.65,-.36,0.,.36,.65]:
            mark((x+off*a,y),(x+off*a,top),.037*level,d)
        if count>1:
            solid([(x-a*.51,y),(x+a*.51,y),(x+a*.51,top),(x-a*.51,top)],d*.50)
        for f in [0.,.07,.19]:
            mark((x-a*.83,y+level*f),(x+a*.83,y+level*f),level*.045,d)
        if count==1:
            for k in range(-9,10):
                mark((x+k*a*.086,y),(x+k*a*.086,y+level*.19),level*.011,d)
            for k in range(-2,3):
                mark((x+k*a*.325,top),(x+k*a*.325,top-level*.11),level*.091,d)
            mark((x-.81*a,top-level*.069),(x+.81*a,top-level*.069),level*.029,d)
        if count>1:
            for k in range(-8,9,2):
                mark((x+k*a*.1,y),(x+k*a*.1,y+level*.24),level*.043,d)
            mark((x-a*.83,y+level*.22),(x+a*.83,y+level*.22),level*.038,d)
        for sign in [-1,1]:
            def roof(xx,yy):
                return x+sign*xx*a,top+yy*level
            solid([roof(0,.36),roof(.56,.22),roof(.91,.17),roof(1.21,.31),roof(1.,.09),
                   roof(.71,0),roof(.19,-.021),roof(0,0)],d)
            mark(roof(1.03,.15),roof(1.26,.36),level*.052,d)
            mark(roof(.35,.32),roof(.48,.43),level*.061,d)
            if i==count-1:
                solid([roof(0,.81),roof(.44,.34),roof(1.,.12),roof(0,0)],d)
        y += level*.92
    finial = level if count>1 else level*.39
    mark((x,y), (x,y+.94*finial), .056*finial,d)
    for f in [.37,.51,.62]:
        mark((x-.09*finial,y+level*.17+finial*f),(x+.09*finial,y+level*.17+finial*f),finial*.067,d)

def cliff(x, h, width, d, isle=False):
    # Undercut the summit below a light face and split the dark side into
    # long irregular vertical dry strokes, then break them up with cloud.
    left,right = max(0,round(W/2+(x-width*1.7)*S)),min(W,round(W/2+(x+width*1.7)*S))
    region = np.s_[:,left:right]
    y = np.arange(H,0,-1,dtype=np.float32)[:,None]/S
    f = jag[region]
    n = vellum[region]
    m = wash[region]
    scale = min(1.,width*.6,h*.53)
    yy = y + scale*(.36*f+.08*n)
    u = (np.arange(left,right,dtype=np.float32)[None,:]-W/2)/S-x
    u = u+scale*(f*.58+n*.034)+(yy-h)*rand(-.29,.29)
    s = u/width
    side = rand(.44,1.16)
    left_profile = [(-1.14,0.),(-.61,.19),(-.53,.28),(-.49,.44),(-.36,.53),(-.31,.75),(-.21,.86),(-.18,.936),(0.,1.)]
    right_profile = [(.12,.95),(.17,.748),(.245,.69),(.31,.31),(.42,.27),(.61,.066),(1.,0.)]
    xx = [v*side for v,_ in left_profile]+[v*rand(.914,1.07) for v,_ in right_profile]
    profile = np.interp(s,xx,[v for _,v in left_profile+right_profile])
    rim = h*profile-yy
    mask = clip(rim*S*.62)
    stripe = fissure[region]
    dark = clip(.38+(s+.044+stripe*.064+n*.035)*13.)
    plane = .41+dark*.41+.15*m+.21*stripe+.087*n
    dry = clip((stripe+m*.37+n*.43-.24)*4.)
    edge = clip(1.-rim*(9.+3.*stripe))
    density = d*(plane+.23*dry+.24*edge)
    veil = clip((1.-y/h)*.33-.19*m)
    if not isle:
        veil = veil+clip(1.-(y+n*.18+.12*m)/(h*.59))*.83
    density *= 1.-clip(veil)*.84
    canvas[region] += mask*(density-canvas[region])
    if not isle:
        for j in range(int(width*rand(5,14))):
            a = rand(-.43,.21)
            b = np.interp(a,xx,[v for _,v in left_profile+right_profile])
            tree_h = min(.25,h*.047)*rand(.36,1.1)
            w = tree_h*rand(.13,.53)
            top = (x+a*width,h*b+tree_h*.53)
            color = rand(.28,.76)*d
            px,py = xy((top[0],top[1]-tree_h*1.64))
            if 0<px<W and 0<py<H and canvas[py,px]>.23:
                solid([(top[0]-w,top[1]-tree_h*1.7),top,(top[0]+w,top[1]-tree_h*1.7)],color)

for layer, shapes in enumerate([
    [(-25,6,8),(-18,4.,8),(-13,6.8,5),(-7,4,5),(-5,3.1,4),(-1,2.8,4),(2,2.1,5),
     (6,3.7,4),(8.7,5.7,4),(13,6.9,5),(17,3.6,6),(25,5.4,8)],
    [(-20,4.1,6),(-14,6,4),(-10,4.8,4),(-8,2.8,3),(-4.8,1.62,3),
     (.6,.8,2),(7,2.7,4),(10,5.1,4.6),(14,4.,6),(19,6.1,6)],
    [(-21,4,6),(-16,5,4),(-10.8,5.2,3.7),(-8.7,2.27,3),(-5.4,1.46,2.6),
     (4.4,.89,2.9),(8.7,2.1,4),(11.5,3.89,4.3),(16,5,5),(20,3,4)],
    [(-18.,1.8,4.),(-15,2.,4),(-11.5,1.2,3),(-9.,.72,2.),(-7.8,.44,1.8),
     (7.1,.41,2.8),(10,.89,4),(13.7,1.7,4),(18.5,1.,6)],
]):
    canvas = np.zeros_like(jag)
    for x,h,w in shapes:
        for j in range(3):
            cliff(x+rand(-.35,.35)*w, h*rand(.48,.91), w*rand(.41,.86),rand(.36,.87),layer==3)
        cliff(x,h,w,rand(.72,1.),layer==3)
    if layer==2:
        pagoda(-5.4,1.25,2.13,.99,5)
        pine(-5.02,.72,.61,.81,.24)
        pine(-5.93,.71,.78,.81,-.13)
        pine(-5.81,.88,.47,.89,-.12)
        for x,h,w in shapes:
            if abs(x)>7:
                for i in range(5):
                    pine(x+rand(-w*.31,w*.28),h*rand(.42,.72),rand(.45,.9),rand(.64,.96),rand(-.28,.34))
    if layer==3:
        for x,h,w in shapes:
            for j in range(12):
                cliff(x+w*rand(-.71,.71),h*rand(.066,.41),w*rand(.06,.49),rand(.68,1.),True)
            for i in range(6):
                pine(x+rand(-.55,.55)*w,h*.16,rand(.3,.82)*h,rand(.74,.94),rand(-.31,.37))
        pine(-9.2,.6,2.87,.93,.61)
        pine(-10.3,.44,2.13,.91,-.12)
        pine(-7.5,.24,.56,.95,.68)
        pine(9.43,.36,1.95,.89,-.42)
        pine(9.1,.4,2.1,.89,.31)
        pine(7.79,.26,1.29,.91,-.16)
        pagoda(6.46,.26,1.46,.96,1)
        for x in [-14.,-9.,9.,15.]:
            for j in range(42):
                a = x+rand(-4.8,4.8)
                cliff(a,rand(.02,.12),rand(.15,.88),rand(.33,.95),True)
    canvas = clip(canvas*(1+.15*vellum+.08*wash))
    bleed = cv2.GaussianBlur(canvas,(13,13),2.76)
    canvas = .84*canvas + .16*bleed
    cv2.imwrite(str(OUT/('ridge%d.png'%layer)),(clip(canvas)*255).astype(np.uint8))
