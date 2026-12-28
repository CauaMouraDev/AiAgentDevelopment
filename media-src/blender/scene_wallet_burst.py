"""Carteira, resposta ao clique na moeda: moedas caem no círculo, enchem e transbordam sobre as fatias.
Começa e termina exatamente no quadro 1 de scene_wallet.py, para emendar com o ciclo normal. A queda é simulação física (Bullet).
Uso: python scene_wallet_burst.py sim <moedas.npz>
     python scene_wallet_burst.py render <moedas.npz> <saida> <frame_ini> <frame_fim> [--preview]"""
import math
import os
import random
import sys

import bpy
import numpy as np

N, FR = 168, 24
TAU = 2 * math.pi
RC, TC = 0.17, 0.05            # raio e espessura das moedas pequenas
LEVELS, PER, V0, Z0 = 66, 8, 4.0, 4.2
START, DROP = 7, 2.75          # primeiro quadro da queda e duração do jorro (s)
TOP = 0.78                     # topo das fatias com a flutuação suspensa


def turns(f):
    """Voltas do anel até o quadro f: mesma velocidade do ciclo normal nas pontas, mais lento no meio."""
    u = (f - 1) / N
    return u + 0.4 * math.sin(TAU * u) / TAU


def sm(x, a, b):
    x = max(0.0, min(1.0, (x - a) / (b - a)))
    return x * x * (3 - 2 * x)


def hold(f):
    return sm(f, 1, 14) * (1 - sm(f, 150, N + 1))


def coin_z(f, t):
    """A moeda grande dá um pulo no clique, sobe junto com o monte e desce no fim."""
    e = hold(f)
    base = 1.0 + 0.03 * math.sin(TAU * 2 * t) * (1 - e)
    return base + 0.62 * sm(f, 16, 74) * (1 - sm(f, 134, 166)) + 0.10 * math.sin(math.pi * sm(f, 1, 13))


def coin_angle(t):
    th = 0.7 + TAU * t
    return th - 0.32 * math.sin(2 * th)


def simulate(path):
    random.seed(11)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.fps, s.frame_start, s.frame_end = FR, 1, N
    bpy.ops.rigidbody.world_add()
    w = s.rigidbody_world
    w.substeps_per_frame, w.solver_iterations = 30, 20
    w.point_cache.frame_start, w.point_cache.frame_end = 1, N

    def body(o, kind, shape, fr, **kw):
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        bpy.ops.rigidbody.object_add(type=kind)
        o.select_set(False)
        r = o.rigid_body
        r.collision_shape, r.friction, r.restitution = shape, fr, 0.18
        r.use_margin, r.collision_margin = True, 0.004
        for k, v in kw.items():
            setattr(r, k, v)

    def lathe(prof, n=96):
        v = [(r * math.cos(TAU * k / n), r * math.sin(TAU * k / n), z) for k in range(n) for r, z in prof]
        m = len(prof)
        f = [(k * m + j, ((k + 1) % n) * m + j, ((k + 1) % n) * m + (j + 1) % m, k * m + (j + 1) % m) for k in range(n) for j in range(m)]
        me = bpy.data.meshes.new("l")
        me.from_pydata(v, [], f)
        o = bpy.data.objects.new("l", me)
        s.collection.objects.link(o)
        return o

    def linear(o):
        for l in o.animation_data.action.layers:
            for st in l.strips:
                for cb in st.channelbags:
                    for fc in cb.fcurves:
                        for k in fc.keyframe_points:
                            k.interpolation = "LINEAR"

    ring = lathe([(0.95, 0.0), (2.05, 0.0), (2.05, TOP), (0.95, TOP)])
    body(ring, "PASSIVE", "MESH", 0.35, kinematic=True)
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.54, depth=0.13)
    big = bpy.context.active_object
    body(big, "PASSIVE", "CYLINDER", 0.3, kinematic=True)
    for f in range(1, N + 1):
        t = turns(f)
        ring.rotation_euler = (0, 0, -TAU * t)
        ring.keyframe_insert("rotation_euler", frame=f)
        big.rotation_mode = "XYZ"
        big.location, big.rotation_euler = (0, 0, coin_z(f, t)), (math.pi / 2, 0, coin_angle(t))
        big.keyframe_insert("location", frame=f)
        big.keyframe_insert("rotation_euler", frame=f)
    linear(ring), linear(big)
    for r, z in ((0.95, 0.124), (9, -0.035)):
        bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=r, depth=0.5, location=(0, 0, z - 0.25))
        body(bpy.context.active_object, "PASSIVE", "CYLINDER", 0.6)
    coins = []
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=RC, depth=TC)
    proto = bpy.context.active_object
    for l in range(LEVELS):
        off = 0.29 * l  # jorro em espiral
        for k in range(PER):
            o = proto.copy()
            s.collection.objects.link(o)
            a, r = off + TAU * k / PER + random.uniform(-.05, .05), random.uniform(0.50, 0.68)
            x, y = r * math.cos(a), r * math.sin(a)
            o.rotation_euler = (random.uniform(-.35, .35), random.uniform(-.35, .35), random.uniform(0, TAU))
            rel = START + DROP * FR * l / LEVELS           # quadro em que a moeda é solta
            body(o, "ACTIVE", "CYLINDER", 0.5, mass=0.05, linear_damping=0.02, angular_damping=0.08)
            kf = int(rel) + 1
            for f in (1, kf + 1):
                o.location = (x, y, Z0 + V0 * (rel - f) / FR)
                o.keyframe_insert("location", frame=f)
            linear(o)
            o.rigid_body.kinematic = True
            o.rigid_body.keyframe_insert("kinematic", frame=1)
            o.rigid_body.kinematic = False
            o.rigid_body.keyframe_insert("kinematic", frame=kf)
            coins.append(o)
    bpy.data.objects.remove(proto)
    P_, Q_ = np.zeros((N, len(coins), 3), "f4"), np.zeros((N, len(coins), 4), "f4")
    for f in range(1, N + 1):
        s.frame_set(f)
        dg = bpy.context.evaluated_depsgraph_get()
        for i, o in enumerate(coins):
            m = o.evaluated_get(dg).matrix_world
            P_[f - 1, i], q = m.translation, m.to_quaternion()
            if f > 1 and np.dot(Q_[f - 2, i], q) < 0:
                q = -q
            Q_[f - 1, i] = q
    np.savez_compressed(path, p=P_, q=Q_)
    for f in (30, 50, 70, 90, 120):
        p = P_[f - 1]
        r = np.hypot(p[:, 0], p[:, 1])
        v = p[:, 2] < 3
        print("quadro", f, "no poço", int((v & (r < .95)).sum()), "sobre as fatias", int((v & (r >= .95) & (r < 2.05) & (p[:, 2] > .7)).sum()),
              "no mostrador", int((v & (r >= 2.05)).sum()), "presas dentro da fatia", int((v & (r > 1.0) & (r < 2.0) & (p[:, 2] < .7)).sum()), "topo", round(float(p[v & (r < .9), 2].max(initial=0)), 2))


def render(path, out, a, b):
    sys.argv = ["scene_wallet.py"] + (["--preview"] if "--preview" in sys.argv else [])
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import scene_wallet as w
    from mathutils import Quaternion
    s = w.s
    s.frame_end = N
    if s.render.resolution_x == 1600:
        s.render.resolution_x, s.render.resolution_y = 1280, 720
    d = np.load(path)
    pos, quat = d["p"], d["q"]
    # moeda pequena: borda serrilhada, aro, contorno aceso e R$ nas duas faces, tudo em uma malha só
    par = w.empty("proto")
    parts = [w.slab([w.polar(RC * (1 if k % 4 < 2 else .965), TAU * k / 96) for k in range(96)], -TC * .4, TC * .4, w.gold_dark, par, 0),
             w.slab([w.polar(RC * .985, TAU * k / 64) for k in range(64)], -TC / 2, TC / 2, w.gold, par, 0, hole=[w.polar(RC * .8, TAU * k / 64) for k in range(64)])]
    for side in (0, 1):
        f = w.empty("f", parent=par)
        f.rotation_euler = (0, math.pi * side, 0)
        parts.append(w.curve("c", w.circle(RC * .82, TC / 2, 40), .0045, w.gold_lit, cyclic=True, parent=f))
        c = bpy.data.curves.new("rs", "FONT")
        c.body, c.size, c.font, c.align_x, c.align_y, c.extrude = "R$", .15, w.MONO, "CENTER", "CENTER", .004
        c.resolution_u = 3
        o = bpy.data.objects.new("rs", c)
        s.collection.objects.link(o)
        o.data.materials.append(w.emissive("RSs", (1.0, .74, .32), 1.1, base=(.5, .3, .06)))
        o.parent, o.location = f, (0, 0, TC * .4 + .004)
        parts.append(o)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    import bmesh
    bm, mats = bmesh.new(), []
    for o in parts:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        me.transform(o.matrix_world)
        base = len(mats)
        mats += list(me.materials) or [w.gold]
        k = len(bm.faces)
        bm.from_mesh(me)
        bm.faces.ensure_lookup_table()
        for fc in bm.faces[k:]:
            fc.material_index += base
    mesh = bpy.data.meshes.new("coin")
    bm.to_mesh(mesh)
    for m in mats:
        mesh.materials.append(m)
    for o in parts:
        bpy.data.objects.remove(o)
    objs = []
    for i in range(pos.shape[1]):
        o = bpy.data.objects.new("m", mesh)
        s.collection.objects.link(o)
        o.rotation_mode = "QUATERNION"
        objs.append(o)
    # onda de luz que sai da moeda no clique e quando o círculo transborda
    waves = [(w.curve("wv", w.circle(1.0, 0), .018, w.emissive("Wv", (1.0, .62, .18), 5, base=(0, 0, 0)), cyclic=True), f0, z) for f0, z in ((2, .95), (56, .86))]
    rnd = random.Random(5)
    delay = [rnd.uniform(0, 7) for _ in objs]
    rmax = np.hypot(pos[125, :, 0], pos[125, :, 1])
    s.render.use_motion_blur, s.render.motion_blur_shutter = True, 0.22

    def place(f):
        """Moedas no quadro f (interpolável): as de fora somem primeiro, como se o dinheiro fosse recolhido para o centro."""
        k = max(0, min(N - 1, f - 1))
        for i, o in enumerate(objs):
            t0 = 128 + 16 * max(0.0, 1 - rmax[i] / 2.7) + delay[i]
            u = sm(f, t0, t0 + 9)
            o.location = (pos[k, i, 0], pos[k, i, 1], pos[k, i, 2] + .25 * u)
            o.rotation_quaternion = Quaternion(quat[k, i])
            o.scale = (max(1 - u, 1e-4),) * 3

    for f in range(a, b + 1):
        fn = f"{out}/f{f:04d}.png"
        if os.path.exists(fn):
            continue
        for o in objs:
            o.animation_data_clear()
        for g in (f - 1, f, f + 1):
            place(g)
            for o in objs:
                o.keyframe_insert("location", frame=g)
                o.keyframe_insert("rotation_quaternion", frame=g)
        s.frame_set(f)
        place(f)
        t = turns(f)
        w.update(1 + 120 * t)
        e = hold(f)
        for k, it in enumerate(w.items):
            lift = it["g"].location.z
            dz = (.06 - lift) * e
            it["g"].location.z += dz
            it["tag"].location.z += dz
            it["stem"].location.z += dz
        w.coin.location = (0, 0, coin_z(f, t))
        for o, f0, z in waves:
            u = (f - f0) / 13
            o.hide_render = not 0 <= u < 1
            o.location, o.scale = (0, 0, z), (.5 + 1.6 * u,) * 2 + (1,)
            o.data.bevel_depth = .018 * (1 - u) + .001
        for i, o in enumerate(objs):
            o.hide_render = o.scale[0] < .01 or o.location.z > 5
        s.render.filepath = fn
        bpy.ops.render.render(write_still=True)


av = [x for x in sys.argv[1:] if not x.startswith("--")]
if av and av[0] == "sim":
    simulate(av[1])
elif av:
    render(av[1], av[2], int(av[3]), int(av[4]))
