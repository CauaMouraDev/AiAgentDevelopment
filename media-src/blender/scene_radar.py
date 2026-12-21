"""Cena 8 — "Radar": radar de oportunidades para o Radar Monixing (/oportunidades).
Um feixe varre 360° por ciclo; cada ponto acende quando o feixe passa e esmaece até a próxima volta.
As cores seguem as classes acompanhadas no Radar: renda fixa (azul), ações (verde), FIIs (âmbar), cripto (violeta).
Loop sem emenda: a rotação fecha uma volta exata e o brilho de cada ponto depende só do ângulo do feixe.
Uso: python scene_radar.py <saida> [frame_ini frame_fim] [--preview]"""
import math
import random
import sys

import bpy

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from common import (ACCENT, AMBER, GOOD, VIOLET, area_light, args_out, camera, curve, emissive, glossy_floor, linear,
                    metal, pulse_material, render, reset, rim_material)

FRAMES = 96
args, PREVIEW = args_out()
s = reset(FRAMES, res=(640, 360) if PREVIEW else (1280, 720), samples=10 if PREVIEW else 18)

R = 3.0
Z = 0.0

# Prato do radar: vidro escuro com borda acesa
bpy.ops.mesh.primitive_cylinder_add(radius=R * 1.06, depth=0.08, location=(0, 0, Z - 0.06), vertices=128)
bpy.context.active_object.data.materials.append(rim_material(ACCENT, blend=0.05, strength=0.8, base=(0.004, 0.012, 0.026), metal=0.5, rough=0.22))

# Anéis de distância e retícula
ring_mat = emissive("Ring", ACCENT, 0.9, base=(0, 0, 0))
for k in (0.25, 0.5, 0.75, 1.0):
    pts = [(R * k * math.cos(2 * math.pi * j / 160), R * k * math.sin(2 * math.pi * j / 160), Z) for j in range(160)]
    curve(f"ring{k}", pts, 0.006 if k < 1 else 0.012, ring_mat, cyclic=True)
for a in range(0, 360, 30):
    t = math.radians(a)
    curve(f"ax{a}", [(0, 0, Z), (R * math.cos(t), R * math.sin(t), Z)], 0.004, emissive("Ax", ACCENT, 0.35, base=(0, 0, 0)))
# pulso correndo na borda
edge = [(R * 1.03 * math.cos(2 * math.pi * j / 200), R * 1.03 * math.sin(2 * math.pi * j / 200), Z) for j in range(201)]
curve("edge", edge, 0.014, pulse_material(ACCENT, 0.0, FRAMES, sharp=24, gain=16, base=0.1))

# Feixe: leque de fatias com brilho decrescente, preso a um pivô que gira uma volta por ciclo
piv = bpy.data.objects.new("piv", None)
s.collection.objects.link(piv)
SL = 28
WIDTH = math.radians(42)
for i in range(SL):
    a0, a1 = -WIDTH * i / SL, -WIDTH * (i + 1) / SL
    mesh = bpy.data.meshes.new(f"sl{i}")
    mesh.from_pydata([(0, 0, Z + 0.004), (R * math.cos(a0), R * math.sin(a0), Z + 0.004), (R * math.cos(a1), R * math.sin(a1), Z + 0.004)], [], [(0, 1, 2)])
    o = bpy.data.objects.new(f"sl{i}", mesh)
    s.collection.objects.link(o)
    o.parent = piv
    fade = (1 - i / SL) ** 2.2
    o.data.materials.append(emissive(f"Beam{i}", (0.25, 0.85, 1.0), 1.7 * fade, base=(0, 0, 0), alpha=1.0))
lead = curve("lead", [(0, 0, Z + 0.01), (R, 0, Z + 0.01)], 0.012, emissive("Lead", (0.6, 0.95, 1.0), 8, base=(0, 0, 0)), parent=piv)
piv.rotation_euler = (0, 0, 0)
piv.keyframe_insert("rotation_euler", frame=1)
piv.rotation_euler = (0, 0, 2 * math.pi)
piv.keyframe_insert("rotation_euler", frame=FRAMES + 1)
linear(piv)

# Pontos (oportunidades): posição fixa, acendem quando o feixe passa
CLASSES = [ACCENT, GOOD, AMBER, VIOLET]
rnd = random.Random(21)
for i in range(30):
    ang = rnd.uniform(0, 2 * math.pi)
    rad = R * rnd.uniform(0.18, 0.94)
    col = CLASSES[i % 4]
    m = emissive(f"Blip{i}", col, 1.0, base=tuple(c * 0.3 for c in col))
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.055 + 0.03 * rnd.random(), segments=16, ring_count=8,
                                         location=(rad * math.cos(ang), rad * math.sin(ang), Z + 0.07))
    bpy.context.active_object.data.materials.append(m)
    strength = m.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"]
    for f in range(1, FRAMES + 2, 2):
        beam = 2 * math.pi * (f - 1) / FRAMES
        lag = (beam - ang) % (2 * math.pi)  # quanto tempo desde a passagem do feixe
        strength.default_value = 0.6 + 14 * math.exp(-lag * 2.4)
        strength.keyframe_insert("default_value", frame=f)

# Torre central
bpy.ops.mesh.primitive_cylinder_add(radius=0.16, depth=0.22, location=(0, 0, Z + 0.1))
bpy.context.active_object.data.materials.append(metal("Hub", (0.6, 0.7, 0.8), rough=0.15, emission=ACCENT, strength=1.2))

bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, Z - 0.12))
bpy.context.active_object.data.materials.append(glossy_floor(rough=0.16))

area_light((-4, -5, 6), (0, 0, 0), 260, 6, color=(0.75, 0.85, 1.0))
area_light((5, 2, 2), (0, 0, 0), 80, 3, color=(1.0, 0.9, 0.75), glossy=False)

camera((0.0, -7.2, 4.6), (0.0, 0.3, -0.2), lens=34, fstop=6.3)

if len(args) >= 3:
    render(args[0], int(args[1]), int(args[2]))
