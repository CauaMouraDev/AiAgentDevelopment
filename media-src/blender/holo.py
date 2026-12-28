"""Peças comuns das cenas holográficas do Monixing: metal com varredura, etiquetas, mostrador, grade, engrenagem e fontes.
Cores de app/globals.css em linear. Precisa de fonttools e de node_modules (Space Grotesk e JetBrains Mono)."""
import math
import os
import sys
import tempfile

import bpy  # precisa vir antes do bmesh
import bmesh

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import ACCENT, AMBER, BAD, GOOD, area_light, args_out, camera, curve, emissive, glossy_floor, metal, reset  # noqa: F401

TAU = 2 * math.pi
CYAN2, SILVER, SURF, WHITE = (0.205, 0.65, 0.98), (0.69, 0.76, 0.85), (0.0037, 0.0116, 0.037), (0.81, 0.9, 1.0)
M_GREEN, M_BLUE, M_NAVY, M_SILVER, M_AMBER, M_RED = (0.01, 0.52, 0.27), (0.03, 0.36, 0.78), (0.03, 0.075, 0.18), (0.55, 0.64, 0.76), (0.75, 0.42, 0.07), (0.62, 0.06, 0.07)
args, PREVIEW = args_out()
S = None
_fonts = {}


def start(frames=96):
    global S
    S = reset(frames, res=(640, 360) if PREVIEW else (1280, 720), samples=10)
    S.cycles.denoising_quality, S.cycles.denoising_prefilter = "HIGH", "ACCURATE"
    S.cycles.transparent_max_bounces = 6
    return S


def run(update):
    if len(args) >= 3:
        for f in range(int(args[1]), int(args[2]) + 1):
            out = f"{args[0]}/f{f:04d}.png"
            if os.path.exists(out):
                continue
            S.frame_set(f)
            update(((f - 1) % S.frame_end) / S.frame_end)
            S.render.filepath = out
            bpy.ops.render.render(write_still=True)


def font(kind="mono"):
    if kind not in _fonts:
        from fontTools.ttLib import TTFont
        pkg = {"mono": "jetbrains-mono", "display": "space-grotesk"}[kind]
        n = pkg + "-latin-700-normal"
        f = TTFont(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../node_modules/@fontsource", pkg, "files", n + ".woff"))
        f.flavor = None
        dst = os.path.join(tempfile.mkdtemp(), n + ".ttf")
        f.save(dst)
        _fonts[kind] = bpy.data.fonts.load(dst)
    return _fonts[kind]


sm = lambda v: (lambda t: t * t * (3 - 2 * t))(max(0.0, min(1.0, v)))
seg = lambda t, a, b: sm((t - a) / (b - a))  # 0→1 suave entre a e b
bump = lambda t, a, b, c, d: seg(t, a, b) * (1 - seg(t, c, d))
polar = lambda r, a: (r * math.cos(a), r * math.sin(a))
circle = lambda r, z=0.0, n=128: [(*polar(r, TAU * k / n), z) for k in range(n)]
tiny = lambda k: (max(0.001, k),) * 3


def ngon(n, r, rot=0.0, samples=None):
    """Polígono regular; com samples, o mesmo contorno com mais pontos (para furos)."""
    if not samples:
        return [polar(r, rot + TAU * k / n) for k in range(n)]
    out = []
    for k in range(samples):
        a = TAU * k / samples
        d = (a - rot) % (TAU / n) - math.pi / n
        out.append(polar(r * math.cos(math.pi / n) / math.cos(d), a))
    return out


def rrect(w, h, r=0.12, n=6):
    return [(sx * (w / 2 - r) + r * math.cos(a0 + math.pi / 2 * k / n), sy * (h / 2 - r) + r * math.sin(a0 + math.pi / 2 * k / n))
            for sx, sy, a0 in ((1, 1, 0), (-1, 1, math.pi / 2), (-1, -1, math.pi), (1, -1, 1.5 * math.pi)) for k in range(n + 1)]


def cut(w, h, c=0.1):
    """Retângulo com dois cantos chanfrados, como botões e cartões do site."""
    x, y = w / 2, h / 2
    return [(-x, y), (x - c, y), (x, y - c), (x, -y), (-x + c, -y), (-x, -y + c)]


def empty(loc=(0, 0, 0), parent=None):
    o = bpy.data.objects.new("e", None)
    S.collection.objects.link(o)
    o.location, o.parent = loc, parent
    return o


def slab(pts, z0, z1, mat, parent=None, bevel=0.02, hole=None):
    n = len(pts)
    v, f = [], []
    for z in (z0, z1):
        v += [(x, y, z) for x, y in pts]
        if hole:
            v += [(x, y, z) for x, y in hole]
    if hole:
        m = 2 * n
        for k in range(n):
            j = (k + 1) % n
            f += [(k, j, n + j, n + k), (m + j, m + k, m + n + k, m + n + j), (j, k, m + k, m + j), (n + k, n + j, m + n + j, m + n + k)]
    else:
        f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [((k + 1) % n, k, n + k, n + (k + 1) % n) for k in range(n)]
    me = bpy.data.meshes.new("slab")
    me.from_pydata(v, [], f)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(30))
    o = bpy.data.objects.new("slab", me)
    S.collection.objects.link(o)
    me.materials.append(mat)
    if bevel:
        b = o.modifiers.new("b", "BEVEL")
        b.width, b.segments, b.limit_method, b.angle_limit, b.harden_normals = bevel, 3, "ANGLE", math.radians(40), True
    o.parent = parent
    return o


def line(pts, z, w, mat, parent=None, cyclic=True):
    return curve("l", [(x, y, z) for x, y in pts], w, mat, cyclic=cyclic, parent=parent)


def holo_metal(color, glow, em=0.12, lines=17, world=False):
    """world=True ancora as linhas no mundo: não esticam em peças que crescem."""
    m = metal("Holo", color, rough=0.2)
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    p.inputs["Emission Color"].default_value = (*glow, 1)
    tc, sep = nt.nodes.new("ShaderNodeTexCoord"), nt.nodes.new("ShaderNodeSeparateXYZ")
    if world:
        tc = nt.nodes.new("ShaderNodeNewGeometry")
    mul, sn, ma = (nt.nodes.new("ShaderNodeMath") for _ in range(3))
    mul.operation, sn.operation, ma.operation = "MULTIPLY", "SINE", "MULTIPLY_ADD"
    mul.inputs[1].default_value = TAU * lines
    ma.inputs[1].default_value, ma.inputs[2].default_value = em * 0.8, em
    for a, b in ((tc.outputs["Position" if world else "Object"], sep.inputs[0]), (sep.outputs["Z"], mul.inputs[0]), (mul.outputs[0], sn.inputs[0]), (sn.outputs[0], ma.inputs[0]), (ma.outputs[0], p.inputs["Emission Strength"])):
        nt.links.new(a, b)
    return m


glow = lambda color, k=3.0, alpha=1.0: emissive("Glow", color, k, base=(0, 0, 0), alpha=alpha)


def set_glow(mat, k=None, color=None):
    p = mat.node_tree.nodes["Principled BSDF"].inputs
    if k is not None:
        p["Emission Strength"].default_value = k
    if color is not None:
        p["Emission Color"].default_value = (*color, 1)


mixc = lambda a, b, t: tuple(x + (y - x) * t for x, y in zip(a, b))


def text(body, size, mat, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), kind="mono", extrude=0.0, spacing=1.08, align="CENTER", outline=False):
    c = bpy.data.curves.new("t", "FONT")
    c.body, c.size, c.font, c.align_x, c.align_y, c.space_character, c.extrude = body, size, font(kind), align, "CENTER", spacing, extrude
    if outline:
        c.fill_mode, c.extrude, c.bevel_depth = "NONE", 0, size * 0.017
    o = bpy.data.objects.new("t", c)
    S.collection.objects.link(o)
    c.materials.append(mat)
    o.location, o.rotation_euler, o.parent = loc, rot, parent
    return o


def tag(name, color=ACCENT, size=0.165, parent=None):
    """Etiqueta holográfica no plano XY local; gire com a câmera. Devolve (objeto, material da borda)."""
    e = empty(parent=parent)
    text(name, size, glow(WHITE, 1.6), e)
    pl = cut(0.775 * size * len(name) + size * 1.1, size * 1.7, size * 0.48)
    slab(pl, -0.03, -0.02, emissive("Pl", SURF, 1.0, base=(0, 0, 0), rough=1.0, alpha=0.88), e, 0)
    m = glow(color, 4)
    line(pl, -0.012, 0.008, m, e)
    return e, m


def gear(r, z0, z1, parent=None, em=0.12, up=True):
    """Engrenagem de 10 dentes da Monixing, com o diamante no centro."""
    G = r / 29.9
    e = empty(parent=parent)
    gp = [polar(q * G, TAU * t / 10 + math.radians(da)) for t in range(10) for da, q in ((-10.8, 25), (-6.84, 29.9), (6.84, 29.9), (10.8, 25))]
    gh = [(x * 18.9 * G / math.hypot(x, y), y * 18.9 * G / math.hypot(x, y)) for x, y in gp]
    slab(gp, z0, z1, metal("Gear", (0.02, 0.28, 0.16), rough=0.26, emission=GOOD, strength=em), e, r * 0.012, hole=gh)
    gl = glow((0.2, 0.95, 0.55), 2.8)
    line(gp, z1 + 0.003, r * 0.013, gl, e)
    slab(ngon(48, 18.9 * G), z0, z0 + (z1 - z0) * 0.7, emissive("Coin", GOOD, 0.3, base=(0, 0.05, 0.025)), e, 0)
    line(ngon(48, 16.2 * G), z0 + (z1 - z0) * 0.7 + 0.004, r * 0.018, gl, e)
    d = r * 0.30
    slab([(0, d), (d * 0.6, 0), (0, -d), (-d * 0.6, 0)], z0 + (z1 - z0) * 0.7, z1 + 0.01, glow((0.6, 1.0, 0.8), 2.4), e, 0)
    return e


def dial(r, ticks=120, z=0.0):
    d, big_m = glow(ACCENT, 1.0), glow(CYAN2, 2.6)
    line(ngon(128, r), z, 0.008, d)
    line(ngon(128, r * 0.86), z, 0.004, glow(ACCENT, 0.5))
    for k in range(ticks):
        big = k % 10 == 0
        x, y = polar(1, TAU * k / ticks)
        curve("tk", [(x * r * 0.94, y * r * 0.94, z), (x * r * (0.985 if big else 0.96), y * r * (0.985 if big else 0.96), z)], 0.013 if big else 0.007, big_m if big else d)


def stage(lights=True, grid=0.07):
    g = glow(ACCENT, grid)
    for k in range(-12, 13):
        curve("gx", [(k * 0.8, -5, -0.028), (k * 0.8, 11, -0.028)], 0.005, g)
        curve("gy", [(-10, k * 0.8 + 3, -0.028), (10, k * 0.8 + 3, -0.028)], 0.005, g)
    bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, -0.035))
    bpy.context.active_object.data.materials.append(glossy_floor(rough=0.34))
    if lights:
        area_light((-4, -4, 6), (0, 0, 0.6), 520, 4.5, color=(0.9, 0.95, 1.0))
        area_light((5, 3, 4), (0, 0, 0.6), 420, 3, color=(0.4, 0.75, 1.0), glossy=False)
        area_light((-3, 5, 3), (0, 0, 0.6), 260, 3, color=(0.4, 0.8, 0.9), glossy=False)


def ball(r, mat, parent=None, loc=(0, 0, 0), seg_=32):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, segments=seg_, ring_count=seg_ // 2, location=loc)
    o = bpy.context.active_object
    o.data.materials.append(mat)
    for p in o.data.polygons:
        p.use_smooth = True
    o.parent = parent
    return o
