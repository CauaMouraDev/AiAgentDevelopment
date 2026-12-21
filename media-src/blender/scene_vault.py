"""Cena 7 — "Proteção": cofre com anéis de travamento girando em volta de um escudo.
Anéis com dentes em simetria de 30°/45°/60° giram exatamente um passo por ciclo: loop sem emenda.
Uso: python scene_vault.py <saida> [frame_ini frame_fim] [--preview]"""
import math
import random
import sys

import bpy

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from common import (ACCENT, AMBER, GOOD, area_light, args_out, camera, curve, emissive, glossy_floor, linear,
                    metal, pulse_material, render, reset, rim_material)

FRAMES = 96
args, PREVIEW = args_out()
s = reset(FRAMES, res=(640, 360) if PREVIEW else (1280, 720), samples=10 if PREVIEW else 18)

root = bpy.data.objects.new("root", None)
s.collection.objects.link(root)
root.location = (0, 0, 2.0)
root.rotation_euler = (math.pi / 2, 0, 0)  # disco em pé, de frente para a câmera
steel = metal("Steel", (0.32, 0.38, 0.46), rough=0.24)
dark_steel = metal("Dark", (0.1, 0.13, 0.18), rough=0.3)


def ring(name, r, thick, depth, teeth, step_deg, direction, mat, tooth_mat):
    holder = bpy.data.objects.new(name, None)
    s.collection.objects.link(holder)
    holder.parent = root
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=thick, major_segments=128, minor_segments=16)
    t = bpy.context.active_object
    t.scale = (1, 1, depth / thick)
    t.data.materials.append(mat)
    bpy.ops.object.shade_smooth()
    t.parent = holder
    for i in range(teeth):
        a = 2 * math.pi * i / teeth
        bpy.ops.mesh.primitive_cube_add(size=1, location=((r + thick * 1.25) * math.cos(a), (r + thick * 1.25) * math.sin(a), 0))
        c = bpy.context.active_object
        c.scale = (thick * 1.1, 2 * math.pi * r / teeth * 0.32, depth * 1.4)
        c.rotation_euler = (0, 0, a)
        c.data.materials.append(tooth_mat)
        c.parent = holder
    holder.keyframe_insert("rotation_euler", frame=1)
    holder.rotation_euler = (0, 0, direction * math.radians(step_deg))
    holder.keyframe_insert("rotation_euler", frame=FRAMES + 1)
    linear(holder)
    return holder


ring("r1", 1.15, 0.07, 0.16, 12, 30, 1, steel, metal("T1", (0.4, 0.45, 0.52), rough=0.2, emission=ACCENT, strength=0.35))
ring("r2", 1.65, 0.06, 0.12, 24, 15, -1, dark_steel, metal("T2", (0.3, 0.34, 0.4), rough=0.22, emission=GOOD, strength=0.25))
ring("r3", 2.15, 0.05, 0.1, 36, 10, 1, steel, metal("T3", (0.36, 0.4, 0.46), rough=0.25))

# Escudo hexagonal no centro com borda luminosa e um "check" que acende e apaga em seno
bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.78, depth=0.22, location=(0, 0, 0))
sh = bpy.context.active_object
sh.parent = root
sh.rotation_euler = (0, 0, math.radians(30))
sh.data.materials.append(rim_material(ACCENT, blend=0.25, strength=2.2, base=(0.01, 0.02, 0.04), metal=0.7, rough=0.18))
bpy.ops.object.modifier_add(type="BEVEL")
sh.modifiers["Bevel"].width = 0.05
sh.modifiers["Bevel"].segments = 3
hexpts = [(0.86 * math.cos(math.radians(60 * i)), 0.86 * math.sin(math.radians(60 * i)), 0.14) for i in range(7)]
curve("hexrim", hexpts, 0.018, pulse_material(ACCENT, 0.0, FRAMES, sharp=8, gain=10, base=0.6), parent=root)
check = curve("check", [(-0.32, 0.02, 0.16), (-0.08, -0.24, 0.16), (0.36, 0.26, 0.16)], 0.045,
              emissive("Check", GOOD, 4.0, base=(0, 0, 0)), parent=root)
cm = check.data.materials[0].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"]
for f in range(1, FRAMES + 2, 6):
    t = (f - 1) / FRAMES * 2 * math.pi
    cm.default_value = 2.5 + 2.0 * (0.5 + 0.5 * math.cos(t))
    cm.keyframe_insert("default_value", frame=f)

# Anel externo fino com pulso girando
outer = [(2.55 * math.cos(j * math.pi / 90), 2.55 * math.sin(j * math.pi / 90), 0) for j in range(181)]
curve("outer", outer, 0.012, pulse_material(AMBER, 0.25, FRAMES, sharp=20, gain=14, base=0.15), parent=root)

# Placa de fundo e piso
bpy.ops.mesh.primitive_cylinder_add(radius=2.75, depth=0.1, location=(0, 0.35, 2.0))
back = bpy.context.active_object
back.rotation_euler = (math.pi / 2, 0, 0)
back.data.materials.append(rim_material(ACCENT, blend=0.03, strength=0.35, base=(0.005, 0.012, 0.025), metal=0.5, rough=0.3))
bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, -0.85))
bpy.context.active_object.data.materials.append(glossy_floor(rough=0.12))

rnd = random.Random(3)
dm = emissive("Dust", (0.6, 0.85, 1.0), 3, base=(0, 0, 0))
for _ in range(70):
    bpy.ops.mesh.primitive_ico_sphere_add(radius=0.012, subdivisions=1, location=(rnd.uniform(-6, 6), rnd.uniform(-1, 3), rnd.uniform(-0.5, 5)))
    bpy.context.active_object.data.materials.append(dm)

area_light((-4, -6, 6), (0, 0, 2), 420, 6, color=(0.75, 0.85, 1.0))
area_light((5, -4, 1), (0, 0, 2), 160, 4, color=(1.0, 0.88, 0.72))

camera((1.6, -10.2, 2.7), (0.0, 0.0, 2.0), lens=40, fstop=5.6)

if len(args) >= 3:
    render(args[0], int(args[1]), int(args[2]))
