"""Utilidades comuns às cenas Monixing (Blender 5.x como módulo bpy)."""
import math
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
    s.render.resolution_percentage = 100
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
