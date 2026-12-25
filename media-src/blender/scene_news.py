"""Notícias — "O que está mexendo com o mercado": cartões de notícia orbitam o globo e cada um dispara um sinal
que chega ao planeta e se espalha. Os temas são assuntos, não manchetes: nada aqui finge ser notícia real."""
from holo import *

start()
stage()
dial(2.6)
Z, R = 1.62, 1.12
core = ball(R * 0.985, emissive("Sea", ACCENT, 0.05, base=(0.004, 0.02, 0.06), rough=0.3), loc=(0, 0, Z), seg_=64)
globe = empty((0, 0, Z))
land = glow(GOOD, 1.7)
import random
random.seed(11)
# massas de pontos hexagonais: textura abstrata de continentes, não um mapa
blobs = [(random.uniform(-0.9, 1.0), random.uniform(0, TAU), random.uniform(0.3, 0.62)) for _ in range(9)]
hexm = bpy.data.meshes.new("h")
hexm.from_pydata([(*p, 0) for p in ngon(6, 0.034)], [], [tuple(range(6))])
hexm.materials.append(land)
from mathutils import Vector
N = 1500
for k in range(N):
    y = 1 - 2 * (k + 0.5) / N
    a = k * 2.399963
    v = Vector((math.cos(a) * math.sqrt(1 - y * y), math.sin(a) * math.sqrt(1 - y * y), y))
    if any(v.angle(Vector((math.cos(lo) * math.cos(la), math.sin(lo) * math.cos(la), math.sin(la)))) < rr * (0.85 + 0.3 * math.sin(5 * a + lo)) for la, lo, rr in blobs):
        o = bpy.data.objects.new("d", hexm)
        bpy.context.scene.collection.objects.link(o)
        o.parent, o.location, o.rotation_euler = globe, v * R, v.to_track_quat("Z", "Y").to_euler()
gm = glow(ACCENT, 0.7)
for la in (-50, -25, 0, 25, 50):
    c = math.radians(la)
    line(ngon(96, R * math.cos(c) * 1.004), R * math.sin(c), 0.004, gm, globe)
for k in range(6):
    m = line(ngon(96, R * 1.004), 0, 0.004, gm, globe)
    m.rotation_euler = (math.pi / 2, 0, math.pi * k / 6)
orbit = line(ngon(128, 2.25), Z - 0.05, 0.006, glow(ACCENT, 1.4))
g = gear(0.62, 0.02, 0.14)
curve("axis", [(0, 0, 0.14), (0, 0, Z - R)], 0.02, glow(GOOD, 1.6))
cam = camera((0.0, -8.4, 4.0), (0.0, 0, 1.2), lens=39)
CARDS = [("JUROS", GOOD), ("CÂMBIO", ACCENT), ("EMPRESAS", AMBER), ("ECONOMIA", CYAN2)]
items = []
for k, (name, col) in enumerate(CARDS):
    e = empty()
    pl = cut(1.12, 0.74, 0.13)
    slab(pl, -0.03, -0.01, emissive("C", SURF, 1.0, base=(0, 0, 0), rough=1.0, alpha=0.93), e, 0)
    line(pl, 0, 0.009, glow(col, 4), e)
    text(name, 0.125, glow(WHITE, 1.7), e, (-0.47, 0.22, 0.002), align="LEFT")
    slab([(-0.47, 0.1), (-0.12, 0.1), (-0.12, -0.26), (-0.47, -0.26)], -0.008, 0, glow(col, 0.55), e, 0)
    curve("im", [(-0.43, -0.2, 0.004), (-0.33, -0.05, 0.004), (-0.26, -0.13, 0.004), (-0.16, 0.03, 0.004)], 0.009, glow(WHITE, 1.6), parent=e)
    for j, w in enumerate((0.5, 0.5, 0.32)):
        curve("ln", [(-0.04, 0.06 - 0.13 * j, 0), (-0.04 + w, 0.06 - 0.13 * j, 0)], 0.014, glow((0.35, 0.44, 0.58), 0.7), parent=e)
    ray = curve("ray", [(0, 0, 0), (0, 0, 1)], 0.006, glow(col, 1.6, 0.55))
    p = ball(0.05, glow(mixc(col, WHITE, 0.5), 7), seg_=16)
    rip = line(ngon(48, 1), 0, 0.03, glow(col, 5))
    items.append((e, ray, p, rip))


def update(t):
    globe.rotation_euler = (0, 0, TAU * t)
    g.rotation_euler = (0, 0, -TAU * 0.2 * t)
    for k, (e, ray, p, rip) in enumerate(items):
        a = -TAU * t + TAU * k / 4 + 0.5
        x, y = polar(2.25, a)
        z = Z + 0.16 * math.sin(TAU * (t + k / 4))
        e.location, e.rotation_euler = (x, y, z), cam.rotation_euler
        c = Vector((x, y, z))
        d = (c - Vector((0, 0, Z)))
        hit = Vector((0, 0, Z)) + d.normalized() * R
        s0 = c - d.normalized() * 0.3
        ray.location, ray.rotation_euler = hit, (s0 - hit).to_track_quat("Z", "Y").to_euler()
        ray.scale = (1, 1, (s0 - hit).length)
        u = (2 * t + k / 4) % 1
        p.location, p.scale = s0.lerp(hit, sm(u / 0.6)), tiny(1 if 0.02 < u < 0.6 else 0)
        w = (u - 0.58) / 0.42
        rip.hide_render = not 0 < w < 1
        if 0 < w < 1:
            rip.location, rip.rotation_euler = hit + d.normalized() * 0.012, d.to_track_quat("Z", "Y").to_euler()
            rip.scale, rip.data.bevel_depth = tiny(0.06 + 0.3 * w), 0.05 * (1 - w)


run(update)
