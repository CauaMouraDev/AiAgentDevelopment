"""Utilidades comuns às cenas Monixing (Blender 5.x como módulo bpy)."""
import math
import os
import bpy

BG = (0.0018, 0.0045, 0.0095)        # #050b16 em linear, aproximado
ACCENT = (0.04, 0.48, 0.93)          # #38bdf8
CYAN = (0.02, 0.65, 0.84)
GOOD = (0.005, 0.69, 0.25)           # #10d98a
BAD = (1.0, 0.15, 0.15)              # #ff6b6b
AMBER = (0.89, 0.48, 0.07)           # #f2b84b


def reset(frames: int, res=(1280, 720), samples=32):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.device = "CPU"
    s.cycles.samples = samples
    s.cycles.use_adaptive_sampling = True
    s.cycles.use_denoising = True
    s.cycles.denoiser = "OPENIMAGEDENOISE"
    s.cycles.max_bounces = 4
    s.cycles.glossy_bounces = 2
    s.cycles.transmission_bounces = 2
    s.cycles.diffuse_bounces = 1
    s.render.resolution_x, s.render.resolution_y = res
    # MX_RES_PCT permite renderizar menor (ex.: 75 = 960×540) sem mudar a cena.
    s.render.resolution_percentage = int(os.environ.get("MX_RES_PCT", "100"))
    s.render.fps = 24
    s.render.use_persistent_data = True
    s.frame_start, s.frame_end = 1, frames
    s.render.image_settings.file_format = "PNG"
    s.view_settings.view_transform = "Standard"
    w = bpy.data.worlds.new("W")
    s.world = w
    w.use_nodes = True
    bgn = w.node_tree.nodes["Background"]
    bgn.inputs[0].default_value = (*BG, 1)
    bgn.inputs[1].default_value = 1.0
    return s


def emissive(name, color, strength=3.0, base=None, rough=0.25, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*(base or color), 1)
    p.inputs["Emission Color"].default_value = (*color, 1)
    p.inputs["Emission Strength"].default_value = strength
    p.inputs["Roughness"].default_value = rough
    if alpha < 1:
        p.inputs["Alpha"].default_value = alpha
    return m


def glossy_floor(name="Floor", color=(0.004, 0.008, 0.016), rough=0.14, metal=0.6):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    return m


def box(name, loc, size, mat):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    o.data.materials.append(mat)
    return o


def camera(loc, target, lens=35, fstop=None, focus=None):
    cam = bpy.data.cameras.new("Cam")
    cam.lens = lens
    o = bpy.data.objects.new("Cam", cam)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.scene.camera = o
    o.location = loc
    look_at(o, target)
    if fstop:
        cam.dof.use_dof = True
        cam.dof.aperture_fstop = fstop
        cam.dof.focus_distance = focus or (sum((a - b) ** 2 for a, b in zip(loc, target)) ** 0.5)
    return o


def look_at(o, target):
    from mathutils import Vector
    d = Vector(target) - Vector(o.location)
    o.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


def linear(o):
    ad = o.animation_data
    if ad and ad.action:
        for fc in fcurves(ad.action):
            for k in fc.keyframe_points:
                k.interpolation = "LINEAR"


def fcurves(action):
    # Blender 5: canais ficam em camadas/slots
    try:
        return list(action.fcurves)
    except AttributeError:
        out = []
        for layer in action.layers:
            for strip in layer.strips:
                for cb in strip.channelbags:
                    out.extend(cb.fcurves)
        return out


def render(outdir, start=None, end=None):
    s = bpy.context.scene
    for f in range(start or s.frame_start, (end or s.frame_end) + 1):
        s.frame_set(f)
        s.render.filepath = f"{outdir}/f{f:04d}.png"
        bpy.ops.render.render(write_still=True)


VIOLET = (0.36, 0.2, 0.95)


def pulse_material(color, phase, frames, sharp=14, gain=18, base=0.25):
    """Emissão com um pulso que percorre a curva (UV X de 0 a 1) uma vez por ciclo: loop sem emenda."""
    m = bpy.data.materials.new("Pulse")
    m.use_nodes = True
    t = m.node_tree
    for n in list(t.nodes):
        t.nodes.remove(n)
    out_ = t.nodes.new("ShaderNodeOutputMaterial")
    em = t.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (*color, 1)
    tc = t.nodes.new("ShaderNodeTexCoord")
    sep = t.nodes.new("ShaderNodeSeparateXYZ")
    sub = t.nodes.new("ShaderNodeMath"); sub.operation = "SUBTRACT"
    fr_ = t.nodes.new("ShaderNodeMath"); fr_.operation = "FRACT"
    pw = t.nodes.new("ShaderNodeMath"); pw.operation = "POWER"; pw.inputs[1].default_value = sharp
    ma = t.nodes.new("ShaderNodeMath"); ma.operation = "MULTIPLY_ADD"
    ma.inputs[1].default_value = gain; ma.inputs[2].default_value = base
    t.links.new(tc.outputs["UV"], sep.inputs[0])
    t.links.new(sep.outputs["X"], sub.inputs[0])
    t.links.new(sub.outputs[0], fr_.inputs[0])
    t.links.new(fr_.outputs[0], pw.inputs[0])
    t.links.new(pw.outputs[0], ma.inputs[0])
    t.links.new(ma.outputs[0], em.inputs["Strength"])
    t.links.new(em.outputs[0], out_.inputs["Surface"])
    sub.inputs[1].default_value = -phase
    sub.inputs[1].keyframe_insert("default_value", frame=1)
    sub.inputs[1].default_value = -phase - 1
    sub.inputs[1].keyframe_insert("default_value", frame=frames + 1)
    for fc in fcurves(t.animation_data.action):
        for k in fc.keyframe_points:
            k.interpolation = "LINEAR"
    return m


def rim_material(color, blend=0.08, strength=1.6, base=(0.004, 0.01, 0.02), rough=0.3, metal=0.0):
    """Superfície escura com brilho de borda (fresnel)."""
    m = bpy.data.materials.new("Rim")
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    o_ = nt.nodes.new("ShaderNodeOutputMaterial")
    mix = nt.nodes.new("ShaderNodeMixShader")
    fr = nt.nodes.new("ShaderNodeLayerWeight"); fr.inputs["Blend"].default_value = blend
    dark = nt.nodes.new("ShaderNodeBsdfPrincipled")
    dark.inputs["Base Color"].default_value = (*base, 1)
    dark.inputs["Roughness"].default_value = rough
    dark.inputs["Metallic"].default_value = metal
    rim = nt.nodes.new("ShaderNodeEmission")
    rim.inputs["Color"].default_value = (*color, 1); rim.inputs["Strength"].default_value = strength
    nt.links.new(fr.outputs["Fresnel"], mix.inputs[0])
    nt.links.new(dark.outputs[0], mix.inputs[1])
    nt.links.new(rim.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], o_.inputs["Surface"])
    return m


def metal(name, color, rough=0.22, emission=None, strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Metallic"].default_value = 1.0
    p.inputs["Roughness"].default_value = rough
    if emission:
        p.inputs["Emission Color"].default_value = (*emission, 1)
        p.inputs["Emission Strength"].default_value = strength
    return m


def curve(name, pts, bevel, mat, cyclic=False, parent=None):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = bevel
    cu.bevel_resolution = 3
    spl = cu.splines.new("POLY")
    spl.points.add(len(pts) - 1)
    for j, p in enumerate(pts):
        spl.points[j].co = (*p, 1)
    spl.use_cyclic_u = cyclic
    ob = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(ob)
    ob.data.materials.append(mat)
    if parent:
        ob.parent = parent
    return ob


def area_light(loc, target, energy, size, color=(1, 1, 1), glossy=True):
    from mathutils import Vector
    bpy.ops.object.light_add(type="AREA", location=loc)
    L = bpy.context.active_object
    L.data.energy = energy
    L.data.size = size
    L.data.color = color
    L.rotation_euler = (Vector(target) - L.location).to_track_quat("-Z", "Y").to_euler()
    L.visible_camera = False
    L.visible_glossy = glossy
    return L


def args_out():
    import sys
    preview = "--preview" in sys.argv
    a = [x for x in sys.argv[1:] if not x.startswith("--")]
    return a, preview
