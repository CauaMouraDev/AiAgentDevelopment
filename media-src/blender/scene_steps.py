"""Estudos — "Do zero ao avançado": de um livro aberto sai uma escada de cinco degraus. Uma esfera de luz (quem estuda)
sobe um a um, cada degrau acende ao ser vencido, e no alto ela chega ao capelo."""
from holo import *

start()
stage()
STEPS = [("ZERO", ACCENT, M_NAVY), ("BÁSICO", ACCENT, M_BLUE), ("PRÁTICA", CYAN2, M_BLUE), ("ANÁLISE", GOOD, M_GREEN), ("AVANÇADO", GOOD, M_GREEN)]
W, DP, X0 = 0.98, 1.25, -1.35
cam = camera((-1.25, -8.6, 4.0), (-0.42, 0, 1.22), lens=32.5)
steps = []
for k, (name, gl, col) in enumerate(STEPS):
    h = 0.32 + 0.38 * k
    x = X0 + k * (W + 0.05)
    e = empty((x, 0, 0))
    m = holo_metal(col, gl, 0.1)
    slab(cut(W, DP, 0.08), 0.03, h, m, e, 0.02)
    top = glow(gl, 2)
    line(cut(W - 0.03, DP - 0.03, 0.08), h + 0.004, 0.01, top, e)
    line(cut(W, DP, 0.08), 0.04, 0.012, glow(gl, 3), e)
    pad = slab(ngon(6, 0.24, math.pi / 6), h, h + 0.012, glow(gl, 0.6), e, 0)
    text(name, 0.158, glow(WHITE, 1.8), e, (0, -DP / 2 - 0.012, h - 0.17), (math.pi / 2, 0, 0))
    steps.append((x, h, top, pad.data.materials[0], gl))
# livro aberto na base da escada
bk = empty((X0 - 1.62, -0.15, 0.04))
cover, paper = holo_metal(M_NAVY, ACCENT, 0.08), emissive("Paper", (0.5, 0.62, 0.8), 0.35, base=(0.5, 0.58, 0.7))
for sx in (-1, 1):
    side = empty((0, 0, 0.02), bk)
    side.rotation_euler = (0, -sx * 0.16, 0)
    slab([(0, 0.62), (sx * 0.95, 0.62), (sx * 0.95, -0.62), (0, -0.62)], 0, 0.04, cover, side, 0.01)
    slab([(sx * 0.02, 0.57), (sx * 0.9, 0.57), (sx * 0.9, -0.57), (sx * 0.02, -0.57)], 0.04, 0.12, paper, side, 0.01)
    line([(0, 0.62), (sx * 0.95, 0.62), (sx * 0.95, -0.62), (0, -0.62)], 0.045, 0.009, glow(ACCENT, 3), side)
    for j in range(5):
        curve("ln", [(sx * 0.14, 0.38 - 0.18 * j, 0.126), (sx * (0.76 if j % 2 == 0 else 0.55), 0.38 - 0.18 * j, 0.126)], 0.012, glow((0.02, 0.08, 0.2), 0.6), parent=side)
halo = [line(ngon(48, 0.55), 0, 0.007, glow(CYAN2, 3)) for _ in range(3)]
# capelo no alto
xt, ht = steps[-1][0], steps[-1][1]
cap = empty((xt, 0, ht + 0.92))
cap.rotation_euler = (0.12, 0, 0.3)
slab(ngon(4, 0.62, 0), 0.1, 0.15, holo_metal(M_NAVY, GOOD, 0.16), cap, 0.01)
line(ngon(4, 0.62, 0), 0.153, 0.012, glow(GOOD, 4), cap)
slab(ngon(32, 0.3), -0.12, 0.1, holo_metal(M_NAVY, GOOD, 0.1), cap, 0.01)
curve("tass", [(0, 0, 0.16), (0.42, -0.16, 0.17), (0.46, -0.17, 0.05), (0.46, -0.17, -0.2)], 0.012, glow(AMBER, 3), parent=cap)
ball(0.045, glow(AMBER, 3), cap, (0.46, -0.17, -0.22), 16)
orb = ball(0.15, glow(WHITE, 6), seg_=24)
orb_ring = line(ngon(48, 0.24), 0, 0.008, glow(CYAN2, 4))
burst = line(ngon(64, 1), 0, 0.02, glow(GOOD, 5))
trail = [ball(0.05 * (1 - k / 7), glow(CYAN2, 4), seg_=12) for k in range(1, 7)]


def at(t):
    """Trajeto da esfera: sai do livro, cinco saltos, entra no capelo em t=0,86."""
    pts = [(X0 - 1.62, 0.1)] + [(x, h + 0.2) for x, h, *_ in steps] + [(xt, ht + 0.8)]
    v = max(0.0, min(5.999, (t - 0.04) / 0.82 * 6))
    i = int(v)
    u = seg(v - i, 0.18, 1.0)
    (xa, za), (xb, zb) = pts[i], pts[i + 1]
    return (xa + (xb - xa) * u, -0.1 * min(1, v), za + (zb - za) * u + (0.42 if i < 5 else 0.0) * math.sin(math.pi * u)), i + u


def update(t):
    p, v = at(t)
    alive = seg(t, 0.0, 0.05) * (1 - seg(t, 0.83, 0.87))
    orb.location, orb.scale = p, tiny(alive)
    orb_ring.location, orb_ring.scale, orb_ring.rotation_euler = p, tiny(alive), (0.5 * math.sin(TAU * 2 * t), 0.4, 0)
    for k, o in enumerate(trail, 1):
        q, _ = at(max(0.0, t - 0.008 * k))
        o.location, o.scale = q, tiny(alive * (1 if t > 0.06 else 0))
    off = 1 - seg(t, 0.92, 1.0)
    for k, (x, h, top, pad, gl) in enumerate(steps):
        on = seg(v, k + 0.8, k + 1.05) * off
        set_glow(top, 1.4 + 4 * on, mixc(gl, WHITE, 0.35 * on))
        set_glow(pad, 0.35 + 2.6 * on)
    fin = bump(t, 0.83, 0.87, 0.92, 1.0)
    cap.location = (xt, 0, ht + 0.92 + 0.05 * math.sin(TAU * t) + 0.12 * fin)
    cap.rotation_euler = (0.12, 0, 0.3 + math.pi / 2 * seg(t, 0.82, 0.98))
    w = (t - 0.85) / 0.14
    burst.hide_render = not 0 < w < 1
    if 0 < w < 1:
        burst.location, burst.rotation_euler, burst.scale, burst.data.bevel_depth = cap.location, cam.rotation_euler, tiny(0.3 + 1.0 * w), 0.022 * (1 - w)
    for k, h in enumerate(halo):
        u = (t * 2 + k / 3) % 1
        h.location, h.scale, h.data.bevel_depth = (X0 - 1.62, -0.15, 0.2 + 0.75 * u), tiny(1 - 0.55 * u), 0.009 * math.sin(math.pi * u) + 0.0002


run(update)
