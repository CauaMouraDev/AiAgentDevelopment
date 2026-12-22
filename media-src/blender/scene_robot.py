"""Cena 11 — "O assistente que organiza suas contas": FinAgent (/agente).
Contas bagunçadas ("R$" com interrogação) chegam voando; o robô lê cada uma; a interrogação vira um visto verde e a
conta pousa na pilha arrumada. Dúvida de dinheiro → IA → resolvido.
Identidade do site: a cabeça é o escudo hexagonal do FinAgent (anéis ciano e neurônios em órbita), o peito leva a
engrenagem de 10 dentes com o diamante da Monixing, o nome aparece em contorno na base e as contas são os cartões
escuros do site. Cores de app/globals.css; fontes Space Grotesk e JetBrains Mono (de node_modules, via fonttools).
Loop sem emenda: as contas são iguais e cada uma avança exatamente um lugar na fila por ciclo.
Uso: python scene_robot.py <saida> [frame_ini frame_fim] [--preview]"""
import math
import os
import sys
import tempfile

import bpy
from mathutils import Euler, Vector

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from common import ACCENT, BAD, GOOD, area_light, args_out, camera, curve, emissive, glossy_floor, metal, reset

FRAMES = 96
args, PREVIEW = args_out()
s = reset(FRAMES, res=(640, 360) if PREVIEW else (1280, 720), samples=10 if PREVIEW else 20)
TAU = 2 * math.pi


def font(pkg, name):
    from fontTools.ttLib import TTFont
    src = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../node_modules/@fontsource", pkg, "files", name + ".woff")
    f = TTFont(src)
    f.flavor = None
    dst = os.path.join(tempfile.mkdtemp(), name + ".ttf")
    f.save(dst)
    return bpy.data.fonts.load(dst)


DISPLAY = font("space-grotesk", "space-grotesk-latin-700-normal")
MONO = font("jetbrains-mono", "jetbrains-mono-latin-700-normal")


def plastic(name, color, rough=0.3, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Roughness"].default_value = rough
    if coat and "Coat Weight" in p.inputs:
        p.inputs["Coat Weight"].default_value = coat
    return m


def empty(name, loc=(0, 0, 0), parent=None):
    o = bpy.data.objects.new(name, None)
    s.collection.objects.link(o)
    o.location, o.parent = loc, parent
    return o


def rbox(loc, size, bevel, mat, parent, seg=8):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0))
    o = bpy.context.active_object
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.location = loc
    b = o.modifiers.new("b", "BEVEL")
    b.width, b.segments = bevel, seg
    for p in o.data.polygons:
        p.use_smooth = True
    o.data.materials.append(mat)
    o.parent = parent
    return o


def ball(loc, scale, mat, parent):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=48, ring_count=24, location=loc)
    o = bpy.context.active_object
    o.scale, o.parent = scale, parent
    for p in o.data.polygons:
        p.use_smooth = True
    o.data.materials.append(mat)
    return o


def text(body, size, mat, parent, loc, extrude=0.01, face=None, outline=False, spacing=1.0):
    c = bpy.data.curves.new("txt", "FONT")
    c.body, c.size, c.extrude, c.align_x, c.align_y = body, size, extrude, "CENTER", "CENTER"
    c.font, c.space_character = face or DISPLAY, spacing
    c.bevel_depth = size * (0.017 if outline else 0.01)
    if outline:  # como o nome no topo do site: só o contorno
        c.fill_mode, c.extrude = "NONE", 0
    o = bpy.data.objects.new("txt", c)
    s.collection.objects.link(o)
    o.data.materials.append(mat)
    o.location, o.rotation_euler, o.parent = loc, (math.pi / 2, 0, 0), parent
    return o


def prism(pts, depth, mat, parent, loc=(0, 0, 0), bevel=0.03, hole=None):
    """Placa vertical (plano XZ) a partir de um contorno; com hole, vira um anel."""
    n = len(pts)
    v, f = [], []
    for y in (-depth / 2, depth / 2):
        v += [(x, y, z) for x, z in pts]
        if hole:
            v += [(x, y, z) for x, z in hole]
    if hole:
        m = 2 * n
        for k in range(n):
            j = (k + 1) % n
            f += [(k, j, n + j, n + k), (m + j, m + k, m + n + k, m + n + j), (j, k, m + k, m + j), (n + k, n + j, m + n + j, m + n + k)]
    else:
        f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [((k + 1) % n, k, n + k, n + (k + 1) % n) for k in range(n)]
    me = bpy.data.meshes.new("prism")
    me.from_pydata(v, [], f)
    me.update()
    o = bpy.data.objects.new("prism", me)
    s.collection.objects.link(o)
    me.materials.append(mat)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    if bevel:
        b = o.modifiers.new("b", "BEVEL")
        b.width, b.segments, b.limit_method = bevel, 3, "ANGLE"
    o.location, o.parent = loc, parent
    return o


hexa = lambda r: [(r * math.sin(TAU * k / 6), r * math.cos(TAU * k / 6)) for k in range(6)]
circ = lambda r, y, a=0.0, b=TAU, n=72: [(r * math.sin(a + (b - a) * k / n), y, r * math.cos(a + (b - a) * k / n)) for k in range(n + 1)]
ring3 = lambda pts, y: [(x, y, z) for x, z in pts]

# Paleta do site em linear
NAVY, SURF, SILVER = (0.035, 0.10, 0.27), (0.0037, 0.0116, 0.037), (0.69, 0.76, 0.85)
CYAN2 = (0.205, 0.65, 0.98)  # #7dd3fc
steel = metal("Steel", (0.10, 0.22, 0.46), rough=0.26)
dark = metal("Dark", NAVY, rough=0.3)
glass = plastic("Visor", (0.003, 0.007, 0.018), rough=0.3, coat=0.25)
edge_m = emissive("EdgeM", (0.42, 0.72, 0.98), 1.3, base=(0, 0, 0))
glow = emissive("Glow", ACCENT, 5, base=(0, 0, 0))
eye_m = emissive("Eye", CYAN2, 5, base=(0, 0, 0))
soft = emissive("Soft", ACCENT, 1.4, base=(0, 0, 0))

bot = empty("bot", (0.95, 0.75, 1.35))
head = empty("head", (0, 0, 1.0), bot)
HR = 0.78
prism(hexa(HR), 0.62, dark, head, bevel=0.07)
prism(hexa(HR * 0.93), 0.1, steel, head, (0, -0.32, 0), 0.02, hole=hexa(HR * 0.8))
curve("hexedge", ring3(hexa(HR * 0.955), -0.372), 0.012, edge_m, cyclic=True, parent=head)
for x, z in hexa(HR * 0.865):  # parafusos do escudo
    ball((x, -0.375, z), (0.026, 0.02, 0.026), eye_m, head)
bpy.ops.mesh.primitive_cylinder_add(radius=0.55, depth=0.12, vertices=96, location=(0, -0.33, 0), rotation=(math.pi / 2, 0, 0))
vis = bpy.context.active_object
vis.data.materials.append(glass)
vis.parent = head
curve("r1", circ(0.55, -0.395)[:-1], 0.017, glow, cyclic=True, parent=head)
arcs = empty("arcs", (0, 0, 0), head)
for k in range(3):
    curve("arc", circ(0.475, -0.4, TAU * k / 3, TAU * k / 3 + 1.25, 24), 0.011, edge_m, parent=arcs)
eyes = [ball((sx * 0.17, -0.41, 0.05), (0.07, 0.02, 0.11), eye_m, head) for sx in (-1, 1)]
curve("smile", [(0.12 * math.sin(a), -0.41, -0.13 - 0.05 * math.cos(a)) for a in [math.radians(v) for v in range(-65, 66, 10)]], 0.015, eye_m, parent=head)

# neurônios em órbita, como elétrons: voltas inteiras por ciclo
neurons = []
for k in range(9):
    o = ball((0, 0, 0), (0.03 + 0.006 * (k % 3),) * 3, eye_m, head)
    neurons.append((o, 0.93 + 0.05 * (k % 3), math.pi * k / 9 + 0.2, TAU * k * 0.382, 1 if k % 3 else -1))

# corpo: placa em escudo com a engrenagem da Monixing
body = [(-0.42, 0.34), (0.42, 0.34), (0.56, 0.14), (0.42, -0.36), (0.2, -0.56), (-0.2, -0.56), (-0.42, -0.36), (-0.56, 0.14)]
prism(body, 0.56, dark, bot, (0, 0, -0.12), 0.09)
curve("bodyedge", [(x * 0.9, -0.29, z * 0.88 - 0.13) for x, z in body], 0.01, edge_m, cyclic=True, parent=bot)
bpy.ops.mesh.primitive_cylinder_add(radius=0.15, depth=0.3, vertices=48, location=(0, 0, 0.27))
bpy.context.active_object.data.materials.append(steel)
bpy.context.active_object.parent = bot
green, gdark = metal("GearM", (0.02, 0.28, 0.16), rough=0.28, emission=GOOD, strength=0.12), emissive("Coin", GOOD, 0.35, base=(0.0, 0.05, 0.025))
gline = emissive("GLine", (0.2, 0.95, 0.55), 3.2, base=(0, 0, 0))
gear = empty("gear", (0, -0.33, -0.14), bot)
G = 0.29 / 29.9
gp = []
for t in range(10):
    c0 = TAU * t / 10
    for da, r in ((-10.8, 25), (-6.84, 29.9), (6.84, 29.9), (10.8, 25)):
        gp.append(((r * G) * math.sin(c0 + math.radians(da)), (r * G) * math.cos(c0 + math.radians(da))))
gh = [(18.9 * G * x / math.hypot(x, z), 18.9 * G * z / math.hypot(x, z)) for x, z in gp]
prism(gp, 0.07, green, gear, bevel=0.006, hole=gh)
curve("gedge", ring3(gp, -0.038), 0.0045, gline, cyclic=True, parent=gear)
bpy.ops.mesh.primitive_cylinder_add(radius=18.9 * G, depth=0.05, vertices=64, location=(0, -0.325, -0.14), rotation=(math.pi / 2, 0, 0))
bpy.context.active_object.data.materials.append(gdark)
bpy.context.active_object.parent = bot
curve("coinr", [(x, -0.36, z - 0.14) for x, _, z in circ(16.4 * G, 0)[:-1]], 0.007, gline, cyclic=True, parent=bot)
prism([(0, 0.095), (0.055, 0), (0, -0.095), (-0.055, 0)], 0.03, emissive("Dia", (0.6, 1.0, 0.8), 2.6, base=(0, 0, 0)), bot, (0, -0.365, -0.14), 0)
hands = []
for _ in range(2):
    h = empty("hand", (0, 0, 0), bot)
    prism(hexa(0.15), 0.2, dark, h, bevel=0.035)
    curve("he", ring3(hexa(0.135), -0.106), 0.009, glow, cyclic=True, parent=h)
    hands.append(h)

# base com o nome em contorno, cantos chanfrados como os botões do site
PLW, PLH = 0.98, 0.2
plinth = [(-PLW, PLH), (PLW - 0.14, PLH), (PLW, PLH - 0.14), (PLW, -PLH), (-PLW + 0.14, -PLH), (-PLW, -PLH + 0.14)]
base = empty("base", (0.95, 0.35, PLH))
prism(plinth, 0.8, dark, base, bevel=0.015)
curve("pe", ring3(plinth, -0.402), 0.009, glow, cyclic=True, parent=base)
text("MONIXING", 0.285, emissive("Name", SILVER, 1.9, base=(0, 0, 0)), base, (0, -0.412, 0), outline=True, spacing=1.12)

# ── Contas ──
paper_m = plastic("Card", SURF, rough=0.35, coat=0.5)
_p = paper_m.node_tree.nodes["Principled BSDF"].inputs
_p["Emission Color"].default_value, _p["Emission Strength"].default_value = (*SURF, 1), 1.0
ink = emissive("Muted", (0.35, 0.44, 0.58), 0.55, base=(0.1, 0.13, 0.18))
white = emissive("White", (0.81, 0.86, 0.94), 1.1, base=(0.3, 0.3, 0.3))
label = emissive("Label", CYAN2, 1.6, base=(0, 0, 0))
red_m, green_m = emissive("Red", BAD, 1.1, base=(0.5, 0.05, 0.05)), emissive("Green", GOOD, 1.2, base=(0.0, 0.3, 0.1))
sign = emissive("Sign", (0.0015, 0.0033, 0.008), 1, base=(0.0015, 0.0033, 0.008))
PW, PH = 0.98, 1.28


CARD = [(-PW / 2, PH / 2), (PW / 2 - 0.16, PH / 2), (PW / 2, PH / 2 - 0.16), (PW / 2, -PH / 2), (-PW / 2, -PH / 2)]


def disc(mat, parent, loc, r=0.27):
    return prism(hexa(r), 0.05, mat, parent, loc, 0.012)


def bill():
    root = empty("bill")
    prism(CARD, 0.02, paper_m, root, bevel=0)
    curve("ce", ring3(CARD, -0.012), 0.009, glow, cyclic=True, parent=root)
    text("CONTA", 0.115, label, root, (-0.22, -0.016, PH / 2 - 0.16), 0.002, face=MONO, spacing=1.15)
    rbox((0, -0.012, PH / 2 - 0.27), (PW - 0.14, 0.008, 0.008), 0.002, soft, root, 1)
    text("R$", 0.42, white, root, (0, -0.016, 0.13), 0.004)
    for k, w in enumerate((0.74, 0.6, 0.36)):
        rbox((-(0.74 - w) / 2, -0.012, -0.17 - 0.12 * k), (w, 0.01, 0.04), 0.004, ink, root, 2)
    q, c = empty("q", (0.36, -0.05, -0.46), root), empty("c", (0.36, -0.05, -0.46), root)
    disc(red_m, q, (0, 0, 0))
    text("?", 0.42, sign, q, (0, -0.035, 0))
    disc(green_m, c, (0, 0, 0))
    curve("chk", [(-0.12, -0.04, 0.0), (-0.03, -0.04, -0.095), (0.13, -0.04, 0.105)], 0.03, sign, parent=c)
    return root, q, c


N = 3
bills = [bill() for _ in range(N)]
START, SCAN, DESK = Vector((-4.7, 0.6, 2.7)), Vector((-0.78, -0.35, 1.3)), Vector((2.72, -0.1, 0.0))
STACK = 7
tray = [(1.0 * PW * a, 0.86 * PH * b) for a, b in ((-0.5, 0.62), (0.5, 0.62), (0.68, 0), (0.5, -0.62), (-0.5, -0.62), (-0.68, 0))]
te = empty("tray", tuple(DESK + Vector((0, 0, 0.0))))
curve("trayedge", [(x, y, 0.0) for x, y in tray], 0.012, glow, cyclic=True, parent=te)
for k in range(STACK):  # pilha pronta, com as contas deitadas e resolvidas
    r, q, c = bill()
    r.location = DESK + Vector((0.012 * math.sin(k * 2.1), 0.012 * math.cos(k * 1.7), 0.05 + 0.045 * k))
    r.rotation_euler = (-math.pi / 2, 0, 0.03 * math.sin(k * 3.3))
    q.scale = (0.001,) * 3
    if k < STACK - 1:
        c.scale = (0.001,) * 3
TOPZ = DESK + Vector((0, 0, 0.05 + 0.045 * STACK))

sm = lambda v: (lambda t: t * t * (3 - 2 * t))(max(0.0, min(1.0, v)))
A, B = 0.42, 0.55  # trecho do percurso em que a conta fica parada diante do robô


def pose(u):
    """Posição, rotação e estado (0 dúvida → 1 resolvida) de uma conta no percurso 0..1."""
    if u < A:
        t = sm((u / A) ** 1.8)  # chega sem atropelar a conta anterior
        p = START.lerp(SCAN, t) + Vector((0, 0, 0.35 * math.sin(math.pi * t * 2) * (1 - t)))
        k = (1 - t)
        return p, Euler((-1.0 * k + 0.5 * math.sin(7 * k) * k, 2.3 * k, 1.5 * k * k + 0.12)), 0.0
    if u < B:
        t = (u - A) / (B - A)
        return SCAN + Vector((0, 0, 0.03 * math.sin(math.pi * t))), Euler((0, 0, 0.12)), sm((t - 0.45) / 0.3)
    t = sm((u - B) / (1 - B) / 0.86)
    p = SCAN.lerp(TOPZ, t) + Vector((0, -0.55 * math.sin(math.pi * t), 0.3 * math.sin(math.pi * t)))
    return p, Euler((-math.pi / 2 * sm((t - 0.35) / 0.65), 0, 0.12 * (1 - t))), 1.0


# feixe de leitura: lâmina de luz que desce pela conta
beam = curve("scan", [(-PW / 2 - 0.06, 0, 0), (PW / 2 + 0.06, 0, 0)], 0.018, emissive("Scan", (0.3, 0.9, 1.0), 12, base=(0, 0, 0)))
halo = curve("halo", [(0.46 * math.cos(TAU * j / 64), 0, 0.46 * math.sin(TAU * j / 64)) for j in range(64)], 0.016, emissive("Halo", GOOD, 6, base=(0, 0, 0)), cyclic=True)


def update(f):
    t = ((f - 1) % FRAMES) / FRAMES
    for i, (r, q, c) in enumerate(bills):
        p, e, k = pose((i + t) / N)
        r.location, r.rotation_euler = p, e
        pop = 1 + 0.5 * math.sin(math.pi * min(1, k)) if k < 1 else 1
        q.scale = (max(0.001, 1 - 1.6 * k),) * 3
        c.scale = (max(0.001, sm((k - 0.35) / 0.65) * pop),) * 3
    # a conta do meio (i=1) vai de u=1/3 a 2/3 no ciclo e fica parada entre u=A e u=B
    st = (t - (A * N - 1)) / ((B - A) * N)
    on = 0.0 < st < 0.5
    beam.hide_render = not on
    if on:
        beam.location = SCAN + Vector((0, -0.05, PH / 2 - PH * sm(st / 0.48)))
        beam.rotation_euler = (0, 0, 0.12)
    ring = (st - 0.5) / 0.35
    halo.hide_render = not (0 < ring < 1)
    if 0 < ring < 1:
        halo.location = SCAN + Vector((0.36, -0.1, -0.46))
        halo.scale = (0.5 + 1.1 * ring,) * 3
        halo.data.bevel_depth = 0.016 * (1 - ring)
    # robô: flutua, olha a conta chegando, lê e acompanha até a pilha
    bot.location.z = 1.35 + 0.045 * math.sin(TAU * t)
    look = -0.62 + 0.95 * (sm((t - 0.70) / 0.16) * (1 - sm((t - 0.88) / 0.12)))
    nod = 0.10 * sm(st / 0.1) * (1 - sm((st - 0.5) / 0.15)) if 0 < st < 1 else 0.0
    head.rotation_euler = (nod, 0.05 * math.sin(TAU * t), look)
    happy = sm((st - 0.5) / 0.12) * (1 - sm((st - 1.0) / 0.15))
    blink = 1 - 0.9 * max(0.0, 1 - abs(((t * FRAMES) % FRAMES) - 12) / 2.2)
    for sx, e in zip((-1, 1), eyes):
        e.scale = (0.07 + 0.02 * happy, 0.02, 0.11 * blink * (1 - 0.45 * happy))
    gear.rotation_euler = (0, TAU * 3 / 10 * t, 0)  # três dentes por ciclo: emenda exata
    arcs.rotation_euler = (0, TAU / 3 * t, 0)
    for o, r, tilt, ph, d in neurons:
        a = ph + d * TAU * t
        x, y, z = r * math.cos(a), 0.62 * r * math.sin(a), 0.34 * r * math.sin(a)
        px, pz = x * math.cos(tilt) - z * math.sin(tilt), x * math.sin(tilt) + z * math.cos(tilt)
        o.location = (px, y, pz)
        k = sm((math.hypot(px, pz) - 0.66) / 0.14) if y < 0 else 1.0  # some antes de cruzar o rosto
        o.scale = (max(0.001, (0.036) * k),) * 3
    hands[0].location = (-0.8 - 0.05 * math.sin(TAU * t), -0.52, 0.02 + 0.05 * math.sin(TAU * t + 0.6) + 0.18 * happy)
    hands[1].location = (0.8, -0.25, -0.05 + 0.05 * math.sin(TAU * t + 2.2) + 0.3 * happy)


bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, -0.03))
bpy.context.active_object.data.materials.append(glossy_floor(rough=0.2))
grid = emissive("Grid", ACCENT, 0.09, base=(0, 0, 0))
for k in range(-9, 10):
    curve("gx", [(k * 0.9, -4, -0.028), (k * 0.9, 9, -0.028)], 0.006, grid)
    curve("gy", [(-9, k * 0.9 + 3, -0.028), (9, k * 0.9 + 3, -0.028)], 0.006, grid)
area_light((-3.5, -5.5, 5.5), (0, 0, 1.2), 420, 4, color=(0.9, 0.95, 1.0))
area_light((4.5, 2.5, 4), (0.8, 0.5, 1.4), 330, 2.5, color=(0.35, 0.7, 1.0))
area_light((-4, 3, 3), (0, 0.5, 1.4), 180, 3, color=(0.55, 0.45, 1.0), glossy=False)
camera((-0.35, -8.8, 2.75), (0.12, 0, 1.36), lens=43, fstop=8)

if len(args) >= 3:
    for f in range(int(args[1]), int(args[2]) + 1):
        s.frame_set(f)
        update(f)
        s.render.filepath = f"{args[0]}/f{f:04d}.png"
        bpy.ops.render.render(write_still=True)
