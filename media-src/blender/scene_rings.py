"""Cena 4 — "Alocação": anéis de carteira (classes de ativos) girando em torno de um núcleo.
Cada anel repete a mesma divisão 4 vezes; girar 90° por ciclo emenda o loop sem salto.
Uso: python scene_rings.py <saida> [frame_ini frame_fim] [--preview]"""
import math
import random
import sys

import bpy

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from common import (ACCENT, AMBER, GOOD, VIOLET, area_light, args_out, camera, curve, emissive, glossy_floor,
                    linear, metal, render, reset, rim_material)

FRAMES = 96
args, PREVIEW = args_out()
s = reset(FRAMES, res=(640, 360) if PREVIEW else (1280, 720), samples=10 if PREVIEW else 18)

root = bpy.data.objects.new("root", None)
s.collection.objects.link(root)
root.location = (0, 0, 1.3)
root.rotation_euler = (math.radians(22), 0, 0)

# Núcleo: esfera escura com borda azul e brilho interno
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.42, segments=64, ring_count=32)
core = bpy.context.active_object
core.data.materials.append(rim_material(ACCENT, blend=0.1, strength=3.0, metal=0.6, rough=0.18))
bpy.ops.object.shade_smooth()
core.parent = root

# Divisão de uma carteira (fatias dentro de cada quarto de volta), com frestas entre as fatias
SPLITS = [0.42, 0.26, 0.2, 0.12]
COLS = [ACCENT, GOOD, AMBER, VIOLET]
GAP = math.radians(2.2)
rings = []
for k, (r, w) in enumerate([(1.0, 0.085), (1.45, 0.07), (1.9, 0.055)]):
    holder = bpy.data.objects.new(f"ring{k}", None)
    s.collection.objects.link(holder)
    holder.parent = root
    for q in range(4):
        a0 = q * math.pi / 2
        for i, f in enumerate(SPLITS):
            span = f * math.pi / 2
            n = max(6, int(span / math.radians(2)))
            pts = [(r * math.cos(a0 + GAP / 2 + (span - GAP) * j / n), r * math.sin(a0 + GAP / 2 + (span - GAP) * j / n), 0) for j in range(n + 1)]
            col = COLS[(i + k) % 4]
            mat = metal(f"seg{k}{i}", tuple(0.25 + c * 0.5 for c in col), rough=0.2, emission=col, strength=0.55 + 0.35 * (i == 0))
            curve(f"s{k}{q}{i}", pts, w, mat, parent=holder)
            a0 += span
    # anel fino guia por fora
    guide = [(r * 1.035 * math.cos(t * math.pi / 90), r * 1.035 * math.sin(t * math.pi / 90), 0) for t in range(180)]
    curve(f"g{k}", guide, 0.004, emissive("Guide", ACCENT, 0.5, base=(0, 0, 0)), cyclic=True, parent=holder)
    # rotação: 90° por ciclo, sentidos alternados
    holder.rotation_euler = (0, 0, 0)
    holder.keyframe_insert("rotation_euler", frame=1)
    holder.rotation_euler = (0, 0, (1 if k % 2 == 0 else -1) * math.pi / 2)
    holder.keyframe_insert("rotation_euler", frame=FRAMES + 1)
    linear(holder)
    rings.append(holder)

# Partículas em órbita (padrão de 90°, gira junto)
rnd = random.Random(4)
dust = bpy.data.objects.new("dust", None)
s.collection.objects.link(dust)
dust.parent = root
dm = emissive("Dust", (0.6, 0.85, 1.0), 4, base=(0, 0, 0))
bpy.ops.mesh.primitive_ico_sphere_add(radius=0.013, subdivisions=1)
seed = bpy.context.active_object
seed.data.materials.append(dm)
seed.hide_render = True
base = [(rnd.uniform(0.6, 2.3), rnd.uniform(0, math.pi / 2), rnd.uniform(-0.12, 0.12)) for _ in range(30)]
for q in range(4):
    for r, a, z in base:
        o = seed.copy(); o.data = seed.data; o.hide_render = False
        o.location = (r * math.cos(a + q * math.pi / 2), r * math.sin(a + q * math.pi / 2), z)
        s.collection.objects.link(o)
        o.parent = dust
dust.keyframe_insert("rotation_euler", frame=1)
dust.rotation_euler = (0, 0, math.pi / 2)
dust.keyframe_insert("rotation_euler", frame=FRAMES + 1)
linear(dust)

# Piso espelhado escuro
bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, 0))
bpy.context.active_object.data.materials.append(glossy_floor(rough=0.12))

area_light((-4, -4, 6), (0, 0, 1), 380, 5, color=(0.75, 0.85, 1.0))
area_light((5, 2, 3), (0, 0, 1), 160, 4, color=(1.0, 0.85, 0.7), glossy=False)

camera((0.0, -6.4, 3.9), (0.0, 0.0, 1.15), lens=36, fstop=5.6)

if len(args) >= 3:
    render(args[0], int(args[1]), int(args[2]))
