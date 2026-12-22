"""Cena 10 — "O ábaco que pensa": FinAgent (/agente).
A primeira máquina de calcular dinheiro encontra a IA: cada haste do ábaco é uma camada de uma rede neural e cada
conta é um neurônio. As contas se movem sozinhas e, quando encostam na barra (valem na conta), acendem e lançam
sinapses para as contas ativas da haste seguinte. O FinAgent pensa e mostra a conta.
As posições são números de verdade num soroban (1 conta de cinco em cima, 4 de um embaixo), sem significado de preço.
Loop sem emenda: A → B → C → A dentro do ciclo; tudo é função periódica do quadro.
Uso: python scene_finagent.py <saida> [frame_ini frame_fim] [--preview]"""
import math
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from common import ACCENT, AMBER, VIOLET, area_light, args_out, camera, curve, emissive, glossy_floor, metal, reset

FRAMES = 96
args, PREVIEW = args_out()
s = reset(FRAMES, res=(640, 360) if PREVIEW else (1280, 720), samples=10 if PREVIEW else 20)

STATES = ["318472694", "672936148", "946217583"]
RODS = len(STATES[0])
GAP = 0.62
BEAM, TOP, BOT = 2.02, 3.0, 0.12  # alturas da barra e da moldura
BR, BH = 0.27, 0.27  # raio e altura da conta


def frame_pt(i, z):
    """A moldura é uma fita curva: as hastes seguem um arco e giram aos poucos."""
    t = i - (RODS - 1) / 2
    x = t * GAP
    y = 0.05 * t * t - 0.04 * t
    lean = 0.05 * t
    return Vector((x, y + (z - 1.5) * lean, z + 0.05 * math.sin(t * 0.8)))


# ── Moldura ──
steel = metal("Steel", (0.10, 0.14, 0.2), rough=0.18)
edge = emissive("Edge", ACCENT, 3.2, base=(0, 0, 0))
ends = [i / 4 for i in range(-3, (RODS - 1) * 4 + 4)]
for z, w in ((TOP, 0.085), (BEAM, 0.05), (BOT, 0.085)):
    curve("rail", [frame_pt(i, z) for i in ends], w, steel)
    curve("railglow", [frame_pt(i, z) + Vector((0, -w - 0.004, w * 0.35)) for i in ends], 0.009, edge)
for i in (ends[0], ends[-1]):
    curve("side", [frame_pt(i, BOT), frame_pt(i, TOP)], 0.085, steel)
rod_m = emissive("Rod", (0.45, 0.75, 1.0), 0.7, base=(0.05, 0.08, 0.12))
for i in range(RODS):
    curve("rod", [frame_pt(i, BOT), frame_pt(i, TOP)], 0.014, rod_m)

# ── Contas ──
prof = [(0.035, -0.5), (0.5, -0.36), (0.93, -0.07), (1.0, 0.0), (0.93, 0.07), (0.5, 0.36), (0.035, 0.5)]
SEG = 48
verts, faces = [], []
for r, z in prof:
    verts += [(r * BR * math.cos(2 * math.pi * k / SEG), r * BR * math.sin(2 * math.pi * k / SEG), z * BH) for k in range(SEG)]
for a in range(len(prof) - 1):
    faces += [(a * SEG + k, a * SEG + (k + 1) % SEG, (a + 1) * SEG + (k + 1) % SEG, (a + 1) * SEG + k) for k in range(SEG)]


def digit_pos(d):
    """Altura de cada conta para o dígito d: [de cinco, um1..um4] e quais estão ativas."""
    five = d >= 5
    n = d % 5
    z = [BEAM + 0.06 + BH / 2 if five else TOP - 0.1 - BH / 2]
    for k in range(4):
        z.append(BEAM - 0.06 - BH / 2 - k * BH if k < n else BOT + 0.1 + BH / 2 + (3 - k) * BH)
    return z, [five] + [k < n for k in range(4)]


beads = []
for i in range(RODS):
    for k in range(5):
        me = bpy.data.meshes.new("bead")
        me.from_pydata(verts, [], faces)
        for p in me.polygons:
            p.use_smooth = True
        o = bpy.data.objects.new("bead", me)
        s.collection.objects.link(o)
        col = AMBER if k == 0 else ACCENT
        m = metal("Bead", (0.9, 0.62, 0.25) if k == 0 else (0.16, 0.34, 0.55), rough=0.16, emission=col, strength=0.1)
        me.materials.append(m)
        axis = frame_pt(i, TOP) - frame_pt(i, BOT)
        o.rotation_euler = axis.to_track_quat("Z", "Y").to_euler()
        # aro aceso no equador
        ring = curve("ring", [(BR * 1.012 * math.cos(2 * math.pi * j / 48), BR * 1.012 * math.sin(2 * math.pi * j / 48), 0) for j in range(48)], 0.009,
                     emissive("Ring", col, 1, base=(0, 0, 0)), cyclic=True, parent=o)
        beads.append({"i": i, "k": k, "o": o, "em": m.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"],
                      "ring": ring.data.materials[0].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"]})

# ── Sinapses: arcos entre contas de hastes vizinhas, com um impulso que viaja ──
links = []
pulse_me = None
for a in beads:
    for b in beads:
        if b["i"] != a["i"] + 1:
            continue
        col = AMBER if a["k"] == 0 or b["k"] == 0 else (ACCENT if (a["k"] + b["k"]) % 3 else VIOLET)
        m = emissive("Syn", col, 1, base=(0, 0, 0))
        c = curve("syn", [(0, 0, 0)] * 13, 0.007, m)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.027, segments=12, ring_count=8)
        d = bpy.context.active_object
        d.data.materials.append(emissive("Imp", (0.85, 0.97, 1.0), 14, base=(0, 0, 0)))
        links.append({"a": a, "b": b, "c": c, "d": d, "em": m.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"]})

SPAN = FRAMES / len(STATES)
smooth = lambda t: (lambda v: v * v * v * (v * (6 * v - 15) + 10))(max(0.0, min(1.0, t)))


def update(f):
    t = (f - 1) % FRAMES
    st = int(t // SPAN)
    local = t - st * SPAN
    for b in beads:
        cur, act0 = digit_pos(int(STATES[st][b["i"]]))
        nxt, act1 = digit_pos(int(STATES[(st + 1) % len(STATES)][b["i"]]))
        g = smooth((local - 11 - b["i"] * 1.15) / 10)  # a mudança corre da esquerda para a direita
        z = cur[b["k"]] + (nxt[b["k"]] - cur[b["k"]]) * g
        b["act"] = act0[b["k"]] * (1 - g) + act1[b["k"]] * g
        b["pos"] = frame_pt(b["i"], z)
        b["o"].location = b["pos"]
        b["em"].default_value = 0.04 + (0.6 if b["k"] == 0 else 0.55) * b["act"] ** 2
        b["ring"].default_value = 0.5 + 7 * b["act"] ** 2
    for n, l in enumerate(links):
        w = 0.0 if abs(l["a"]["k"] - l["b"]["k"]) > 2 else max(0.0, l["a"]["act"] * l["b"]["act"] * 1.6 - 0.6)
        on = w > 0.01
        for o in (l["c"], l["d"]):
            o.hide_render = not on
        if not on:
            continue
        p, q = l["a"]["pos"], l["b"]["pos"]
        bow = 0.34 + 0.07 * ((l["a"]["k"] * 3 + l["b"]["k"]) % 4)
        path = lambda u: p.lerp(q, u) + Vector((0, -BR * 0.85 - bow * math.sin(math.pi * u), 0.10 * math.sin(math.pi * u)))
        for j, pt in enumerate(l["c"].data.splines[0].points):
            pt.co = (*path(j / 12), 1)
        l["em"].default_value = 3.4 * w
        u = (3 * t / FRAMES - l["a"]["i"] * 0.31 + (n * 0.618) % 1 * 0.35) % 1  # impulso avança haste a haste
        l["d"].location = path(u)
        l["d"].scale = [w * math.sin(math.pi * u) ** 0.5 + 0.001] * 3


bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, -0.02))
bpy.context.active_object.data.materials.append(glossy_floor(rough=0.17))
area_light((-4, -5, 6), (0, 0, 1.5), 420, 5, color=(0.8, 0.88, 1.0))
area_light((5, 1, 5), (0, 0, 1.6), 260, 3, color=(1.0, 0.82, 0.6), glossy=False)
area_light((0, 4, 3), (0, 0, 1.6), 200, 4, color=(0.5, 0.6, 1.0))
camera((-1.9, -8.2, 2.5), (-0.3, 0.1, 1.42), lens=38, fstop=6)

if len(args) >= 3:
    for f in range(int(args[1]), int(args[2]) + 1):
        s.frame_set(f)
        update(f)
        s.render.filepath = f"{args[0]}/f{f:04d}.png"
        bpy.ops.render.render(write_still=True)
