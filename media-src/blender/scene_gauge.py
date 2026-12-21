"""Cena 6 — "Termômetro": medidor semicircular de 0 a 100 (medo → ganância) com ponteiro.
O ponteiro oscila em seno (um período por ciclo) e um pulso percorre o arco: loop sem emenda.
Uso: python scene_gauge.py <saida> [frame_ini frame_fim] [--preview]"""
import math
import random
import sys

import bpy

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from common import (ACCENT, AMBER, BAD, GOOD, area_light, args_out, box, camera, curve, emissive, glossy_floor,
                    linear, metal, pulse_material, render, reset, rim_material)

FRAMES = 96
args, PREVIEW = args_out()
s = reset(FRAMES, res=(640, 360) if PREVIEW else (1280, 720), samples=10 if PREVIEW else 18)

C = (0.0, 0.0, 0.35)  # centro do medidor (em pé, de frente para a câmera, plano XZ)
R = 2.2


def lerp3(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def scale_col(t):  # vermelho → âmbar → verde
    return lerp3(BAD, AMBER, t / 0.5) if t < 0.5 else lerp3(AMBER, GOOD, (t - 0.5) / 0.5)


# Blocos do arco (40 segmentos)
N = 40
for i in range(N):
    t = (i + 0.5) / N
    a = math.pi * (1 - t)
    col = scale_col(t)
    m = metal(f"b{i}", tuple(0.2 + c * 0.45 for c in col), rough=0.25, emission=col, strength=1.1)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(C[0] + R * math.cos(a), 0, C[2] + R * math.sin(a)))
    o = bpy.context.active_object
    o.scale = (0.11, 0.16, 0.34)
    o.rotation_euler = (0, -(a - math.pi / 2), 0)
    o.data.materials.append(m)
    bpy.ops.object.modifier_add(type="BEVEL")
    o.modifiers["Bevel"].width = 0.02

# Marcas internas a cada 10 pontos e arco guia com pulso
tick = emissive("Tick", (0.7, 0.85, 1.0), 1.5, base=(0, 0, 0))
for k in range(11):
    a = math.pi * (1 - k / 10)
    r1, r2 = R * 0.78, R * (0.84 if k % 5 else 0.9)
    curve("t", [(r1 * math.cos(a), -0.05, C[2] + r1 * math.sin(a)), (r2 * math.cos(a), -0.05, C[2] + r2 * math.sin(a))], 0.012, tick)
arc = [(R * 1.13 * math.cos(math.pi * (1 - j / 120)), 0, C[2] + R * 1.13 * math.sin(math.pi * (1 - j / 120))) for j in range(121)]
curve("guide", arc, 0.008, emissive("G", ACCENT, 0.6, base=(0, 0, 0)))
curve("pulse", arc, 0.016, pulse_material(ACCENT, 0.0, FRAMES, sharp=30, gain=20, base=0.0))

# Ponteiro: pivô no centro, oscila entre ~35 e ~75 pontos
piv = bpy.data.objects.new("piv", None)
s.collection.objects.link(piv)
piv.location = C
needle = box("needle", (0, 0, R * 0.42), (0.05, 0.05, R * 0.84), metal("Needle", (0.9, 0.93, 1.0), rough=0.12, emission=(0.8, 0.9, 1.0), strength=0.6))
needle.parent = piv
needle.location = (0, -0.12, R * 0.42)
bpy.ops.mesh.primitive_cylinder_add(radius=0.2, depth=0.18, location=(0, -0.12, C[2]))
hub = bpy.context.active_object
hub.rotation_euler = (math.pi / 2, 0, 0)
hub.data.materials.append(rim_material(ACCENT, blend=0.2, strength=2.5, metal=0.8, rough=0.15))
for f in range(1, FRAMES + 2, 4):
    t = (f - 1) / FRAMES * 2 * math.pi
    v = 0.55 + 0.2 * math.sin(t) + 0.04 * math.sin(3 * t)  # valor de 0 a 1
    piv.rotation_euler = (0, math.pi * (v - 0.5), 0)
    piv.keyframe_insert("rotation_euler", frame=f)

# Base de vidro escuro e piso
bpy.ops.mesh.primitive_cylinder_add(radius=R * 1.3, depth=0.08, location=(0, 0.25, C[2]))
plate = bpy.context.active_object
plate.rotation_euler = (math.pi / 2, 0, 0)
plate.scale = (1, 1, 1)
plate.data.materials.append(rim_material(ACCENT, blend=0.04, strength=0.5, base=(0.006, 0.014, 0.03), metal=0.4, rough=0.25))
bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, -0.05 - R * 0.0))
bpy.context.active_object.location = (0, 0, C[2] - 1.0)
bpy.context.active_object.data.materials.append(glossy_floor(rough=0.12))

# Faíscas (padrão fixo, brilho em seno com fases)
rnd = random.Random(9)
for i in range(60):
    a = rnd.uniform(0, math.pi)
    r = R * rnd.uniform(1.2, 1.7)
    m = emissive("Sp", scale_col(1 - a / math.pi), 3, base=(0, 0, 0))
    bpy.ops.mesh.primitive_ico_sphere_add(radius=0.012, subdivisions=1, location=(r * math.cos(a), rnd.uniform(-0.3, 0.6), C[2] + r * math.sin(a)))
    bpy.context.active_object.data.materials.append(m)

area_light((-3, -6, 5), (0, 0, 1), 320, 6, color=(0.75, 0.85, 1.0))
area_light((4, -3, 0.5), (0, 0, 1), 100, 3, color=(1.0, 0.9, 0.75), glossy=False)

camera((0.6, -7.4, 2.0), (0.0, 0.0, 1.25), lens=38, fstop=5.6)

if len(args) >= 3:
    render(args[0], int(args[1]), int(args[2]))
