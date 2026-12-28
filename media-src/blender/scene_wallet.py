"""Cena 12 — "Carteira em fatias": cabeçalho de /carteira.
Recriação, em alta resolução e com a identidade do site, da animação enviada pelo dono da Monixing: quatro fatias
metálicas giram em volta de um núcleo facetado, sobre um mostrador. Cada fatia é uma classe de investimento.
Camada holográfica: contorno projetado acima de cada fatia, linhas de varredura, etiquetas, grade do site e a
engrenagem da Monixing em volta da moeda. As fatias são ilustrativas: não trazem percentual nem recomendação.
Loop sem emenda: uma volta inteira por ciclo.
Uso: python scene_wallet.py <saida> [frame_ini frame_fim] [--preview]"""
import math
import os
import sys
import tempfile

import bpy

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from common import ACCENT, GOOD, area_light, args_out, camera, curve, emissive, glossy_floor, metal, reset

FRAMES = 120
args, PREVIEW = args_out()
s = reset(FRAMES, res=(640, 360) if PREVIEW else (1600, 900), samples=12 if PREVIEW else 10)
s.cycles.denoising_quality, s.cycles.denoising_prefilter = "HIGH", "ACCURATE"  # sem granulado nas faces lisas
s.cycles.transparent_max_bounces = 6
TAU = 2 * math.pi
CYAN2, SILVER = (0.205, 0.65, 0.98), (0.69, 0.76, 0.85)  # #7dd3fc, #d9e2ee


def mono():
    from fontTools.ttLib import TTFont
    n = "jetbrains-mono-latin-700-normal"
    f = TTFont(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../node_modules/@fontsource/jetbrains-mono/files", n + ".woff"))
    f.flavor = None
    dst = os.path.join(tempfile.mkdtemp(), n + ".ttf")
    f.save(dst)
    return bpy.data.fonts.load(dst)


MONO = mono()


def empty(name, loc=(0, 0, 0), parent=None):
    o = bpy.data.objects.new(name, None)
    s.collection.objects.link(o)
    o.location, o.parent = loc, parent
    return o


def slab(pts, z0, z1, mat, parent, bevel=0.03, hole=None):
    """Peça deitada (plano XY) a partir de um contorno; com hole, vira anel."""
    import bmesh
    n = len(pts)
    v, f = [], []
    for z in (z0, z1):
        v += [(x, y, z) for x, y in pts]
        if hole:
            v += [(x, y, z) for x, y in hole]
    if hole:
        m = 2 * n
        for k in range(n):
            j = (k + 1) % n
            f += [(k, j, n + j, n + k), (m + j, m + k, m + n + k, m + n + j), (j, k, m + k, m + j), (n + k, n + j, m + n + j, m + n + k)]
    else:
        f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [((k + 1) % n, k, n + k, n + (k + 1) % n) for k in range(n)]
    me = bpy.data.meshes.new("slab")
    me.from_pydata(v, [], f)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(30))
    o = bpy.data.objects.new("slab", me)
    s.collection.objects.link(o)
    me.materials.append(mat)
    if bevel:
        b = o.modifiers.new("b", "BEVEL")
        b.width, b.segments, b.limit_method, b.angle_limit = bevel, 3, "ANGLE", math.radians(40)
        b.harden_normals = True
    o.parent = parent
    return o


def holo_metal(name, color, glow, base_em):
    """Metal do site com linhas de varredura horizontais acesas, como um holograma sólido."""
    m = metal(name, color, rough=0.2)
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    p.inputs["Emission Color"].default_value = (*glow, 1)
    tc, sep = nt.nodes.new("ShaderNodeTexCoord"), nt.nodes.new("ShaderNodeSeparateXYZ")
    mul, sn, ma = (nt.nodes.new("ShaderNodeMath") for _ in range(3))
    mul.operation, sn.operation, ma.operation = "MULTIPLY", "SINE", "MULTIPLY_ADD"
    mul.inputs[1].default_value = TAU * 17
    ma.inputs[1].default_value, ma.inputs[2].default_value = base_em * 0.8, base_em
    ma.use_clamp = False
    nt.links.new(tc.outputs["Object"], sep.inputs[0])
    nt.links.new(sep.outputs["Z"], mul.inputs[0])
    nt.links.new(mul.outputs[0], sn.inputs[0])
    nt.links.new(sn.outputs[0], ma.inputs[0])
    nt.links.new(ma.outputs[0], p.inputs["Emission Strength"])
    return m


polar = lambda r, a: (r * math.cos(a), r * math.sin(a))
R0, R1, H = 0.95, 2.05, 0.62
GAP = 0.11


def sector(a0, a1, r0, r1, n=48):
    return [polar(r1, a0 + (a1 - a0) * k / n) for k in range(n + 1)] + [polar(r0, a1 + (a0 - a1) * k / n) for k in range(n + 1)]


# (peso visual, cor do metal, cor da luz, brilho, etiqueta)
SLICES = [
    (0.37, (0.01, 0.52, 0.27), GOOD, 0.20, "RENDA FIXA"),
    (0.17, (0.03, 0.075, 0.18), ACCENT, 0.05, "EXTERIOR"),
    (0.21, (0.03, 0.36, 0.78), ACCENT, 0.17, "AÇÕES"),
    (0.25, (0.55, 0.64, 0.76), CYAN2, 0.11, "FIIs"),
]
plate_m = metal("Plate", (0.35, 0.45, 0.58), rough=0.3)
edge = emissive("Edge", CYAN2, 2.6, base=(0, 0, 0))
ring = empty("ring")
items = []
a = 0.0
for w, col, glow, em, name in SLICES:
    a0, a1 = a + GAP / 2, a + w * TAU - GAP / 2
    a += w * TAU
    g = empty("slice", parent=ring)
    slab(sector(a0, a1, R0, R1), 0.1, 0.1 + H, holo_metal("M" + name, col, glow, em), g)
    slab(sector(a0, a1, R0, R1), 0.0, 0.045, plate_m, g, 0.012)
    lit = emissive("Lit", glow, 5, base=(0, 0, 0))
    out = [(x, y, 0.072) for x, y in sector(a0, a1, R0 + 0.01, R1 - 0.01)]
    curve("under", out, 0.014, lit, cyclic=True, parent=g)
    curve("top", [(x, y, 0.1 + H + 0.003) for x, y in sector(a0 + 0.012, a1 - 0.012, R0 + 0.025, R1 - 0.025)], 0.007, edge, cyclic=True, parent=g)
    curve("arc", [(*polar(R1 - 0.14, a0 + 0.1 + (a1 - a0 - 0.2) * k / 40), 0.1 + H + 0.006) for k in range(41)], 0.012, emissive("Arc", (0.85, 0.95, 1), 3, base=(0, 0, 0)), parent=g)
    # holograma: contorno projetado acima da fatia, com feixes nos cantos
    ghost = empty("ghost", parent=g)
    ghm = emissive("Ghost", glow, 2.2, base=(0, 0, 0), alpha=0.55)
    curve("gh", [(x, y, 0) for x, y in sector(a0 + 0.03, a1 - 0.03, R0 + 0.1, R1 - 0.1)], 0.006, ghm, cyclic=True, parent=ghost)
    slab(sector(a0 + 0.03, a1 - 0.03, R0 + 0.1, R1 - 0.1), -0.002, 0.002, emissive("GhFill", glow, 0.5, base=(0, 0, 0), alpha=0.10), ghost, 0)
    # etiqueta sempre de frente para a câmera
    tag = empty("tag")
    c = bpy.data.curves.new("txt", "FONT")
    c.body, c.size, c.font, c.align_x, c.align_y, c.space_character = name, 0.165, MONO, "CENTER", "CENTER", 1.1
    t = bpy.data.objects.new("txt", c)
    s.collection.objects.link(t)
    t.data.materials.append(emissive("Txt", (0.81, 0.9, 1.0), 1.6, base=(0, 0, 0)))
    t.parent = tag
    hw = 0.064 * len(name) + 0.09
    pl = [(-hw, 0.14), (hw - 0.08, 0.14), (hw, 0.06), (hw, -0.14), (-hw + 0.08, -0.14), (-hw, -0.06)]
    slab(pl, -0.03, -0.02, emissive("Pl", (0.0037, 0.0116, 0.037), 1.0, base=(0, 0, 0), rough=1.0, alpha=0.85), tag, 0)
    curve("ple", [(x, y, -0.012) for x, y in pl], 0.008, lit, cyclic=True, parent=tag)
    stem = curve("stem", [(0, 0, 0), (0, 0, 1)], 0.006, ghm)
    items.append({"g": g, "ghost": ghost, "tag": tag, "stem": stem, "mid": (a0 + a1) / 2})

# ── Moeda de R$ em pé, com a engrenagem da Monixing em volta ──
AMBER = (0.98, 0.62, 0.10)
CR, CT, CZ = 0.54, 0.065, 1.0  # raio, meia espessura e altura do centro
circle = lambda r, z, n=128: [(*polar(r, TAU * k / n), z) for k in range(n)]
coin = empty("coin", (0, 0, CZ))       # gira em torno da vertical
disc = empty("disc", parent=coin)      # deixa a moeda em pé
disc.rotation_euler = (math.pi / 2, 0, 0)
WARM = (1.0, 0.40, 0.03)  # emissão alaranjada: compensa o reflexo verde e azul das fatias
gold = metal("Gold", (0.95, 0.48, 0.07), rough=0.24, emission=WARM, strength=0.34)
gold_dark = metal("GoldDark", (0.55, 0.20, 0.02), rough=0.42, emission=WARM, strength=0.20)
gold_lit = emissive("GoldLit", (1.0, 0.70, 0.22), 2.6, base=(0, 0, 0))
serr = [polar(CR * (1.0 if k % 4 < 2 else 0.972), TAU * k / 240) for k in range(240)]  # borda serrilhada
slab(serr, -CT * 0.8, CT * 0.8, gold_dark, disc, 0)
rim, rim_in = [polar(CR * 0.985, TAU * k / 128) for k in range(128)], [polar(CR * 0.83, TAU * k / 128) for k in range(128)]
slab(rim, -CT, CT, gold, disc, 0.01, hole=rim_in)
for side in (0, 1):  # as duas faces são iguais: R$ sempre legível
    face = empty("face", parent=disc)
    face.rotation_euler = (0, math.pi * side, 0)
    curve("fr", circle(CR * 0.83, CT + 0.002), 0.007, gold_lit, cyclic=True, parent=face)
    curve("fo", circle(CR * 0.97, CT + 0.001), 0.005, gold_lit, cyclic=True, parent=face)
    c = bpy.data.curves.new("rs", "FONT")
    c.body, c.size, c.font, c.align_x, c.align_y, c.extrude, c.bevel_depth = "R$", 0.50, MONO, "CENTER", "CENTER", 0.018, 0.004
    o = bpy.data.objects.new("rs", c)
    s.collection.objects.link(o)
    o.data.materials.append(emissive("RS", (1.0, 0.80, 0.42), 1.5, base=(0.5, 0.3, 0.06)))
    o.parent, o.location = face, (0, 0, CT * 0.8 + 0.018)
# base de luz que sustenta a moeda
curve("orb", circle(0.58, 0.2), 0.011, edge, cyclic=True)
curve("orb2", circle(0.4, 0.2), 0.007, gold_lit, cyclic=True)
G = 0.78 / 29.9
gp = [polar(r * G, TAU * t / 10 + math.radians(da)) for t in range(10) for da, r in ((-10.8, 25), (-6.84, 29.9), (6.84, 29.9), (10.8, 25))]
gh = [(x * 18.9 * G / math.hypot(x, y), y * 18.9 * G / math.hypot(x, y)) for x, y in gp]
gear = empty("gear")
slab(gp, 0.02, 0.12, metal("Gear", (0.02, 0.28, 0.16), rough=0.26, emission=GOOD, strength=0.1), gear, 0.008, hole=gh)
curve("ge", [(x, y, 0.124) for x, y in gp], 0.007, emissive("GE", (0.2, 0.95, 0.55), 2.6, base=(0, 0, 0)), cyclic=True, parent=gear)

# ── Mostrador ──
dial = emissive("Dial", ACCENT, 1.0, base=(0, 0, 0))
curve("d1", circle(2.62, 0.0), 0.008, dial, cyclic=True)
curve("d2", circle(2.26, 0.0), 0.004, emissive("D2", ACCENT, 0.5, base=(0, 0, 0)), cyclic=True)
for k in range(120):
    big = k % 10 == 0
    x, y = polar(1, TAU * k / 120)
    curve("tk", [(x * 2.46, y * 2.46, 0), (x * (2.58 if big else 2.51), y * (2.58 if big else 2.51), 0)], 0.013 if big else 0.007, edge if big else dial)
sweep = empty("sweep")
curve("sw", [(*polar(2.62, 0.7 * k / 24), 0.0) for k in range(25)], 0.02, emissive("SW", CYAN2, 6, base=(0, 0, 0)), parent=sweep)
grid = emissive("Grid", ACCENT, 0.07, base=(0, 0, 0))
for k in range(-12, 13):
    curve("gx", [(k * 0.8, -5, -0.028), (k * 0.8, 11, -0.028)], 0.005, grid)
    curve("gy", [(-10, k * 0.8 + 3, -0.028), (10, k * 0.8 + 3, -0.028)], 0.005, grid)
bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, -0.035))
bpy.context.active_object.data.materials.append(glossy_floor(rough=0.34))

area_light((-4, -4, 6), (0, 0, 0.4), 520, 4.5, color=(0.9, 0.95, 1.0))
area_light((5, 3, 4), (0, 0, 0.5), 420, 3, color=(0.4, 0.75, 1.0), glossy=False)
area_light((-3, 5, 3), (0, 0, 0.5), 260, 3, color=(0.4, 0.8, 0.9), glossy=False)
CAM = (0.0, -7.6, 5.4)
cam = camera(CAM, (0.0, -0.05, 0.3), lens=39)


def update(f):
    t = ((f - 1) % FRAMES) / FRAMES
    rot = 0.6 - TAU * t
    ring.rotation_euler = (0, 0, rot)
    for k, it in enumerate(items):
        lift = 0.06 + 0.06 * math.sin(TAU * (2 * t + k / 4))
        it["g"].location = (0, 0, lift)
        gz = 0.1 + H + 0.22 + 0.05 * math.sin(TAU * (2 * t + k / 4 + 0.2))
        it["ghost"].location = (0, 0, gz)
        x, y = polar(1.72, it["mid"] + rot)
        z0, z1 = lift + gz, lift + gz + 0.22
        it["tag"].location = (x, y, z1 + 0.13)
        it["tag"].rotation_euler = cam.rotation_euler
        it["stem"].location, it["stem"].scale = (x, y, z0), (1, 1, z1 - z0)
    th = 0.7 + TAU * t
    coin.rotation_euler = (0, 0, th - 0.32 * math.sin(2 * th))  # demora mais com o R$ de frente, passa rápido de lado
    coin.location = (0, 0, CZ + 0.03 * math.sin(TAU * 2 * t))
    gear.rotation_euler = (0, 0, TAU * 0.4 * t)
    sweep.rotation_euler = (0, 0, TAU * t)


if len(args) >= 3:
    for f in range(int(args[1]), int(args[2]) + 1):
        if os.path.exists(f"{args[0]}/f{f:04d}.png"):
            continue
        s.frame_set(f)
        update(f)
        s.render.filepath = f"{args[0]}/f{f:04d}.png"
        bpy.ops.render.render(write_still=True)
