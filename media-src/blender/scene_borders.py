"""Início, "Capital sem fronteiras": o dinheiro dá a volta ao mundo e, ao cruzar cada portal, vira a moeda local
(R$, US$, €, ¥). Só símbolos: nenhuma cotação é mostrada."""
from holo import *

start(96)
stage(grid=0.05)
RR = 2.45
cam = camera((0.0, -8.4, 4.4), (0.0, -0.22, 0.42), lens=36.5)
dial(RR + 0.62)
line(ngon(128, RR), 0.0, 0.01, glow(CYAN2, 1.8))
CUR = [("BRASIL", "R$", (0.95, 0.48, 0.07), (1.0, 0.40, 0.03), AMBER, 1.5), ("EUA", "US$", M_GREEN, GOOD, GOOD, 0.0), ("JAPÃO", "¥", M_RED, BAD, BAD, 0.5), ("EUROPA", "€", M_BLUE, ACCENT, ACCENT, 1.0)]
for name, sym, col, em, gl, a in CUR:
    x, y = polar(RR, a * math.pi)
    e = empty((x, y, 0))
    slab(ngon(6, 0.62, math.pi / 6), -0.02, 0.07, holo_metal(col, gl, 0.12), e, 0.015)
    line(ngon(6, 0.60, math.pi / 6), 0.074, 0.013, glow(gl, 4), e)
    tg, _ = tag(name, gl, 0.25)
    tg.rotation_euler = cam.rotation_euler
    tg.location = (x, y - 0.72, 0.12) if name == "BRASIL" else (x * 1.16, y, 1.36)
# portais nas diagonais
gates = []
for k in range(4):
    a = math.pi / 4 + k * math.pi / 2
    x, y = polar(RR, a)
    g = empty((x, y, 0.62))
    g.rotation_euler = (math.pi / 2, 0, a)
    m = glow(CYAN2, 3)
    slab(ngon(6, 0.62, 0), -0.05, 0.05, holo_metal(M_SILVER, CYAN2, 0.2), g, 0.008, hole=ngon(6, 0.52, 0))
    line(ngon(6, 0.52, 0), 0.0, 0.016, m, g)
    fm = glow(CYAN2, 0.5, 0.05)
    slab(ngon(6, 0.52, 0), -0.004, 0.004, fm, g, 0)
    w = line(ngon(6, 0.62, 0), 0.0, 0.02, glow(WHITE, 5), g)
    gates.append((a, m, fm, w))
# globo com meridianos e a engrenagem da Monixing
gear(0.74, 0.0, 0.12)
gl_ = empty((0, 0, 1.12))
ball(0.72, metal("Core", (0.01, 0.10, 0.2), rough=0.2, emission=ACCENT, strength=0.10), gl_)
wm = glow(CYAN2, 2.2)
for k in range(6):
    c = line(ngon(64, 0.735), 0, 0.007, wm, gl_)
    c.rotation_euler = (math.pi / 2, 0, math.pi * k / 6)
for la in (-0.9, -0.45, 0, 0.45, 0.9):
    line(ngon(64, 0.735 * math.cos(la)), 0.735 * math.sin(la), 0.007, wm, gl_)
for k in range(12):
    for la in (-0.45, 0, 0.45):
        ball(0.024, glow(GOOD, 5), gl_, (*polar(0.735 * math.cos(la), TAU * k / 12), 0.735 * math.sin(la)), 10)
curve("ax", [(0, 0, 0.1), (0, 0, 0.42)], 0.02, glow(GOOD, 4))
NC = 12
coins = []
FM = [(metal("C", col, rough=0.25, emission=em, strength=0.34), glow(mixc(gl, WHITE, 0.25), 3)) for _, _, col, em, gl, _ in CUR]
for k in range(NC):
    e = empty()
    var = []
    for (name, sym, *_), (m, l) in zip(CUR, FM):
        v = empty(parent=e)
        slab(ngon(48, 0.33), -0.045, 0.045, m, v, 0.01)
        line(ngon(48, 0.275), 0.048, 0.011, l, v)
        text(sym, 0.21 if len(sym) == 3 else 0.29 if len(sym) == 2 else 0.38, glow(WHITE, 1.7), v, (0, 0, 0.05), spacing=0.95)
        var.append(v)
    coins.append((e, var))


def update(t):
    gl_.rotation_euler = (0, 0, TAU / 6 * t)
    near = [9.0] * 4
    for k, (e, var) in enumerate(coins):
        a = (TAU * k / NC + TAU / 24 + TAU / 6 * t) % TAU
        x, y = polar(RR, a)
        q = int(((a + math.pi / 4) % TAU) / (math.pi / 2))  # 0 direita, 1 fundo, 2 esquerda, 3 frente
        i = (1, 2, 3, 0)[q]
        d = min(abs(a - g[0]) for g in gates)
        e.location = (x, y, 0.62 + 0.05 * math.sin(3 * a))
        e.scale = tiny(1 - 0.35 * max(0, 1 - d / 0.10))
        e.rotation_euler = (cam.rotation_euler[0], 0, 0.28 * math.sin(2 * a))
        for j, v in enumerate(var):
            for o in v.children:
                o.hide_render = j != i
        for gk, g in enumerate(gates):
            past = (a - g[0]) % TAU
            near[gk] = min(near[gk], past)
    for gk, (a, m, fm, w) in enumerate(gates):
        u = near[gk] / 0.36
        f = max(0, 1 - u)
        set_glow(m, 3 + 6 * f), set_glow(fm, 0.5 + 5 * f)
        w.hide_render = not 0 < u < 1
        if 0 < u < 1:
            w.scale, w.data.bevel_depth = tiny(1 + 0.6 * u), 0.022 * (1 - u) + 0.001


run(update)
