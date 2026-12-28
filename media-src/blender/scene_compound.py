"""Início, "Juros sobre juros": cada coluna é um período a 28%. Azul = dinheiro aplicado (não muda), verde = juros sobre
o valor aplicado (cresce em linha reta), dourado = juros que rendem juros (acelera). As alturas são exatas:
1 + 0,28n + (1,28^n - 1 - 0,28n). O rendimento de uma coluna salta como moeda para formar a próxima."""
from holo import *

start(144)
stage()
I, N, U, DX = 0.28, 7, 0.60, 0.98
XS = [-3.35 + DX * n for n in range(N)]
cam = camera((-1.3, -8.8, 3.5), (0.12, 0, 1.42), lens=37)
LAY = [(M_BLUE, ACCENT), (M_GREEN, GOOD), (M_AMBER, AMBER)]
parts = lambda n: (1.0, I * n, (1 + I) ** n - 1 - I * n)
MT = [holo_metal(c, g, 0.2, 8, world=True) for c, g in LAY]
ED = [glow(g, 3.6) for _, g in LAY]
cols = []
for n, x in enumerate(XS):
    lay = []
    line(ngon(6, 0.5, math.pi / 6), 0, 0.009, glow(ACCENT, 1.4)).location = (x, 0, 0)
    for k in range(3):
        b = slab(ngon(6, 0.4, math.pi / 6), 0, 1, MT[k], bevel=0)
        r = line(ngon(6, 0.4, math.pi / 6), 0, 0.012, ED[k])
        b.location.x = r.location.x = x
        lay.append((b, r))
    cols.append(lay)
GOLD = metal("G", (0.95, 0.48, 0.07), rough=0.24, emission=(1.0, 0.40, 0.03), strength=0.34)
GL = glow((1.0, 0.70, 0.22), 2.6)


def coin(r=0.3):
    e = empty()
    e.rotation_euler = cam.rotation_euler
    c = empty(parent=e)
    slab(ngon(48, r), -0.04, 0.04, GOLD, c, 0.01)
    line(ngon(48, r * 0.82), 0.043, 0.01, GL, c)
    text("R$", r * 0.85, glow((1.0, 0.8, 0.42), 1.8), c, (0, 0, 0.045))
    return e


hop = coin()
rip = line(ngon(6, 0.4, math.pi / 6), 0, 0.02, glow(AMBER, 5))
T = []
for name, col, x, z in (("SEU DINHEIRO", ACCENT, -2.55, 3.05), ("JUROS", GOOD, -2.55, 2.52), ("JUROS SOBRE JUROS", AMBER, -0.35, 3.3)):
    e, m = tag(name, col, 0.235)
    e.rotation_euler = cam.rotation_euler
    T.append((e, m))
T[0][0].location, T[1][0].location, T[2][0].location = (-2.38, 0, 2.30), (-3.015, 0, 2.83), (-1.92, 0, 3.36)
curve_pts = [(XS[n], -0.02, U * sum(parts(n)) + 0.10) for n in range(N)]
STEP, T0 = 0.098, 0.04


def update(t):
    out = seg(t, 0.90, 0.985)
    tops = []
    for n, lay in enumerate(cols):
        g = 1.0 if n == 0 else seg(t, T0 + STEP * n - 0.012, T0 + STEP * n + 0.055)
        g *= 1 - (0 if n == 0 else out)
        z = 0.02
        for k, (b, r) in enumerate(lay):
            h = U * parts(n)[k] * g
            hid = h < 0.012
            b.hide_render = r.hide_render = hid
            b.location.z, b.scale = z, (1, 1, max(h, 0.001))
            z += h
            r.location.z = z + 0.004
        tops.append(z)
    # moeda do rendimento: salta do topo de uma coluna para a base da próxima
    v = (t - T0) / STEP
    n = int(v) if v >= 0 else -1
    hop.scale = tiny(0)
    hop.hide_render = True
    if 0 <= n < N - 1:
        u = v - n
        a = seg(u, 0.0, 0.18) * (1 - seg(u, 0.86, 1.0))
        z0, z1 = tops[n] + 0.36, U * sum(parts(n + 1)) * 0.75 + 0.3
        w = seg(u, 0.12, 0.96)
        hop.location = (XS[n] + DX * w, -0.55, z0 + (z1 - z0) * w + 0.55 * math.sin(math.pi * w))
        hop.scale, hop.hide_render = tiny(a * (0.62 + 0.09 * n)), a < 0.02
        hop.children[0].rotation_euler = (0, 0.9 * math.sin(TAU * u), 0)
    w = (v - round(v - 0.45)) / 0.55 if 0.9 < v < N - 0.4 else -1
    m = int(v)
    w = (v - m) / 0.6
    rip.hide_render = not (1 <= m < N and 0 < w < 1 and out == 0)
    if not rip.hide_render:
        rip.location, rip.scale, rip.data.bevel_depth = (XS[m], 0, tops[m]), (1 + 0.8 * w, 1 + 0.8 * w, 1), 0.022 * (1 - w) + 0.001
    for k, (e, mt) in enumerate(T):
        on = (0.0, T0 + STEP * 0.95, T0 + STEP * 1.95)[k]
        a = 1.0 if k == 0 else seg(t, on, on + 0.05) * (1 - out)
        e.scale, e.hide_render = tiny(a), a < 0.02
    set_glow(T[2][1], 4 + 5 * bump(t, 0.6, 0.68, 0.84, 0.9))


run(update)
