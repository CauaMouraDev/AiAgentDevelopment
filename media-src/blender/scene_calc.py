"""Ferramentas — "A conta na sua frente": uma calculadora holográfica digita e resolve 1000 × 1,1 = 1100
(R$ 1.000 rendendo 10%). A conta mostrada é verdadeira."""
from holo import *

start()
stage()
dial(2.75)
cam = camera((0.7, -8.2, 5.0), (0.0, 0.0, 0.78), lens=37.5)
body = empty((0, -0.05, 0.62))
body.rotation_euler = (math.radians(24), 0, math.radians(-9))
BW, BH = 2.5, 3.0
slab(rrect(BW, BH, 0.22), -0.2, 0.06, holo_metal(M_NAVY, ACCENT, 0.08), body, 0.03)
line(rrect(BW, BH, 0.22), -0.2, 0.016, glow(ACCENT, 4), body)
line(rrect(BW - 0.05, BH - 0.05, 0.2), 0.064, 0.009, glow(CYAN2, 2.6), body)
KEYS = ["7", "8", "9", "÷", "4", "5", "6", "×", "1", "2", "3", "+", "0", ",", "%", "="]
keys = {}
for k, ch in enumerate(KEYS):
    x, y = -0.87 + 0.58 * (k % 4), 0.55 - 0.52 * (k // 4)
    op, eq = k % 4 == 3 or ch in ",%", ch == "="
    gl = GOOD if eq else ACCENT if op else CYAN2
    e = empty((x, y, 0.07), body)
    slab(rrect(0.48, 0.42, 0.08), 0, 0.15, holo_metal(M_GREEN if eq else M_BLUE if op else M_SILVER, gl, 0.14 if op or eq else 0.07), e, 0.02)
    m = glow(gl, 1.6)
    line(rrect(0.46, 0.40, 0.08), 0.153, 0.008, m, e)
    text(ch, 0.25, glow(WHITE, 1.8), e, (0, 0, 0.156), kind="display")
    keys[ch] = (e, m, gl)
# visor projetado: fica em pé atrás das teclas
scr = empty((0, 1.28, 0.95), body)
scr.rotation_euler = (math.radians(38), 0, 0)
pl = cut(2.9, 1.0, 0.18)
slab(pl, -0.03, -0.01, emissive("Scr", SURF, 1.0, base=(0, 0, 0), rough=1.0, alpha=0.86), scr, 0)
sm_ = glow(ACCENT, 4)
line(pl, 0, 0.012, sm_, scr)
for sx in (-1, 1):
    curve("pr", [(sx * 0.9, 1.2, 0.07), (sx * 1.35, 1.13, 0.58)], 0.006, glow(ACCENT, 1.4, 0.6), parent=body)
SEQ = "1000×1,1="
small = [text(SEQ[:k], 0.24, glow((0.35, 0.55, 0.8), 1.3), scr, (1.28, 0.24, 0.004), align="RIGHT") for k in range(len(SEQ) + 1)]
big_m = glow(WHITE, 2.0)
RES = text("R$ 1.100", 0.46, glow(GOOD, 3.4), scr, (1.28, -0.17, 0.004), kind="display", align="RIGHT")
IDLE = text("R$ 0", 0.46, glow((0.35, 0.44, 0.58), 0.8), scr, (1.28, -0.17, 0.004), kind="display", align="RIGHT")
PART = {k: text(v, 0.46, big_m, scr, (1.28, -0.17, 0.004), kind="display", align="RIGHT") for k, v in ((1, "1"), (2, "10"), (3, "100"), (4, "1.000"), (6, "1"), (7, "1,"), (8, "1,1"))}
T0, DT = 0.07, 0.055
tags = []
for name, col, x, y, z in (("JUROS", ACCENT, -2.25, 0.5, 1.75), ("IMPOSTO", AMBER, -2.35, -0.9, 0.85), ("PRAZO", CYAN2, 2.2, 0.7, 1.5), ("RISCO", BAD, 2.25, -0.8, 0.8)):
    e, m = tag(name, col, 0.165)
    e.location, e.rotation_euler = (x, y, z), cam.rotation_euler
    tags.append((e, m, (x, y, z)))
    curve("st", [(x, y, 0), (x, y, z - 0.16)], 0.005, glow(col, 1.4, 0.6))
ring = line(cut(2.9, 1.0, 0.18), 0.002, 0.02, glow(GOOD, 5), scr)


def update(t):
    n = max(0, min(len(SEQ), int((t - T0) / DT) + 1)) if t >= T0 else 0
    done = n == len(SEQ)
    clear = t > 0.95
    if clear:
        n, done = 0, False
    for k, o in enumerate(small):
        o.hide_render = k != n or n == 0
    RES.hide_render, IDLE.hide_render = not done, n != 0
    for k, o in PART.items():
        o.hide_render = not (k == n or (n == 5 and k == 4)) or done
    for ch, (e, m, gl) in keys.items():
        p = 0.0
        for j, c in enumerate(SEQ):
            if c == ch:
                u = (t - (T0 + j * DT)) / DT
                p = max(p, math.sin(math.pi * u) if 0 < u < 1 else 0)
        e.location.z = 0.07 - 0.1 * p
        set_glow(m, 1.6 + 7 * p, mixc(gl, WHITE, 0.4 * p))
    t1 = T0 + (len(SEQ) - 1) * DT
    ok = bump(t, t1, t1 + 0.03, 0.92, 0.955)
    set_glow(sm_, 4, mixc(ACCENT, GOOD, ok))
    w = (t - t1) / 0.2
    ring.hide_render = not 0 < w < 1
    if 0 < w < 1:
        ring.scale, ring.data.bevel_depth = (1 + 0.28 * w, 1 + 0.45 * w, 1), 0.02 * (1 - w)
    scr.location.z = 0.95 + 0.03 * math.sin(TAU * t)
    for k, (e, m, (x, y, z)) in enumerate(tags):
        set_glow(m, 2.6 + 4 * max(0, math.sin(TAU * (t - k / 4))) ** 4)


run(update)
