"""Cena 2 — "Juros compostos": pilhas de moedas que crescem em curva exponencial, moedas caindo em loop.
Uso: python scene_coins.py <saida> [frame_ini frame_fim] [--preview]"""
import math
import random
import sys

import bpy

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from common import ACCENT, camera, emissive, glossy_floor, linear, render, reset

FRAMES = 96
PREVIEW = "--preview" in sys.argv
args = [a for a in sys.argv[1:] if not a.startswith("--")]
out = args[0]
s = reset(FRAMES, res=(640, 360) if PREVIEW else (1280, 720), samples=12 if PREVIEW else 20)

gold = bpy.data.materials.new("Gold")
gold.use_nodes = True
p = gold.node_tree.nodes["Principled BSDF"]
p.inputs["Base Color"].default_value = (1.0, 0.62, 0.18, 1)
p.inputs["Metallic"].default_value = 1.0
p.inputs["Roughness"].default_value = 0.22

bpy.ops.mesh.primitive_plane_add(size=200)
bpy.context.active_object.data.materials.append(glossy_floor(color=(0.006, 0.012, 0.025), rough=0.16, metal=0.8))

# Moeda-modelo: cilindro com chanfro e borda serrilhada sutil
bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.42, depth=0.075)
proto = bpy.context.active_object
bev = proto.modifiers.new("bev", "BEVEL")
bev.width = 0.012
bev.segments = 2
proto.data.materials.append(gold)
bpy.ops.object.shade_smooth()
proto.hide_render = True
proto.location = (0, 0, -10)

H = 0.078
rnd = random.Random(3)
N = 11
tops = []
for i in range(N):
    # Altura de cada pilha segue juros compostos: 1,28^i moedas (crescimento exponencial)
    n = max(1, round(2 * 1.28 ** i))
    x = (i - N / 2) * 1.05
    for k in range(n):
        o = proto.copy()
        o.data = proto.data
        o.hide_render = False
        o.location = (x + rnd.uniform(-0.02, 0.02), rnd.uniform(-0.02, 0.02), H / 2 + k * H)
        o.rotation_euler = (0, 0, rnd.uniform(0, 6.28))
        s.collection.objects.link(o)
    tops.append((x, n * H))

# Linha de tendência luminosa sobre as pilhas
cu = bpy.data.curves.new("trend", "CURVE")
cu.dimensions = "3D"
cu.bevel_depth = 0.02
sp = cu.splines.new("NURBS")
sp.points.add(len(tops) - 1)
for k, (x, h) in enumerate(tops):
    sp.points[k].co = (x, 0, h + 0.35, 1)
sp.use_endpoint_u = True
sp.order_u = 3
tr = bpy.data.objects.new("trend", cu)
s.collection.objects.link(tr)
tr.data.materials.append(emissive("Trend", ACCENT, 4, base=(0, 0, 0)))

# Moedas caindo em loop sobre as últimas pilhas (cada uma percorre um ciclo inteiro)
for j in range(9):
    o = proto.copy()
    o.data = proto.data
    o.hide_render = False
    s.collection.objects.link(o)
    x, h = tops[N - 1 - (j % 4)]
    ph = j / 9
    spin = rnd.uniform(2, 4)
    for f in range(1, FRAMES + 2, 2):
        t = ((f - 1) / FRAMES + ph) % 1.0
        z = h + 0.4 + (1 - t) ** 1.6 * 6.5
        sc = min(1.0, t * 6) * min(1.0, (1 - t) * 10)  # surge no alto e some ao tocar a pilha
        o.location = (x + 0.15 * math.sin(6.28 * (t + j)), 0.1 * math.cos(6.28 * t), z)
        o.rotation_euler = (math.pi / 2 * (1 - t) + 0.3, 6.28 * t * spin / spin, 6.28 * t)
        o.scale = (sc, sc, sc)
        o.keyframe_insert("location", frame=f)
        o.keyframe_insert("rotation_euler", frame=f)
        o.keyframe_insert("scale", frame=f)
    linear(o)

# Iluminação: chave quente, contraluz azul da marca
bpy.ops.object.light_add(type="AREA", location=(-4, -6, 7))
L = bpy.context.active_object
L.data.energy = 1400
L.data.size = 6
L.data.color = (1.0, 0.85, 0.65)
bpy.ops.object.light_add(type="AREA", location=(3, 6, 3))
L2 = bpy.context.active_object
L2.data.energy = 1200
L2.data.size = 8
L2.data.color = (0.35, 0.7, 1.0)
from mathutils import Vector
# Softboxes fora do quadro: dão o brilho do metal sem aparecer no piso em frente à câmera
for loc, col, en in (((-6, -3, 6), (1.0, 0.9, 0.75), 900), ((6, -2, 5), (1.0, 0.8, 0.55), 700)):
    bpy.ops.object.light_add(type="AREA", location=loc)
    sb = bpy.context.active_object
    sb.data.energy = en
    sb.data.size = 5
    sb.data.color = col
    sb.rotation_euler = (Vector((0, 0, 1.0)) - sb.location).to_track_quat("-Z", "Y").to_euler()
for l in (L, L2):
    l.rotation_euler = (Vector((0, 0, 1.2)) - l.location).to_track_quat("-Z", "Y").to_euler()
L2.visible_glossy = False
for l in [o for o in s.objects if o.type == "LIGHT"]:
    l.visible_camera = False

# Câmera com balanço suave que volta ao ponto inicial (loop perfeito)
cam = camera((-1.2, -11.5, 3.8), (0.0, 0, 1.2), lens=32, fstop=3.5, focus=11.8)
from mathutils import Vector
for f in range(1, FRAMES + 2, 4):
    t = (f - 1) / FRAMES
    cam.location = (-1.2 + 1.6 * math.sin(6.2832 * t), -11.5 + 0.5 * math.cos(6.2832 * t), 3.8 + 0.35 * math.sin(6.2832 * t))
    cam.rotation_euler = (Vector((0.0, 0, 1.2)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.keyframe_insert("location", frame=f)
    cam.keyframe_insert("rotation_euler", frame=f)

if len(args) >= 3:
    render(out, int(args[1]), int(args[2]))
else:
    render(out)
