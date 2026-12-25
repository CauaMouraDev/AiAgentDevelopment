"""Gestão — "Conserte o seu bolso": o bolso está furado e as moedas caem direto pelo rasgo; a engrenagem da Monixing
fecha o furo, a costura fica verde e o dinheiro começa a se acumular. No fim as moedas viram luz e a história recomeça."""
from holo import *

start(120)
stage()
dial(2.5)
cam = camera((0.0, -8.6, 3.0), (0.0, 0, 1.5), lens=40)
PW_, TOP, SH, TIP = 1.38, 2.75, 1.05, 0.42
# contorno do bolso (plano XZ): boca reta, laterais e ponta embaixo
out = [(-PW_, TOP), (PW_, TOP), (PW_, SH), (0.5, TIP), (-0.5, TIP), (-PW_, SH)]
root = empty((0, 0, 0))
root.rotation_euler = (math.pi / 2, 0, 0)  # plano XY local vira XZ do mundo; +Z local aponta para a câmera
back = slab(out, -0.42, -0.36, holo_metal(M_NAVY, ACCENT, 0.06), root, 0.02)
front = slab(out, 0.34, 0.36, emissive("Cloth", ACCENT, 0.16, base=(0.004, 0.02, 0.06), rough=0.4, alpha=0.13), root, 0)
edge_m, stitch_m = glow(ACCENT, 3.4), glow(CYAN2, 3)
side_m = holo_metal(M_BLUE, ACCENT, 0.12)


def strip(a, b, w=0.07):
    """Lateral do bolso, ligando frente e fundo."""
    d = math.hypot(b[0] - a[0], b[1] - a[1])
    nx, ny = (b[1] - a[1]) / d * w / 2, -(b[0] - a[0]) / d * w / 2
    slab([(a[0] + nx, a[1] + ny), (b[0] + nx, b[1] + ny), (b[0] - nx, b[1] - ny), (a[0] - nx, a[1] - ny)], -0.4, 0.36, side_m, root, 0.01)


for a, b in ((out[1], out[2]), (out[2], out[3]), (out[4], out[5]), (out[5], out[0])):
    strip(a, b)
line([out[3], out[2], out[1], out[0], out[5], out[4]], 0.37, 0.018, edge_m, root, cyclic=False)
for z in (TOP - 0.02, TOP - 0.3):
    curve("hem", [(-PW_, z, 0.37), (PW_, z, 0.37)], 0.012 if z > TOP - 0.1 else 0.008, edge_m, parent=root)


def stitches(pts, inset=0.12, step=0.15):
    cx, cy = 0, 1.7
    q = [(x + (cx - x) * inset / 1.4, y + (cy - y) * inset / 1.4) for x, y in pts]
    for (ax, ay), (bx, by) in zip(q, q[1:]):
        d = math.hypot(bx - ax, by - ay)
        n = int(d / step)
        for k in range(n):
            u, v = (k + 0.2) / n, (k + 0.75) / n
            curve("s", [(ax + (bx - ax) * u, ay + (by - ay) * u, 0.372), (ax + (bx - ax) * v, ay + (by - ay) * v, 0.372)], 0.011, stitch_m, parent=root)


stitches([out[1], out[2], out[3]])
stitches([out[4], out[5], out[0]])
# rasgo na ponta
tear_m = glow(BAD, 5)
JAG = [0, 0.1, -0.06, 0.09, -0.05, 0.07, 0]
tears = [curve("tear", [(sx * (0.5 + JAG[k] * 0.7), TIP - 0.02 + 0.055 * k, 0.37) for k in range(7)], 0.014, tear_m, parent=root) for sx in (-1, 1)]
# remendo: engrenagem da Monixing
patch = empty()
patch.rotation_euler = (math.pi / 2, 0, 0)
gr = gear(0.57, 0, 0.12, patch)
wave = line(ngon(64, 1), 0.02, 0.02, glow(GOOD, 5), patch)
# moedas
CR = 0.285
gold, gold_l = metal("Gold", (0.85, 0.5, 0.1), rough=0.22, emission=AMBER, strength=0.12), glow(AMBER, 3)


def coin():
    e = empty()
    e.rotation_euler = (math.pi / 2, 0, 0)
    slab(ngon(48, CR), -0.045, 0.045, gold, e, 0.012)
    line(ngon(48, CR * 0.82), 0.047, 0.01, gold_l, e)
    text("R$", 0.2, glow((1.0, 0.85, 0.5), 2.2), e, (0, 0, 0.05), kind="display")
    return e


REST = [(-0.34, 1.3), (0.34, 1.3), (-1.0, 1.36), (1.0, 1.36), (0.0, 1.8), (-0.64, 1.84), (0.64, 1.84), (-0.32, 2.33), (0.32, 2.33)]
saved, leak = [coin() for _ in REST], [coin() for _ in range(4)]
T1, _m1 = tag("FURADO", BAD, 0.2)
T2, _m2 = tag("CONSERTADO", GOOD, 0.2)
for T in (T1, T2):
    T.location, T.rotation_euler = (0, -0.6, 3.25), cam.rotation_euler
motes = [ball(0.05, glow((0.5, 1.0, 0.75), 6), seg_=12) for _ in REST]


def update(t):
    fix = seg(t, 0.33, 0.40) * (1 - seg(t, 0.955, 1.0))
    c = mixc(BAD, GOOD, fix)
    set_glow(edge_m, 3.4, mixc(mixc(ACCENT, BAD, 0.35), GOOD, fix))
    set_glow(stitch_m, 3, mixc(CYAN2, GOOD, fix))
    set_glow(tear_m, (3 + 3 * abs(math.sin(TAU * 4 * t))) * (1 - fix))
    # moedas que vazam: queda reta pela boca e pelo furo, sumindo no chão
    for k, o in enumerate(leak):
        u = (t + 0.10 - 0.095 * k) / 0.20
        z = 4.3 - 4.9 * u * u * 0.9 - 0.2 * u
        a = seg(u, 0.0, 0.08) * (1 - seg(z, 0.42, 0.12) if z < 0.42 else 1.0)
        if not 0 < u < 1.05:
            a = 0
        o.location, o.scale = (0.09 * math.sin(k * 2.3), 0, max(z, 0.1)), tiny(a)
        o.rotation_euler = (math.pi / 2, 0.5 * math.sin(k + 5 * u), 0.8 * math.sin(4 * u + k))
    # remendo chega girando e trava
    u = seg(t, 0.24, 0.37)
    patch.location = (2.9 * (1 - u), -0.42 - 0.9 * math.sin(math.pi * u), 0.74 + 1.2 * (1 - u))
    patch.scale = tiny(seg(t, 0.20, 0.26) * (1 - seg(t, 0.95, 0.995)))
    gr.rotation_euler = (0, 0, TAU * 0.8 * (1 - u) + TAU / 10 * 2 * seg(t, 0.40, 0.95))
    w = (t - 0.37) / 0.12
    wave.hide_render = not 0 < w < 1
    if 0 < w < 1:
        wave.scale, wave.data.bevel_depth = tiny(0.6 + 1.0 * w), 0.024 * (1 - w)
    # moedas que ficam
    end = seg(t, 0.88, 0.955)
    for k, (o, (x, z)) in enumerate(zip(saved, REST)):
        t0 = 0.40 + 0.043 * k
        v = max(0.0, min(1.0, (t - t0) / 0.10))
        y0 = 4.4
        zz = y0 + (z - y0) * v * v
        if v >= 1:
            b = (t - t0 - 0.10) / 0.05
            zz += 0.07 * math.sin(math.pi * b) if 0 < b < 1 else 0
        o.location = (x * (0.35 + 0.65 * min(1, v * 1.2)), 0, zz)
        o.rotation_euler = (math.pi / 2, 0.12 * math.sin(k * 2.0) * v + 0.6 * (1 - v), 0.5 * (1 - v))
        o.scale = tiny(seg(v, 0, 0.12) * (1 - end))
        m = motes[k]
        r = seg(t, 0.885, 0.99)
        m.location, m.scale = (x * (1 + 0.5 * r), -0.1, z + 2.0 * r), tiny(bump(t, 0.885, 0.92, 0.95, 0.99) * (0.7 + 0.5 * (k % 3) / 2))
    T1.scale, T2.scale = tiny(1 - seg(t, 0.32, 0.36) if t < 0.5 else seg(t, 0.965, 1.0)), tiny(bump(t, 0.365, 0.41, 0.93, 0.965))


run(update)
