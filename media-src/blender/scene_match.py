"""Investimentos — "O encaixe certo": opções de formatos diferentes são testadas no encaixe "SEU OBJETIVO".
As que não servem são recusadas e seguem; a que tem o formato certo entra e tudo fica verde.
As opções não têm nome de produto de propósito: nenhuma classe é apresentada como errada."""
from holo import *

start()
stage()
dial(2.75)
D = 1.62
base_m = holo_metal(M_NAVY, ACCENT, 0.07)
slab(ngon(96, D), 0.02, 0.42, base_m, hole=ngon(6, 0.66, math.pi / 6, 96))
rim, rim2 = glow(CYAN2, 3), glow(ACCENT, 3)
line(ngon(96, D - 0.02), 0.425, 0.012, rim2)
line(ngon(6, 0.66, math.pi / 6), 0.428, 0.02, rim)
line(ngon(96, D + 0.01), 0.04, 0.016, rim2)
cam = camera((0.0, -8.6, 4.5), (0.0, -0.1, 0.84), lens=37.5)
t0, _ = tag("SEU OBJETIVO", CYAN2, 0.2)
t0.location, t0.rotation_euler = (0, -1.95, 0.36), cam.rotation_euler
beam = slab(ngon(6, 0.62, math.pi / 6), 0.42, 1.25, glow(ACCENT, 0.5, 0.07), bevel=0)
beam_m = beam.data.materials[0]
KIND = [("OPÇÃO A", 3, 0.72, math.pi / 2, M_AMBER, AMBER), ("OPÇÃO B", 4, 0.64, math.pi / 4, M_BLUE, ACCENT), ("OPÇÃO C", 6, 0.6, math.pi / 6, M_GREEN, GOOD)]
STEP, HOVER = 2.35, 1.28


def piece(k):
    name, n, r, rot, col, gl = KIND[k]
    e = empty()
    slab(ngon(n, r, rot), 0, 0.4, holo_metal(col, gl, 0.16), e, 0.03)
    line(ngon(n, r - 0.02, rot), 0.403, 0.009, glow(CYAN2, 2.6), e)
    line(ngon(n, r * 0.62, rot), 0.404, 0.007, glow(WHITE, 2.4), e)
    line(ngon(n, r, rot), -0.01, 0.014, glow(gl, 4), e)
    t, _ = tag(name, gl, 0.15)
    return e, t


pieces = [(n, *piece(n % 3)) for n in range(-2, 6)]
no, yes = empty(), empty()
for a, b in (((-0.13, -0.13), (0.13, 0.13)), ((-0.13, 0.13), (0.13, -0.13))):
    curve("x", [(*a, 0.02), (*b, 0.02)], 0.03, glow(WHITE, 2), parent=no)
curve("ok", [(-0.15, 0, 0.02), (-0.04, -0.12, 0.02), (0.17, 0.13, 0.02)], 0.034, glow((0.0, 0.03, 0.015), 1), parent=yes)
slab(ngon(6, 0.28, math.pi / 6), -0.03, 0, glow(BAD, 1.3), no, 0)
slab(ngon(6, 0.3, math.pi / 6), -0.03, 0, glow(GOOD, 2.0), yes, 0)
wave = line(ngon(96, 1), 0, 0.012, glow(GOOD, 5))


def update(t):
    ph = t * 3
    i, u = int(ph), ph - int(ph)
    prog = i + seg(u, 0.0, 0.34)  # prog inteiro = peça de mesmo número sobre o encaixe
    good, bad = 0.0, 0.0
    for n, e, tg in pieces:
        for shift in (n,):  # posição na fila
            x = (prog - shift) * STEP
            k = shift % 3
            z, vis = HOVER + 0.05 * math.sin(TAU * (t * 3 + shift / 3)), 1.0
            here = shift == i + 1
            if here and k != 2:
                d = bump(u, 0.40, 0.55, 0.66, 0.82)
                z -= 0.72 * d
                x += 0.035 * math.sin(u * 90) * bump(u, 0.53, 0.56, 0.62, 0.66)
                bad = bump(u, 0.52, 0.58, 0.80, 0.96)
            if k == 2 and shift <= i + 1:
                if here:
                    z += (0.03 - z) * seg(u, 0.40, 0.62)
                    good = seg(u, 0.60, 0.68)
                elif shift == i:
                    x, z = 0.0, 0.03 - 0.62 * seg(u, 0.0, 0.28)
                    good = 1 - seg(u, 0.10, 0.34)
                    vis = 1.0 if u < 0.28 else 0.0
                else:
                    vis = 0.0
            e.location = (x, 0, z)
            e.scale = tiny(vis)
            low = (HOVER - z) / HOVER
            tg.location = (x, 0.1, z + 0.82)
            tg.rotation_euler = cam.rotation_euler
            tg.scale = tiny(vis * (1 - sm(low * 2.2 - 0.9)) if k == 2 else vis)
    c = mixc(mixc(CYAN2, BAD, bad), GOOD, good)
    set_glow(rim, 3 + 3 * max(bad, good), c)
    set_glow(rim2, 3, mixc(mixc(ACCENT, BAD, bad * 0.8), GOOD, good))
    set_glow(beam_m, 0.5 + 0.9 * max(good, bad), c)
    for o, k in ((no, bad), (yes, good)):
        o.scale, o.location, o.rotation_euler = tiny(k), (0.0 if o is yes else 1.05, -0.2 if o is yes else -0.5, 1.45 if o is yes else 1.35), cam.rotation_euler
    w = (ph - 1.62) / 0.42
    wave.hide_render = not 0 < w < 1
    if 0 < w < 1:
        wave.scale, wave.location = (0.7 + 2.0 * w,) * 3, (0, 0, 0.45 - 0.42 * min(1, w * 1.5))
        wave.data.bevel_depth = 0.012 * (1 - w)


run(update)
