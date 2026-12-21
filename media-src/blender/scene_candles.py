"""Cena 1 — "Bolsa infinita": candles 3D sobre piso de vidro, câmera deslizando em loop perfeito.
Uso: python scene_candles.py <saida> [frame_ini frame_fim] [--preview]"""
import math
import random
import sys

import bpy

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from common import ACCENT, AMBER, BAD, CYAN, GOOD, box, camera, emissive, glossy_floor, linear, render, reset

FRAMES = 96           # 4 s a 24 fps
PERIOD = 16           # o padrão de candles se repete a cada 16 unidades: a câmera anda exatamente isso
PREVIEW = "--preview" in sys.argv
args = [a for a in sys.argv[1:] if not a.startswith("--")]
out = args[0]

s = reset(FRAMES, res=(640, 360) if PREVIEW else (1280, 720), samples=12 if PREVIEW else 18)

dark = (0.01, 0.02, 0.03)
mat_up = emissive("Up", GOOD, 1.6, base=dark, rough=0.15)
mat_dn = emissive("Down", BAD, 1.1, base=dark, rough=0.15)
mat_wick = emissive("Wick", (0.35, 0.5, 0.65), 0.8, base=dark)
mat_up_far = emissive("UpFar", GOOD, 0.5, base=dark)
mat_dn_far = emissive("DnFar", BAD, 0.35, base=dark)

# Piso de vidro escuro com grade luminosa alinhada aos candles (a grade também se repete a cada 1 unidade)
bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, 0))
bpy.context.active_object.data.materials.append(glossy_floor(color=(0.006, 0.012, 0.025), rough=0.08, metal=0.85))
bpy.ops.mesh.primitive_grid_add(x_subdivisions=120, y_subdivisions=30, size=1, location=(40, 4.5, 0.003))
grid = bpy.context.active_object
grid.scale = (120, 30, 1)
bpy.ops.object.transform_apply(scale=True)
w = grid.modifiers.new("wf", "WIREFRAME")
w.thickness = 0.014
w.use_replace = True
grid.data.materials.append(emissive("Grid", ACCENT, 0.5, base=(0, 0, 0)))


def series(seed, n=PERIOD):
    """Série periódica: a soma das variações é zero, então o último candle emenda no primeiro."""
    rnd = random.Random(seed)
    steps = [rnd.gauss(0.22, 0.55) for _ in range(n)]
    drift = sum(steps) / n
    steps = [x - drift for x in steps]
    p, out_ = 2.2, []
    for d in steps:
        o, c = p, p + d
        hi, lo = max(o, c) + abs(rnd.gauss(0, 0.25)), min(o, c) - abs(rnd.gauss(0, 0.25))
        out_.append((o, c, hi, max(0.15, lo)))
        p = c
    return out_


lanes = [(0.0, 1, mat_up, mat_dn, 0.5), (4.0, 2, mat_up_far, mat_dn_far, 0.42), (8.5, 3, mat_up_far, mat_dn_far, 0.42)]
closes = []
for y, seed, mu, md, wdt in lanes:
    ser = series(seed)
    for rep in range(-1, 5):
        for i, (o, c, hi, lo) in enumerate(ser):
            x = rep * PERIOD + i
            b0, b1 = min(o, c), max(o, c)
            box(f"b{y}_{x}", (x, y, (b0 + b1) / 2), (wdt, wdt, max(0.06, b1 - b0)), mu if c >= o else md)
            box(f"w{y}_{x}", (x, y, (lo + hi) / 2), (0.05, 0.05, hi - lo), mat_wick)
            if y == 0:
                closes.append((x, c))

# Linha de preço sobre o fechamento da pista da frente, com pulso de luz que corre (onda periódica)
cu = bpy.data.curves.new("price", "CURVE")
cu.dimensions = "3D"
cu.bevel_depth = 0.035
sp = cu.splines.new("POLY")
pts = sorted(closes)
sp.points.add(len(pts) - 1)
for k, (x, c) in enumerate(pts):
    sp.points[k].co = (x, -0.55, c + 0.35, 1)
line = bpy.data.objects.new("price", cu)
s.collection.objects.link(line)
m = bpy.data.materials.new("Pulse")
m.use_nodes = True
nt = m.node_tree
for n in list(nt.nodes):
    nt.nodes.remove(n)
outn = nt.nodes.new("ShaderNodeOutputMaterial")
em = nt.nodes.new("ShaderNodeEmission")
em.inputs["Color"].default_value = (*ACCENT, 1)
tc = nt.nodes.new("ShaderNodeTexCoord")
sep = nt.nodes.new("ShaderNodeSeparateXYZ")
add = nt.nodes.new("ShaderNodeMath")
add.operation = "ADD"
wave = nt.nodes.new("ShaderNodeMath")
wave.operation = "SINE"
mul = nt.nodes.new("ShaderNodeMath")
mul.operation = "MULTIPLY"
mul.inputs[1].default_value = 2 * math.pi / 8   # uma onda a cada 8 unidades
powr = nt.nodes.new("ShaderNodeMath")
powr.operation = "POWER"
powr.inputs[1].default_value = 8
sc = nt.nodes.new("ShaderNodeMapRange")
sc.inputs["From Min"].default_value = -1
sc.inputs["From Max"].default_value = 1
sc.inputs["To Min"].default_value = 0
sc.inputs["To Max"].default_value = 1
strength = nt.nodes.new("ShaderNodeMath")
strength.operation = "MULTIPLY_ADD"
strength.inputs[1].default_value = 10
strength.inputs[2].default_value = 0.8
nt.links.new(tc.outputs["Object"], sep.inputs[0])
nt.links.new(sep.outputs["X"], add.inputs[0])
nt.links.new(add.outputs[0], mul.inputs[0])
nt.links.new(mul.outputs[0], wave.inputs[0])
nt.links.new(wave.outputs[0], sc.inputs["Value"])
nt.links.new(sc.outputs["Result"], powr.inputs[0])
nt.links.new(powr.outputs[0], strength.inputs[0])
nt.links.new(strength.outputs[0], em.inputs["Strength"])
nt.links.new(em.outputs[0], outn.inputs["Surface"])
line.data.materials.append(m)
# o pulso anda 16 unidades (2 ondas) por ciclo: emenda perfeita
add.inputs[1].default_value = 0
add.inputs[1].keyframe_insert("default_value", frame=1)
add.inputs[1].default_value = -PERIOD
add.inputs[1].keyframe_insert("default_value", frame=FRAMES + 1)
for fc in (nt.animation_data.action.fcurves if hasattr(nt.animation_data.action, "fcurves") else []):
    for k in fc.keyframe_points:
        k.interpolation = "LINEAR"
try:
    from common import fcurves
    for fc in fcurves(nt.animation_data.action):
        for k in fc.keyframe_points:
            k.interpolation = "LINEAR"
except Exception as e:
    print("fcurve", e)

# Partículas que sobem e somem (cada uma completa um ciclo inteiro: loop sem salto)
rnd = random.Random(7)
pm = emissive("Spark", ACCENT, 6)
pm2 = emissive("Spark2", AMBER, 5)
for i in range(70):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.03, segments=8, ring_count=6)
    o = bpy.context.active_object
    o.data.materials.append(pm if i % 4 else pm2)
    x0, y0, ph = rnd.uniform(-4, 36), rnd.uniform(-1.5, 9), rnd.random()
    for f in range(1, FRAMES + 2, 2):
        t = ((f - 1) / FRAMES + ph) % 1.0
        o.location = (x0, y0, 0.2 + t * 6.5)
        sc_ = math.sin(math.pi * t) ** 1.5
        o.scale = (sc_, sc_, sc_)
        o.keyframe_insert("location", frame=f)
        o.keyframe_insert("scale", frame=f)
    linear(o)

# Luz de preenchimento azulada e contraluz âmbar
bpy.ops.object.light_add(type="AREA", location=(8, -6, 9))
L = bpy.context.active_object
L.data.energy = 900
L.data.size = 10
L.data.color = (0.55, 0.75, 1.0)
bpy.ops.object.light_add(type="AREA", location=(8, 14, 5))
L2 = bpy.context.active_object
L2.data.energy = 600
L2.data.size = 12
L2.data.color = (1.0, 0.7, 0.35)
L2.rotation_euler = (math.radians(-110), 0, 0)
for l in (L, L2):
    l.visible_glossy = False  # ilumina sem aparecer refletida no piso

# Câmera baixa, deslizando exatamente um período
cam = camera((1, -10.5, 4.2), (9, 1.5, 1.6), lens=32, fstop=4.0, focus=13.5)
for f, dx in ((1, 0), (FRAMES + 1, PERIOD)):
    cam.location.x = 1 + dx
    cam.keyframe_insert("location", frame=f)
linear(cam)
cam.rotation_euler = cam.rotation_euler  # mira fixa: o deslocamento puro mantém o enquadramento

if len(args) >= 3:
    render(out, int(args[1]), int(args[2]))
else:
    render(out)
