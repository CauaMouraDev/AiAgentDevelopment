"""Cena 5 — "FinAgent": rede neural com pulsos de dados indo da entrada à resposta.
Pulsos percorrem cada ligação uma vez por ciclo e a câmera balança em seno: loop sem emenda.
Uso: python scene_neural.py <saida> [frame_ini frame_fim] [--preview]"""
import math
import random
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from common import (ACCENT, AMBER, GOOD, area_light, args_out, camera, curve, emissive, fcurves, glossy_floor,
                    pulse_material, render, reset, rim_material)

FRAMES = 96
args, PREVIEW = args_out()
s = reset(FRAMES, res=(640, 360) if PREVIEW else (1280, 720), samples=10 if PREVIEW else 18)
rnd = random.Random(7)

LAYERS = [4, 7, 9, 7, 3]
X0, DX = -4.0, 2.0
nodes = []
node_mat = rim_material(ACCENT, blend=0.18, strength=3.2, metal=0.5, rough=0.2)
out_mat = rim_material(GOOD, blend=0.2, strength=4.0, metal=0.5, rough=0.2)
for li, n in enumerate(LAYERS):
    col = []
    for j in range(n):
        y = 0.0
        z = 2.3 + (j - (n - 1) / 2) * 0.55
        x = X0 + li * DX
        y = rnd.uniform(-0.35, 0.35)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.15 if li not in (0, len(LAYERS) - 1) else 0.18, segments=32, ring_count=16, location=(x, y, z))
        o = bpy.context.active_object
        o.data.materials.append(out_mat if li == len(LAYERS) - 1 else node_mat)
        bpy.ops.object.shade_smooth()
        col.append(Vector((x, y, z)))
    nodes.append(col)

# Ligações: cada nó liga a 3 ou 4 nós da camada seguinte; cada ligação tem um pulso com fase própria
cols = [ACCENT, ACCENT, GOOD, AMBER]
dim = emissive("Edge", ACCENT, 0.45, base=(0, 0, 0))
for li in range(len(LAYERS) - 1):
    a, b = nodes[li], nodes[li + 1]
    for i, p in enumerate(a):
        targets = sorted(range(len(b)), key=lambda j: abs(j / max(1, len(b) - 1) - i / max(1, len(a) - 1)))[: rnd.choice([3, 4])]
        for j in targets:
            q = b[j]
            pts = [p.lerp(q, t / 12) for t in range(13)]
            # fase cresce com a camada: o sinal "anda" da entrada para a saída
            phase = (li * 0.22 + rnd.uniform(0, 0.15)) % 1
            curve("e", [tuple(v) for v in pts], 0.006, dim)
            curve("p", [tuple(v) for v in pts], 0.011, pulse_material(cols[rnd.randrange(4)], phase, FRAMES, sharp=45, gain=30, base=0.0))

# Grade de fundo (painel de dados) e piso espelhado
grid = emissive("Grid", ACCENT, 0.12, base=(0, 0, 0))
for gx in range(-12, 13):
    curve("gx", [(gx * 0.8, 6, -1), (gx * 0.8, 6, 7)], 0.004, grid)
for gz in range(0, 10):
    curve("gz", [(-10, 6, gz * 0.8), (10, 6, gz * 0.8)], 0.004, grid)
bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, 0))
bpy.context.active_object.data.materials.append(glossy_floor(rough=0.1))

area_light((-3, -6, 6), (0, 0, 2), 300, 6, color=(0.7, 0.85, 1.0))
area_light((6, -2, 2), (0, 0, 2), 120, 4, color=(0.6, 1.0, 0.8), glossy=False)

cam = camera((1.2, -10.8, 2.9), (0.0, 0.0, 2.3), lens=32, fstop=5.0, focus=10.8)
# Balanço da câmera em seno (um período por ciclo)
for f in range(1, FRAMES + 2, 6):
    t = (f - 1) / FRAMES * 2 * math.pi
    cam.location = (1.2 * math.cos(t), -10.8 + 0.4 * math.sin(t), 2.9 + 0.25 * math.sin(t))
    from common import look_at
    look_at(cam, (0.0, 0.0, 2.3))
    cam.keyframe_insert("location", frame=f)
    cam.keyframe_insert("rotation_euler", frame=f)

if len(args) >= 3:
    render(args[0], int(args[1]), int(args[2]))
