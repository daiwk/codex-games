"""Render InkWanderer's original score and foley. Needs NumPy, SciPy and FFmpeg with libvorbis."""
import os
import subprocess
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, sosfilt

OUT = Path(__file__).resolve().parents[1] / 'assets' / 'sound'
RATE = 32000
rng = np.random.default_rng(1017)
tau = 2 * np.pi


def time(seconds):
    return np.arange(round(seconds * RATE)) / RATE


def env(t, rise, decay):
    return -np.expm1(-t / rise) * np.exp(-t / decay)


def osc(f):
    return np.sin(np.cumsum(f) * (tau / RATE))


def noise(t, lo, hi):
    filt = butter(2, [lo, hi], 'bandpass', fs=RATE, output='sos')
    x = sosfilt(filt, rng.normal(size=len(t)))
    return x / max(1e-8, x.std())


def insert(track, start, x):
    a = round(start * RATE) % len(track)
    n = min(len(track) - a, len(x))
    track[a:a+n] += x[:n]
    if n < len(x):
        track[:len(x)-n] += x[n:]


def add_room(x, decay):
    # Diffuse reflections through the grove. Fold the reverb tail across the loop point.
    t = time(1.2 * decay)
    ir = noise(t, 160, 5200) * env(t, .048, decay / 6)
    ir[t < .032] = 0
    ir *= .55 / np.linalg.norm(ir)
    for delay, amp in [(.057, .20), (.12, -.115), (.247, .12)]:
        ir[round(RATE * delay * rng.uniform(.92, 1.08))] += amp
    wet = fftconvolve(x, ir)
    wet[:len(wet)-len(x)] += wet[len(x):]
    return wet[:len(x)]


def hz(midi):
    return 440 * 2 ** ((midi - 69) / 12)


def qin(midi, slide=0):
    # Stiff string, pluck comb filter, finger pressure and a sliding left hand.
    t = time(3.4)
    glide = slide * np.interp(t, [0, .16, .35, .54], [0, .02, .90, 1])
    glide += np.sin(29*t) * .062 * np.minimum(1, 3*t)
    f = hz(midi + glide) * (1 + .024 * np.exp(-t/.019))
    x = noise(t, 700, 5900) * env(t, .001, .012) * .23
    pluck = rng.uniform(.105, .20)
    for i in range(1, min(18, int(11800 / f[0]))):
        weight = np.sin(i * np.pi * pluck) / i**1.19
        x += weight * osc(f * i * np.sqrt(1 + .000065*i**2)) * env(t, .002, .80 / i**.58)
    return x


def flute(notes):
    # Legato slurs, portamento, delayed vibrato and air noise in the attack.
    t = time(sum(span for _, span in notes))
    keys, pitches, strength = [], [], []
    a = 0.
    for i, (midi, span) in enumerate(notes):
        keys += [a, a + .068, a + span - .044]
        pitches += [midi - (.8 if i == 0 else .12), midi + .09, midi - .05]
        strength += [.80, 1, .88]
        a += span
    f = hz(np.interp(t, keys, pitches) + .11*np.sin(31*t) * np.minimum(t*1.4, 1))
    f *= 1 + noise(t, 2, 20) * .0016
    amp = np.interp(t, keys, strength) * np.minimum(np.clip(t/.19, 0, 1), np.clip((a-t)/.34, 0, 1))
    y = osc(f) + .19*osc(f*2) + .115*osc(f*3) + .04*osc(f*4)
    return amp * (y + noise(t, 1000, 5100) * (.055 + .16*np.exp(-t/.22)))


def drum(f):
    t = time(1.4)
    tone = f * (1 + np.exp(-t/.025) * .72 + np.exp(-t/.21) * .13)
    return (osc(tone) * env(t, .002, .205)
            + .51 * osc(tone*1.59) * env(t, .001, .109)
            + .36 * osc(tone*2.14) * env(t, .002, .076)
            + .27 * noise(t, 120, 790) * env(t, .0005, .064)
            + .125 * noise(t, 700, 4900) * env(t, .0003, .009))


def score():
    beat = 60/72
    t = time(64 * beat)
    bed = np.empty((len(t), 2))
    music = np.zeros_like(bed)
    for c in range(2):
        # The winds swell independently in the two channels.
        wind = (.021*noise(t, 150, 420) + .008*noise(t, 840, 2600) + .003*noise(t, 3600, 7400))
        bed[:, c] = wind * (.77 + .23*np.sin(t*.61+c) + .24*np.sin(t*1.27+c))
        for _ in range(110):
            u = time(1.6)
            rustle = noise(u, 2500, 9000) * env(u, .067, .23)
            insert(bed[:, c], rng.uniform(0, t[-1]), rustle*rng.uniform(.004, .019))
        # Overlap the wind across the seam.
        n = RATE//3
        bed[:n, c] += np.linspace(1, 0, n) * (bed[-n:, c] - bed[:n, c])
        bed[-n:, c] *= np.linspace(1, 0, n)
        bed[:n, c] *= np.linspace(0, 1, n)

    def note(when, x, level, pan=0):
        insert(music, when*beat, level * x[:, None] * np.array([1-pan, 1+pan]))

    # Four exchanges in D pentatonic, answered by two breath-length xiao phrases.
    phrases = (
        [(0, 38), (.72, 57), (1, 62), (2.5, 64, -2), (3.75, 57), (4, 50),
         (5.52, 54, 3), (7, 45), (8, 38), (10, 57), (13.5, 50), (15, 45)],
        [(0, 47), (.5, 54), (1, 59, 3), (2.75, 66), (3, 64, -2), (5, 57),
         (6, 54), (6.5, 52, -2), (8, 45), (9.5, 59), (10, 57), (12, 38), (15, 50)],
        [(0, 38), (.5, 50), (.68, 57), (1.25, 66), (2, 69, -3), (3.5, 64),
         (4, 62), (4.75, 59), (5, 54, 3), (7, 45), (8, 47), (11, 54), (13, 45)],
        [(0, 50), (.75, 57), (1.5, 64), (2.5, 66, -2), (4, 62), (5.5, 57),
         (6, 54, -2), (7.75, 45), (8, 38), (10.5, 50), (11, 54, 3), (12.5, 50)],
    )
    for j, phrase in enumerate(phrases):
        for b, midi, *slide in phrase:
            note(16*j+b+rng.uniform(.005, .037), qin(midi, *slide),
                 rng.uniform(.26, .42), rng.uniform(-.27, -.04))
        for b, strength in [(0, 1), (3.5, .43), (4, .72), (8, .89), (10, .4), (11.7, .31), (12, .72)]:
            if j == 3 and b > 8:
                break
            note(16*j+b, drum(72 if strength > .6 else 97), .23 * strength)
    note(7.45, flute([(74, 1.15), (76, .35), (78, 1.4), (76, .51), (74, 1.6)]), .079, .26)
    note(24.1, flute([(69, .7), (71, .33), (74, 1.7), (69, 1.3)]), .072, .18)
    note(38.5, flute([(78, 1.4), (81, .5), (78, .75), (76, .41), (74, 2.02)]), .081, .27)
    note(55.9, flute([(71, 1.1), (69, .66), (66, .51), (62, 2.21)]), .078, .18)
    for c in range(2):
        bed[:, c] += music[:, c] + add_room(music.mean(axis=1), 3.45)
    return bed


def brush(dur, center, pitch):
    t = time(dur)
    u = t / dur
    width = np.where(u < center, .12, .245)
    amp = np.exp(-((u-center)/width)**2) * np.minimum(t / .006, 1)
    amp *= np.minimum((dur-t)/.043, 1)
    hiss = noise(t, 370, 1750) * .37 + noise(t, 2400, 8200) * .29
    rush = noise(t, 95, 330) + hiss * (.5 + u*2)
    whistle = osc(pitch * (1.5-u)) + .28 * osc(pitch * 2.51 * (1.5-u))
    return (rush + .44 * whistle) * amp


def ring(t, base):
    s = np.zeros_like(t)
    for ratio, weight in [(1, 1), (1.007, .62), (1.546, .63), (2.378, .38), (3.46, .34), (5.81, .16)]:
        s += osc(base * ratio * (1 + .028*np.exp(-t/.016))) * weight * env(t, .0006, .43/ratio)
    return s


def impact(f, metallic):
    t = time(1.15)
    snap = noise(t, 650, 10500) * env(t, .0003, .028)
    snap += noise(t, 280, 2200) * env(t, .0009, .047) * 1.12
    snap += noise(t, 110, 540) * env(t, .0037, .079) * .84
    snap += ring(t, 1210 + f) * metallic
    insert(snap, 0, 1.92 * drum(f)[:len(t)])
    for delay in [.012, .037, .054, .079]:
        insert(snap, delay, noise(t, 1300, 9600) * env(t, .0004, .013) * .44)
    return np.tanh(.53 * snap)


def sounds():
    for name, length, center, pitch, peak in [
        ('cut1', .31, .27, 610, -10), ('cut2', .34, .21, 830, -10),
        ('cut3', .46, .28, 380, -8), ('enemy', .41, .38, 315, -12),
        ('evade', .43, .29, 155, -11),
    ]:
        x = brush(length, center, pitch)
        if name.startswith('cut'):
            insert(x, length*center, .62 * ring(time(length*.69), pitch*1.9))
        yield name, x, peak
    yield 'hit', impact(117, .59), -8
    yield 'hurt', impact(84, .11), -8
    yield 'heavy', impact(72, .94), -7
    x = np.zeros_like(time(1.6))
    insert(x, 0, ring(time(1.5), 882))
    insert(x, .015, brush(.62, .46, 555))
    insert(x, .28, 1.6 * drum(65)[:RATE])
    insert(x, .40, .53 * brush(.68, .30, 900))
    yield 'skill', x, -8
    x = brush(.91, .14, 120)
    insert(x, 0, 2*drum(62)[:len(x)])
    yield 'death', x, -12
    t = time(.166)
    x = noise(t, 125, 380) * env(t, .002, .021) + .38*noise(t, 900, 6100) * env(t, .006, .031)
    yield 'step', x, -22
    yield 'select', qin(69)[:int(RATE*.7)], -14
    for name, notes in [('win', [50, 57, 62, 66, 74]), ('lose', [45, 42, 38])]:
        x = np.zeros_like(time(3.2))
        for i, note in enumerate(notes):
            insert(x, i*.139, qin(note)[:int(RATE*2.6)])
        x += add_room(x, 2.1)
        yield name, x, -11


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    for name, source, peak_db in sounds():
        source[-320:] *= np.linspace(1, 0, 320)
        source *= 10**(peak_db/20) / np.abs(source).max()
        wavfile.write(OUT/f'{name}.wav', RATE, (source*32767).astype('<i2'))
    track = score()
    track *= .25 / np.abs(track).max()
    subprocess.run([os.getenv('FFMPEG', 'ffmpeg'), '-hide_banner', '-loglevel', 'error',
                    '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '2', '-i', 'pipe:0',
                    '-c:a', 'libvorbis', '-q:a', '3', '-bitexact', str(OUT/'grove.ogg')],
                   check=True, input=track.astype('<f4').tobytes())
