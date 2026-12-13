"""Bake linear masks for the ink shader. Requires numpy, Pillow and scipy.
R: pigment mass   G: capillary bloom   B: wetting order from brush contact.
No game or import steps depend on this script.
"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

OUT = Path(__file__).resolve().parents[1] / "assets/splash"
OUT.mkdir(exist_ok=True)
rng = np.random.default_rng(1539)
rnd = rng.uniform
pi = np.pi


def grid(n):
    side = np.linspace(-1, 1, n, dtype='f')
    x, y = np.meshgrid(side, side)
    return x, y, np.zeros_like(x)


def field(x, y, freq):
    """One octave of paper or bristle grain."""
    fx, fy = np.broadcast_to(freq, (2,))
    data = rng.normal(size=(int(fy * 2) + 5, int(fx * 2) + 5)).astype('f')
    return map_coordinates(data, [fy * (y + 1), fx * (x + 1)], order=1, mode='wrap')


def noise(x, y):
    return sum(weight * field(x, y, freq) for freq, weight in
               [(14, .5), (41, .36), (97, .31), (187, .21), (374, .15)])


def spot(layer, x, y, radius, heading, width, density):
    """Oriented droplet. Work on a bounding region to keep regeneration fast."""
    p = layer.shape[0] * .5
    r = max(width, radius)
    x0, y0 = int(max(0, (x+1-r)*p)), int(max(0, (y+1-r)*p))
    x1, y1 = int((x+1+r)*p+1), int((y+1+r)*p+1)
    if x1 <= x0 or y1 <= y0:
        return
    part = layer[y0:y1, x0:x1]
    v, u = np.indices(part.shape)
    u, v = (u+x0)/p-1-x, (v+y0)/p-1-y
    c, s = np.cos(heading), np.sin(heading)
    d = ((u*c + v*s) / radius)**2 + ((u*s - v*c) / width)**2
    np.maximum(part, density*np.clip(2.5 - d*2, 0, 1), out=part)


def save(name, layer, bleed, order, fringe):
    grain = rng.standard_normal(layer.shape, dtype='f')
    n = layer.shape[0]
    wet = gaussian_filter(layer, n * bleed)
    halo = gaussian_filter(layer, n * bleed * 2.9)
    wash = (wet * .92 + halo * .55) * (1.0 + grain * .04 + fringe * .14)
    channels = np.stack((layer, wash, order), axis=-1)
    Image.fromarray((np.clip(channels, 0, 1) * 255 + .5).astype('uint8')).save(OUT / (name + '.png'))


def circle():
    x, y, ink = grid(1024)
    a = np.arctan2(y, x)
    t = a / (2*pi) + .5
    r = np.hypot(x, y)
    grain = noise(x, y)
    # The brush spirals slightly outwards, lifting after its second push.
    path = r - .713 - .034*np.cos(a * 3) - .017*np.sin(a * 5) - .102*t + .006*grain
    width = .077 + .046*np.cos(10*t-.9) + .017*np.sin(39*t) + .009*np.sin(69*t)
    width *= np.clip(1.7-1.45*t, .05, 1)
    # Each tuft snakes along a separate path through the stroke. The high
    # frequency radial term splits it into intermittent dry bristle traces.
    groove = field(t, path, (14, 230))
    drag = field(t, path, (7, 65))
    for offset, size, power in [(0, 1, 1), (-.84, .51, .67), (.9, .36, .73),
                                (1.86, .17, .6), (-1.67, .15, .78), (-2.26, .074, .67)]:
        radius = width * size
        u = path - offset * (.55*width + .026) + .023*np.sin(a*3+offset)
        bristles = np.abs(u / radius) + .32*groove + .21*drag + .18*grain
        load = .37 + .76*np.sqrt(1-t) + .09*drag - .13*grain
        stroke = np.clip(2.7*(1-bristles), 0, 1) * np.clip(load, 0, 1)
        np.maximum(ink, stroke*power, out=ink)
    # Round the starting dab and taper the release across the angular wrap.
    ink *= np.clip((1-t)/.073 + .09*grain, 0, 1) * np.clip(t/.039+.07*grain, 0, 1)
    for _ in range(57):
        h = rnd(.012, .29) - pi
        d = rnd(.624, .813)
        rd = rnd(.012, .057)
        spot(ink, d*np.cos(h), d*np.sin(h), rd*rnd(1, 2.4), h+pi*.5, rd, rnd(.62, 1.05))
    for _ in range(498):
        h = rnd(-pi, pi)
        d = rnd(.54, .933)
        rd = rnd(.0017, .014) * rnd(.38, 1)
        spot(ink, d*np.cos(h), d*np.sin(h), rd*rnd(1, 4), h+pi*.5+rnd(-.45, .45),
             rd, rnd(.34, .97))
    yy, xx = np.indices(ink.shape, dtype='f')
    ink = map_coordinates(ink, [yy + 2.3*grain, xx + 1.9*noise(x,y)], order=1)
    ink *= np.clip((.978-r)*23,0,1)
    t[(x<-.52)&(y>0)&(y<.136)] = np.minimum(t[(x<-.52)&(y>0)&(y<.136)], .006)
    order = np.clip(t + grain * .004 - path * .06, 0, 1)
    save("circle", ink, .0044, order, grain)


def blot():
    x, y, ink = grid(384)
    grain = noise(x, y)
    for _ in range(50):
        h, d = rnd(-pi, pi), rnd(.035, .31)
        r = rnd(.034, .137)
        spot(ink, d*np.cos(h)-.15, .8*d*np.sin(h), r*rnd(1, 1.62), h, r, rnd(.65, 1))
    for _ in range(96):
        h = rnd(-pi, pi)
        d = rnd(.19, .75)
        r = rnd(.0045, .072) * (1.2-d)
        spot(ink, d*np.cos(h)-.1, d*np.sin(h), r*rnd(1, 3.8), h, r, rnd(.47, 1))
    for _ in range(37):
        h = rnd(-.93, .93)
        d = rnd(.13, .72)
        spot(ink, d*np.cos(h)-.08, d*np.sin(h), rnd(.032,.28), h, rnd(.003,.017), rnd(.6, 1))
    yy, xx = np.indices(ink.shape, dtype='f')
    ink = map_coordinates(ink, [yy + 2.48*grain, xx + 2.69*noise(x, y)], order=1)
    order = np.hypot(x+.13, y) + grain * .025
    save('blot', ink*(1+grain*.12), .011, order, grain)


def spray():
    x, y, ink = grid(384)
    # Near contact a nearly solid mass breaks into a fan of dry brush tips.
    for _ in range(77):
        d, h = rnd(.096, .85), np.clip(rng.normal()*.35, -.96, .96)
        mid = d + rnd(-.18, .11)
        spot(ink, mid*np.cos(h)-.68, mid*np.sin(h), d*.86, h, rnd(.005,.044), rnd(.4, 1))
    for _ in range(138):
        d, h = rnd(.1, 1.51), np.clip(rng.normal()*.38, -.82, .82)
        if abs(d*np.sin(h)) < .85:
            r = rnd(.006,.025)
            spot(ink, d*np.cos(h)-.68, d*np.sin(h), r*rnd(1.1, 4.4), h, r, rnd(.45, 1))
    grain = noise(x, y)
    yy, xx = np.indices(ink.shape, dtype='f')
    ink = map_coordinates(ink, [yy + 1.88*grain, xx + 2.32*grain], order=1)
    ink *= np.clip((.978-np.maximum(abs(x),abs(y)))*9,0,1)
    save('spray', ink*(1+grain*.17), .007, np.hypot(x+.68,y)*.58, grain)


if __name__ == "__main__":
    circle()
    blot()
    spray()
