"""Início, "Bolsa em movimento": como nasce um candle. O preço (esfera) sai da ABERTURA, marca MÍNIMA e MÁXIMA e para no
FECHAMENTO; o corpo cresce entre abertura e preço (verde acima, vermelho abaixo) e o pavio guarda os extremos.
Três candles por ciclo com variação total zero: a fileira se repete e não sugere tendência. Valores ilustrativos."""
from holo import *

S = start(168)
if not PREVIEW:
    S.render.resolution_x, S.render.resolution_y = 1080, 1008
else:
    S.render.resolution_x, S.render.resolution_y = 480, 448
stage()
X, DX, Z0, K = 0.35, 1.25, 1.35, 1.36
#        abertura, 1º extremo, 2º extremo, fechamento
DATA = [(0.0, -0.45, 1.5, 1.1), (1.1, 1.48, 0.14, 0.52), (0.52, 0.9, -0.42, 0.0)]
Z = lambda p: Z0 + K * p
cam = camera((1.9, -8.4, 3.7), (0.72, 0, 1.72), lens=51)
MAT = {True: holo_metal(M_GREEN, GOOD, 0.2, 9, world=True), False: holo_metal(M_RED, BAD, 0.2, 9, world=True)}
EDGE = {True: glow(GOOD, 4), False: glow(BAD, 4)}
WICK = {True: metal("Wg", M_SILVER, rough=0.2, emission=GOOD, strength=0.5), False: metal("Wr", M_SILVER, rough=0.2, emission=BAD, strength=0.5)}
R = 0.4


class Candle:
    def __init__(self):
        self.e = empty()
        self.body = slab(ngon(6, R, math.pi / 6), 0, 1, MAT[True], self.e, 0)
        self.wick = slab(ngon(16, 0.05), 0, 1, WICK[True], self.e, 0)
        self.rims = [line(ngon(6, R, math.pi / 6), 0, 0.014, EDGE[True], self.e) for _ in range(2)]
        self.vert = [curve("v", [(*p, 0), (*p, 1)], 0.007, EDGE[True], parent=self.e) for p in ngon(6, R, math.pi / 6)]
        self.pad = line(ngon(6, 0.5, math.pi / 6), 0.0, 0.011, glow(ACCENT, 2), self.e)

    def set(self, x, o, lo, hi, c, show=1.0):
        up = c >= o
        self.e.location = (x, 0, 0)
        a, b = Z(min(o, c)), Z(max(o, c))
        h = max(b - a, 0.012)
        for ob, m in [(self.body, MAT[up]), (self.wick, WICK[up])] + [(r, EDGE[up]) for r in self.rims + self.vert]:
            ob.data.materials[0] = m
            ob.hide_render = show < 0.02
        self.pad.hide_render = show < 0.02
        self.body.location.z, self.body.scale = a, (show, show, h)
        for v in self.vert:
            v.location.z, v.scale = a, (show, show, h)
        for r, z in zip(self.rims, (a, b)):
            r.location.z, r.scale = z, (show, show, 1)
        self.wick.location.z, self.wick.scale = Z(lo), (1, 1, max(Z(hi) - Z(lo), 0.01))


row = [Candle() for _ in range(6)]
base = gear(0.62, 0.0, 0.1)
base.location = (X, 0, 0)
line(ngon(96, 0.82), 0.0, 0.009, glow(CYAN2, 2.6)).location = (X, 0, 0)
ball_m = glow(WHITE, 6)
price = ball(0.13, ball_m, seg_=24)
halo = line(ngon(48, 0.56), 0, 0.012, glow(CYAN2, 5))
beam_m = glow(CYAN2, 1.6, 0.7)
beam = curve("beam", [(-6, 0, 0), (1.15, 0, 0)], 0.005, beam_m)
tags = []
for name, col in (("ABERTURA", CYAN2), ("MÍNIMA", BAD), ("MÁXIMA", GOOD), ("FECHAMENTO", WHITE)):
    e, m = tag(name, col, 0.225)
    e.rotation_euler = cam.rotation_euler
    st = curve("st", [(0, 0, 0), (1, 0, 0)], 0.008, glow(col, 3))
    tags.append((e, st, 0.5 * (0.775 * 0.225 * len(name) + 0.225 * 1.1)))
flash = line(ngon(6, R, math.pi / 6), 0, 0.02, glow(WHITE, 5))


def path(d, u):
    o, e1, e2, c = d
    if u < 0.30:
        return o + (e1 - o) * seg(u, 0.16, 0.30)
    if u < 0.56:
        return e1 + (e2 - e1) * seg(u, 0.32, 0.56)
    return e2 + (c - e2) * seg(u, 0.60, 0.74)


def update(t):
    v = t * 3
    j = int(v) % 3
    u = v - int(v)
    d = DATA[j]
    s = seg(u, 0.0, 0.16)
    hist = [path(d, u * k / 40) for k in range(41)]
    p, lo, hi = path(d, u), min(hist), max(hist)
    row[0].set(X, d[0], lo, hi, p, seg(u, 0.13, 0.18))
    for k in range(1, 6):
        q = DATA[(j - k) % 3]
        row[k].set(X - DX * (k - 1 + s), q[0], min(q[1:3]), max(q[1:3]), q[3])
    price.location = halo.location = (X, 0, Z(p))
    beam.location = (0, 0, Z(p))
    base.rotation_euler = (0, 0, TAU * 0.5 * t)
    up = d[2] > d[1]
    whens = (0.16, 0.30 if up else 0.56, 0.56 if up else 0.30, 0.75)
    level = (d[0], min(d[1:3]), max(d[1:3]), d[3])
    for (e, st, hw), w, l in zip(tags, whens, level):
        a = seg(u, w, w + 0.05) * (1 - seg(u, 0.95, 1.0))
        x0 = X + 0.44
        e.location, e.scale = (x0 + 0.24 + hw, -0.1, Z(l)), tiny(a)
        st.location, st.scale = (x0, -0.05, Z(l)), (max(0.24 * a, 0.001), 1, 1)
        e.hide_render = st.hide_render = a < 0.02
    w = (u - 0.75) / 0.16
    flash.hide_render = not 0 < w < 1
    if 0 < w < 1:
        flash.location, flash.scale, flash.data.bevel_depth = (X, 0, Z(d[3])), (1 + 0.9 * w, 1 + 0.9 * w, 1), 0.022 * (1 - w)


run(update)
