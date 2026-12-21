"""Cena 9 — "Edição diária": a newsletter da Monixing (/newsletter).
Páginas da edição (manchete, linhas de texto e um minigráfico) descem em fila e entram no envelope;
o selo acende a cada página entregue. Loop sem emenda: cada página anda exatamente um espaçamento por ciclo,
então o quadro 97 é idêntico ao 1 (todas as páginas são iguais).
Uso: python scene_edition.py <saida> [frame_ini frame_fim] [--preview]"""
import math
import sys

import bpy

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from common import (ACCENT, AMBER, GOOD, area_light, args_out, box, camera, curve, emissive, glossy_floor, metal,
                    render, reset, rim_material)

FRAMES = 96
N = 4  # páginas em fila; uma entra no envelope a cada FRAMES/N quadros
args, PREVIEW = args_out()
s = reset(FRAMES, res=(640, 360) if PREVIEW else (1280, 720), samples=10 if PREVIEW else 18)

FLOOR = -0.2

# Envelope em pé: fundo alto, bolso frontal mais baixo e aba aberta para trás
env = rim_material(ACCENT, blend=0.06, strength=0.9, base=(0.006, 0.016, 0.034), metal=0.3, rough=0.28)
box("back", (0, 0.14, 0.65), (2.6, 0.06, 1.7), env)
box("front", (0, -0.14, 0.45), (2.6, 0.06, 1.3), env)
box("bottom", (0, 0, FLOOR + 0.03), (2.6, 0.34, 0.06), env)
for sx in (-1, 1):
    box(f"side{sx}", (1.3 * sx, 0, 0.45), (0.06, 0.34, 1.3), env)
flap = bpy.data.meshes.new("flap")
flap.from_pydata([(-1.3, 0, 0), (1.3, 0, 0), (0, 0, 0.9)], [], [(0, 1, 2)])
fo = bpy.data.objects.new("flap", flap)
s.collection.objects.link(fo)
fo.location = (0, 0.17, 1.5)
fo.rotation_euler = (math.radians(-28), 0, 0)
fo.data.materials.append(env)
# contorno aceso do bolso (o "V" do envelope)
curve("v", [(-1.3, -0.18, 1.1), (0, -0.18, 0.35), (1.3, -0.18, 1.1)], 0.012, emissive("V", ACCENT, 3, base=(0, 0, 0)))
curve("lip", [(-1.3, -0.18, 1.1), (1.3, -0.18, 1.1)], 0.01, emissive("Lip", ACCENT, 1.6, base=(0, 0, 0)))

# Selo: acende quando cada página entra (a cada FRAMES/N quadros)
bpy.ops.mesh.primitive_cylinder_add(radius=0.16, depth=0.05, location=(0, -0.19, 0.55), rotation=(math.pi / 2, 0, 0), vertices=48)
seal = emissive("Seal", AMBER, 1.0, base=(0.3, 0.18, 0.04))
bpy.context.active_object.data.materials.append(seal)
st = seal.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"]
period = FRAMES // N
hit = 20  # quadro em que a página entra no bolso (ver trajetória abaixo)
for f in range(1, FRAMES + 2):
    st.default_value = 0.8 + 16 * math.exp(-((f - hit) % period) / 3.5)
    st.keyframe_insert("default_value", frame=f)

# Página: painel escuro com manchete, linhas e minigráfico — todas idênticas
paper = rim_material(ACCENT, blend=0.1, strength=0.6, base=(0.02, 0.035, 0.06), rough=0.35)
head = emissive("Head", ACCENT, 4, base=(0, 0, 0))
line = emissive("Line", (0.7, 0.78, 0.9), 0.9, base=(0, 0, 0))
spark = emissive("Spark", GOOD, 5, base=(0, 0, 0))


def page(i):
    root = bpy.data.objects.new(f"pg{i}", None)
    s.collection.objects.link(root)
    W, H = 1.9, 1.3
    for o in [box(f"pp{i}", (0, 0, 0), (W, 0.02, H), paper),
              box(f"ph{i}", (-0.25, -0.016, 0.44), (1.2, 0.01, 0.12), head)]:
        o.parent = root
    for k in range(4):
        o = box(f"pl{i}{k}", (-0.42 + (0.05 if k == 3 else 0), -0.016, 0.18 - 0.16 * k), (0.86 - (0.2 if k == 3 else 0), 0.01, 0.045), line)
        o.parent = root
    pts = [(0.25 + 0.1 * j, -0.02, -0.25 + 0.06 * j + 0.08 * math.sin(j * 1.7)) for j in range(6)]
    curve(f"sp{i}", pts, 0.012, spark, parent=root)
    return root


START = (-4.6, -0.6, 4.4)
END = (0.0, 0.0, 0.42)
ROT0 = (math.radians(-18), math.radians(34), math.radians(-12))
for i in range(N):
    r = page(i)
    for f in range(1, FRAMES + 2, 2):
        u = (i + (f - 1) / FRAMES) / N  # 0 = início fora de quadro, 1 = dentro do bolso
        e = 1 - (1 - u) ** 2  # chega desacelerando
        r.location = (START[0] + (END[0] - START[0]) * e,
                      START[1] + (END[1] - START[1]) * e,
                      START[2] + (END[2] - START[2]) * u ** 1.4)
        k = (1 - e)
        r.rotation_euler = tuple(a * k for a in ROT0)
        r.keyframe_insert("location", frame=f)
        r.keyframe_insert("rotation_euler", frame=f)

bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, FLOOR))
bpy.context.active_object.data.materials.append(glossy_floor(rough=0.16))

area_light((-3, -5, 6), (0, 0, 1), 280, 6, color=(0.75, 0.85, 1.0))
area_light((4, -2, 2), (0, 0, 0.6), 90, 3, color=(1.0, 0.88, 0.72), glossy=False)

camera((2.6, -7.4, 2.4), (-0.8, 0, 1.05), lens=30, fstop=5.6)

if len(args) >= 3:
    render(args[0], int(args[1]), int(args[2]))
