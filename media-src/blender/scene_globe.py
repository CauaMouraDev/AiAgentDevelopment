"""Cena 3 — "Fluxo global": planeta de dados com arcos de capital e pulsos de luz.
O padrão se repete a cada 30° de longitude: girar 30° por ciclo emenda o loop sem salto.
Uso: python scene_globe.py <saida> [frame_ini frame_fim] [--preview]"""
import math
import random
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from common import ACCENT, AMBER, GOOD, camera, emissive, linear, render, reset

FRAMES = 96
SYM = 12
PREVIEW = "--preview" in sys.argv
args = [a for a in sys.argv[1:] if not a.startswith("--")]
out = args[0]
s = reset(FRAMES, res=(640, 360) if PREVIEW else (1280, 720), samples=12 if PREVIEW else 20)

R = 2.0
root = bpy.data.objects.new("root", None)
s.collection.objects.link(root)

# Núcleo escuro com brilho de borda (fresnel) azul
core = bpy.data.materials.new("Core")
core.use_nodes = True
nt = core.node_tree
for n in list(nt.nodes):
    nt.nodes.remove(n)
o_ = nt.nodes.new("ShaderNodeOutputMaterial")
mix = nt.nodes.new("ShaderNodeMixShader")
fr = nt.nodes.new("ShaderNodeLayerWeight")
fr.inputs["Blend"].default_value = 0.06
dark = nt.nodes.new("ShaderNodeBsdfPrincipled")
dark.inputs["Base Color"].default_value = (0.004, 0.01, 0.02, 1)
dark.inputs["Roughness"].default_value = 0.35
rim = nt.nodes.new("ShaderNodeEmission")
rim.inputs["Color"].default_value = (*ACCENT, 1)
rim.inputs["Strength"].default_value = 1.6
nt.links.new(fr.outputs["Fresnel"], mix.inputs[0])
nt.links.new(dark.outputs[0], mix.inputs[1])
nt.links.new(rim.outputs[0], mix.inputs[2])
nt.links.new(mix.outputs[0], o_.inputs["Surface"])
bpy.ops.mesh.primitive_uv_sphere_add(radius=R * 0.985, segments=96, ring_count=48)
sph = bpy.context.active_object
sph.data.materials.append(core)
bpy.ops.object.shade_smooth()
sph.parent = root


def sp(lat, lon, r=R):
    la, lo = math.radians(lat), math.radians(lon)
    return Vector((r * math.cos(la) * math.cos(lo), r * math.cos(la) * math.sin(lo), r * math.sin(la)))


rnd = random.Random(11)
# Pontos de "mercados": um padrão aleatório de 30° repetido 12 vezes
dot_mat = emissive("Dot", ACCENT, 3, base=(0, 0, 0))
hub_mat = emissive("Hub", AMBER, 8, base=(0, 0, 0))
base_pts = [(rnd.uniform(-62, 70), rnd.uniform(0, 30)) for _ in range(26)]
bpy.ops.mesh.primitive_ico_sphere_add(radius=0.022, subdivisions=1)
dot = bpy.context.active_object
dot.data.materials.append(dot_mat)
dot.location = (0, 0, -50)
dot.hide_render = True
hubs = []
for k in range(SYM):
    for i, (la, lo) in enumerate(base_pts):
        d = dot.copy()
        d.data = dot.data
        d.hide_render = False
        d.location = sp(la, lo + 30 * k, R * 1.004)
        s.collection.objects.link(d)
        d.parent = root
        if i < 3:
            hubs.append((la, lo + 30 * k))
# Malha de latitude/longitude bem fina
grid = bpy.data.materials.new("GridL")
for la in range(-60, 61, 30):
    cu = bpy.data.curves.new(f"lat{la}", "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = 0.004
    spl = cu.splines.new("POLY")
    spl.points.add(119)
    for j in range(120):
        spl.points[j].co = (*sp(la, j * 3, R * 1.001), 1)
    spl.use_cyclic_u = True
    ob = bpy.data.objects.new(f"lat{la}", cu)
    s.collection.objects.link(ob)
    ob.parent = root
    ob.data.materials.append(emissive("GridLine", ACCENT, 0.35, base=(0, 0, 0)))

# Arcos de capital entre centros, cada um com um pulso de luz que percorre o arco uma vez por ciclo
arc_base = [(0, 1), (1, 2), (2, 7), (4, 9)]  # pares dentro do padrão (repetidos 12x)
nh = 3


def arc_material(color, phase):
    m = bpy.data.materials.new("Arc")
    m.use_nodes = True
    t = m.node_tree
    for n in list(t.nodes):
        t.nodes.remove(n)
    out_ = t.nodes.new("ShaderNodeOutputMaterial")
    em = t.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (*color, 1)
    tc = t.nodes.new("ShaderNodeTexCoord")
    sep = t.nodes.new("ShaderNodeSeparateXYZ")
    sub = t.nodes.new("ShaderNodeMath")
    sub.operation = "SUBTRACT"
    fr_ = t.nodes.new("ShaderNodeMath")
    fr_.operation = "FRACT"
    pw = t.nodes.new("ShaderNodeMath")
    pw.operation = "POWER"
    pw.inputs[1].default_value = 14
    ma = t.nodes.new("ShaderNodeMath")
    ma.operation = "MULTIPLY_ADD"
    ma.inputs[1].default_value = 18
    ma.inputs[2].default_value = 0.25
    t.links.new(tc.outputs["UV"], sep.inputs[0])
    t.links.new(sep.outputs["X"], sub.inputs[0])
    t.links.new(sub.outputs[0], fr_.inputs[0])
    t.links.new(fr_.outputs[0], pw.inputs[0])
    t.links.new(pw.outputs[0], ma.inputs[0])
    t.links.new(ma.outputs[0], em.inputs["Strength"])
    t.links.new(em.outputs[0], out_.inputs["Surface"])
    # o pulso percorre o arco inteiro (UV de 0 a 1) uma vez por ciclo
    sub.inputs[1].default_value = -phase
    sub.inputs[1].keyframe_insert("default_value", frame=1)
    sub.inputs[1].default_value = -phase - 1
    sub.inputs[1].keyframe_insert("default_value", frame=FRAMES + 1)
    from common import fcurves
    for fc in fcurves(t.animation_data.action):
        for k in fc.keyframe_points:
            k.interpolation = "LINEAR"
    return m


cols = [ACCENT, GOOD, AMBER]
for k in range(SYM):
    for ai, (a, b) in enumerate(arc_base):
        la1, lo1 = base_pts[a % len(base_pts)]
        la2, lo2 = base_pts[b % len(base_pts)]
        lo2 += 30 * ((ai % 2) + 1)  # liga ao padrão vizinho: arcos mais longos
        p1, p2 = sp(la1, lo1 + 30 * k), sp(la2, lo2 + 30 * k)
        cu = bpy.data.curves.new("arc", "CURVE")
        cu.dimensions = "3D"
        cu.bevel_depth = 0.008
        spl = cu.splines.new("POLY")
        N = 40
        spl.points.add(N - 1)
        lift = 0.06 + 0.16 * (p1 - p2).length / (2 * R)
        for j in range(N):
            u = j / (N - 1)
            v = p1.slerp(p2, u) if hasattr(p1, "slerp") else p1.lerp(p2, u)
            v = v.normalized() * (R * (1 + lift * math.sin(math.pi * u)))
            spl.points[j].co = (*v, 1)
        ob = bpy.data.objects.new("arc", cu)
        s.collection.objects.link(ob)
        ob.parent = root
        ob.data.materials.append(arc_material(cols[ai % 3], ((ai * 0.37) % 1)))

# Anel orbital fino com partículas (inclinação constante, gira junto com o planeta)
bpy.ops.mesh.primitive_torus_add(major_radius=R * 1.42, minor_radius=0.004, major_segments=160, minor_segments=6)
ring = bpy.context.active_object
ring.rotation_euler = (math.radians(72), 0, math.radians(-18))
ring.data.materials.append(emissive("Ring", ACCENT, 1.2, base=(0, 0, 0)))

# Rotação: 30° por ciclo, exatamente um período do padrão
root.rotation_euler = (math.radians(18), 0, 0)
root.keyframe_insert("rotation_euler", frame=1)
root.rotation_euler = (math.radians(18), 0, math.radians(30))
root.keyframe_insert("rotation_euler", frame=FRAMES + 1)
linear(root)

# Poeira estelar fixa no fundo
st = emissive("Star", (0.6, 0.75, 1.0), 2, base=(0, 0, 0))
bpy.ops.mesh.primitive_ico_sphere_add(radius=0.012, subdivisions=1)
star = bpy.context.active_object
star.data.materials.append(st)
star.hide_render = True
for _ in range(220):
    o = star.copy()
    o.data = star.data
    o.hide_render = False
    o.location = (rnd.uniform(-14, 14), rnd.uniform(6, 14), rnd.uniform(-8, 8))
    s.collection.objects.link(o)

bpy.ops.object.light_add(type="AREA", location=(-5, -5, 5))
L = bpy.context.active_object
L.data.energy = 300
L.data.size = 6
L.rotation_euler = (Vector((0, 0, 0)) - L.location).to_track_quat("-Z", "Y").to_euler()
L.visible_camera = False

camera((3.0, -9.8, 1.9), (0.0, 0, 0.0), lens=42, fstop=6.3, focus=10.0)

if len(args) >= 3:
    render(out, int(args[1]), int(args[2]))
else:
    render(out)
