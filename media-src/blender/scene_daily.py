"""Newsletter — "A edição de todo dia": a folha da Monixing Daily sai do envelope, se mostra e segue para o leitor;
atrás, o relógio dá uma volta por edição. Composta no centro porque a página usa só a faixa central do vídeo."""
from holo import *

start()
stage()
cam = camera((0.0, -8.8, 2.9), (0.0, 0, 1.72), lens=41)
# relógio atrás
ck = empty((0, 0.9, 1.95))
ck.rotation_euler = (math.pi / 2, 0, 0)
cm = glow(ACCENT, 1.3)
line(ngon(128, 1.78), 0, 0.012, cm, ck)
line(ngon(128, 1.52), 0, 0.005, glow(ACCENT, 0.6), ck)
for k in range(60):
    x, y = polar(1, TAU * k / 60)
    big = k % 5 == 0
    curve("tk", [(x * (1.56 if big else 1.64), y * (1.56 if big else 1.64), 0), (x * 1.70, y * 1.70, 0)], 0.014 if big else 0.006, glow(CYAN2, 2.6) if big else cm, parent=ck)
hand = empty(parent=ck)
curve("arc", [(*polar(1.78, -0.9 * k / 24 * -1), 0.01) for k in range(25)], 0.028, glow(CYAN2, 6), parent=hand)
ball(0.075, glow(WHITE, 6), hand, (1.78, 0, 0.01), 16)
# envelope em pé
EW, EH = 2.3, 1.45
env = empty((0, 0, 0.12))
env.rotation_euler = (math.pi / 2, 0, 0)
x, h = EW / 2, EH
slab([(-x, 0), (x, 0), (x, h), (-x, h)], -0.2, -0.16, holo_metal(M_NAVY, ACCENT, 0.07), env, 0.01)
slab([(-x, h), (x, h), (0, h + 0.82)], -0.2, -0.17, holo_metal(M_NAVY, ACCENT, 0.05), env, 0.01)
em = glow(ACCENT, 3.4)
line([(-x, h), (0, h + 0.82), (x, h)], -0.165, 0.012, em, env, cyclic=False)
slab([(-x, 0), (x, 0), (x, h), (0, h * 0.46), (-x, h)], 0.16, 0.2, holo_metal(M_BLUE, ACCENT, 0.10), env, 0.015)
line([(-x, 0), (x, 0), (x, h), (0, h * 0.46), (-x, h)], 0.204, 0.014, em, env)
for sx in (-1, 1):
    curve("fold", [(sx * x, 0, 0.205), (sx * 0.24, h * 0.42, 0.205)], 0.008, glow(CYAN2, 1.6), parent=env)
seal = gear(0.36, 0.2, 0.28, env)
seal.location = (0, h * 0.46, 0)
# folha da edição
SW, SH = 1.86, 2.3


def sheet():
    e = empty()
    e.rotation_euler = (math.pi / 2, 0, 0)
    pl = cut(SW, SH, 0.16)
    slab(pl, -0.02, 0, emissive("Sh", SURF, 1.3, base=(0.002, 0.006, 0.02), rough=0.8), e, 0)
    line(pl, 0.003, 0.012, glow(CYAN2, 3.6), e)
    text("MONIXING", 0.235, glow(SILVER, 2.0), e, (0, 0.88, 0.004), kind="display", outline=True, spacing=1.1)
    text("DAILY", 0.12, glow(CYAN2, 2.0), e, (0, 0.67, 0.004), spacing=1.6)
    curve("r", [(-0.8, 0.54, 0.004), (0.8, 0.54, 0.004)], 0.006, glow(ACCENT, 2.5), parent=e)
    slab([(-0.8, 0.42), (-0.05, 0.42), (-0.05, -0.1), (-0.8, -0.1)], 0.0, 0.004, glow(ACCENT, 0.35), e, 0)
    slab(ngon(24, 0.1), 0.004, 0.006, glow(AMBER, 1.6), e, 0).location = (-0.24, 0.26, 0)
    curve("mt", [(-0.74, -0.04, 0.008), (-0.54, 0.2, 0.008), (-0.42, 0.07, 0.008), (-0.3, 0.16, 0.008), (-0.11, -0.04, 0.008)], 0.011, glow(WHITE, 1.6), parent=e)
    dim = glow((0.35, 0.44, 0.58), 0.8)
    for j, (x0, w) in enumerate(((0.08, 0.72), (0.08, 0.6), (0.08, 0.72), (0.08, 0.42))):
        curve("l", [(x0, 0.36 - 0.14 * j, 0.004), (x0 + w, 0.36 - 0.14 * j, 0.004)], 0.018, dim, parent=e)
    for j, w in enumerate((1.6, 1.45, 1.6, 0.9)):
        curve("l", [(-0.8, -0.28 - 0.16 * j, 0.004), (-0.8 + w, -0.28 - 0.16 * j, 0.004)], 0.018, dim, parent=e)
    return e


sheets = [sheet() for _ in range(2)]
beam_m = glow(CYAN2, 1.0, 0.10)


def update(t):
    hand.rotation_euler = (0, 0, math.pi / 2 - TAU * t)
    env.location.z = 0.12 + 0.03 * math.sin(TAU * t)
    seal.rotation_euler = (0, 0, -TAU * 0.3 * t)
    for k, e in enumerate(sheets):
        # u em 0..2: sobe e se mostra no primeiro ciclo, segue viagem no começo do segundo
        u = t + k
        rise, go = seg(u, 0.22, 0.62), seg(u, 1.0, 1.34)
        z = 0.12 + 1.18 - 0.5 + 0.03 * math.sin(TAU * t) + 1.18 * rise + 0.04 * math.sin(TAU * t) * rise + 3.0 * go
        e.location = (0, -0.35 * go, z)
        e.scale = tiny((0.6 + 0.4 * rise) * (1 - 0.55 * go) * seg(u, 0.16, 0.22) * (1 - seg(u, 1.30, 1.36)))
        e.rotation_euler = (math.pi / 2 - 0.06 * rise, 0.5 * go, 0.10 * math.sin(TAU * t) * rise * (1 - go))


run(update)
