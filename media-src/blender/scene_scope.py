"""Radar — "O que está no radar": a varredura gira e, quando passa, cada classe de ativo acompanhada sobe e acende.
Alturas são decorativas: não representam retorno nem recomendação."""
from holo import *

start()
stage(grid=0.04)
RR = 2.62
dial(RR + 0.12)
slab(ngon(128, RR - 0.36), -0.02, 0.0, emissive("Plate", GOOD, 0.012, base=(0.003, 0.016, 0.03), rough=0.35), bevel=0)
for r in (0.75, 1.35, 1.95):
    line(ngon(128, r), 0.006, 0.006, glow(GOOD, 0.9))
for k in range(4):
    x, y = polar(RR - 0.36, math.pi * k / 4)
    curve("ax", [(-x, -y, 0.004), (x, y, 0.004)], 0.004, glow(GOOD, 0.5))
cam = camera((0.0, -7.8, 5.2), (0.0, -0.1, 0.26), lens=38)
sweep = empty()
NW = 22
for k in range(NW):
    a0, a1 = 1.25 * k / NW, 1.25 * (k + 1) / NW
    slab([(0, 0), polar(RR - 0.38, a0), polar(RR - 0.38, a1)], 0.008, 0.010, glow(GOOD, 0.9, 0.5 * (1 - k / NW) ** 1.7 + 0.004), sweep, 0)
curve("arm", [(0, 0, 0.02), (RR - 0.38, 0, 0.02)], 0.02, glow((0.5, 1, 0.75), 6), parent=sweep)
curve("arc", [(*polar(RR + 0.12, 0.6 * k / 24), 0.0) for k in range(25)], 0.02, glow(CYAN2, 6), parent=sweep)
hub = gear(0.46, 0.02, 0.2)
ball(0.17, metal("Hub", (0, 0.4, 0.2), rough=0.18, emission=GOOD, strength=0.8), loc=(0, 0, 0.36))
line(ngon(64, 0.27), 0.36, 0.009, glow(CYAN2, 3))
MAIN = [("RENDA FIXA", GOOD, M_GREEN, 1.6, 2.15), ("AÇÕES", ACCENT, M_BLUE, 1.62, 0.55), ("FIIs", CYAN2, M_SILVER, 1.5, -0.85), ("CRIPTO", AMBER, M_AMBER, 1.6, 3.75)]
mains, minis = [], []
for name, gl, col, r, a in MAIN:
    x, y = polar(r, a)
    e = empty((x, y, 0))
    slab(ngon(6, 0.3, math.pi / 6), -0.72, 0, holo_metal(col, gl, 0.16), e, 0.02)
    m = glow(gl, 3)
    line(ngon(6, 0.28, math.pi / 6), 0.004, 0.011, m, e)
    line(ngon(6, 0.17, math.pi / 6), 0.005, 0.007, glow(WHITE, 2), e)
    base = glow(gl, 1.2)
    line(ngon(6, 0.38, math.pi / 6), 0.014, 0.01, base).location = (x, y, 0)
    tg, tm = tag(name, gl, 0.165)
    tg.rotation_euler = cam.rotation_euler
    rip = line(ngon(48, 1), 0.02, 0.02, glow(gl, 5))
    mains.append((e, m, base, tg, rip, x, y, a % TAU))
import random
random.seed(3)
for k in range(16):
    r, a = random.uniform(0.7, 2.1), random.uniform(0, TAU)
    x, y = polar(r, a)
    if min(math.hypot(x - q[5], y - q[6]) for q in mains) < 0.55:
        continue
    gl = random.choice((GOOD, ACCENT, CYAN2, AMBER))
    m = glow(gl, 1)
    o = slab(ngon(6, 0.055), 0.0, 0.05, m, bevel=0)
    o.location = (x, y, 0.005)
    minis.append((m, a % TAU, o))


def update(t):
    ang = 0.4 - TAU * t  # sentido horário, com o rastro atrás
    sweep.rotation_euler = (0, 0, ang)
    hub.rotation_euler = (0, 0, -TAU * 0.4 * t)
    since = lambda a: ((a - ang) % TAU) / TAU  # fração de volta desde a passagem do braço
    for e, m, base, tg, rip, x, y, a in mains:
        u = since(a)
        up = seg(u, 0.0, 0.07) * (1 - seg(u, 0.62, 0.97))
        h = 0.10 + 0.56 * up
        e.location.z = h
        set_glow(m, 1.2 + 4.5 * up)
        set_glow(base, 0.8 + 2.5 * up)
        tg.location, tg.scale = (x, y + 0.05, h + 0.42), tiny(0.72 + 0.28 * up)
        w = u / 0.2
        rip.hide_render = not 0 < w < 1
        if 0 < w < 1:
            rip.location, rip.scale, rip.data.bevel_depth = (x, y, 0), tiny(0.35 + 0.65 * w), 0.022 * (1 - w)
    for m, a, o in minis:
        u = since(a)
        set_glow(m, 0.35 + 6 * (1 - u) ** 5 * seg(u, 0, 0.02))


run(update)
