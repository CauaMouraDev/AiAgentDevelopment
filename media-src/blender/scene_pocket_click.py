"""Gestão, bolso clicável. Usa as peças de scene_pocket.py em dois vídeos que se emendam no quadro 1:
  furado   (48 quadros, em ciclo): as moedas caem direto pelo furo, à espera do clique;
  conserto (192 quadros, uma vez): a engrenagem tapa o furo, o bolso enche, comemora e volta a abrir.
Uso: python scene_pocket_click.py furado|conserto <saida> <ini> <fim> [--preview]"""
import sys

argv = [x for x in sys.argv[1:] if not x.startswith("--")]
sys.argv = ["scene_pocket.py"] + (["--preview"] if "--preview" in sys.argv else [])
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import scene_pocket as w
from holo import AMBER, BAD, CYAN2, GOOD, ACCENT, TAU, bpy, bump, glow, line, math, mixc, ngon, seg, set_glow, tiny

LOOP, FULL = 48, 192
s = bpy.context.scene
s.frame_end = FULL
FALL, GAP = 24, 12  # duração da queda e intervalo entre moedas
click = line(ngon(64, 1), 0.02, 0.02, glow(AMBER, 5), w.root)


def leak(o, u, k):
    z = 4.3 - 4.41 * u * u - 0.2 * u
    a = seg(u, 0.0, 0.08) * (1 - seg(z, 0.42, 0.12) if z < 0.42 else 1.0) if 0 < u < 1.05 else 0
    o.location, o.scale = (0.09 * math.sin(k * 2.3), 0, max(z, 0.1)), tiny(a)
    o.rotation_euler = (math.pi / 2, 0.5 * math.sin(k + 5 * u), 0.8 * math.sin(4 * u + k))
    for c in o.children:
        c.hide_render = a < 0.01


def pose(f, mode):
    c = mode == "conserto"
    fix = seg(f, 22, 30) * (1 - seg(f, 158, 176)) if c else 0.0
    party = bump(f, 84, 92, 128, 146) if c else 0.0
    for k, o in enumerate(w.leak):
        # moeda k é solta nos quadros 1 + 12k (mod 48); no conserto, só seguem as que já caíam e as da reabertura
        age = (f - 1 - GAP * k) % LOOP
        born = f - age
        if c and 1 < born < FULL + 1 - 2 * GAP + 6:
            age = 99
        leak(o, age / FALL, k)
    set_glow(w.edge_m, 3.4 + 2.2 * party * abs(math.sin(TAU * f / 24)), mixc(mixc(ACCENT, BAD, 0.35), GOOD, fix))
    set_glow(w.stitch_m, 3, mixc(CYAN2, GOOD, fix))
    set_glow(w.tear_m, (3 + 3 * abs(math.sin(TAU * (f - 1) / 24))) * (1 - fix))
    u = seg(f, 3, 26) if c else 0
    w.patch.location = (2.9 * (1 - u), -0.42 - 0.9 * math.sin(math.pi * u), 0.74 + 1.2 * (1 - u))
    ps = seg(f, 1, 7) * (1 - seg(f, 158, 172)) if c else 0
    w.patch.scale = tiny(ps)
    w.gr.rotation_euler = (0, 0, TAU * 0.8 * (1 - u) + TAU * 0.35 * seg(f, 30, 160))
    for v, f0 in ((w.wave, 26),):
        q = (f - f0) / 14
        v.hide_render = not (c and 0 < q < 1)
        if c and 0 < q < 1:
            v.scale, v.data.bevel_depth = tiny(0.6 + 1.0 * q), 0.024 * (1 - q)
    # onda dourada no bolso no instante do clique
    q = (f - 1) / 12
    click.hide_render = not (c and 0 < q < 1)
    if c and 0 < q < 1:
        click.location, click.scale, click.data.bevel_depth = (0, 1.6, 0.4), tiny(0.4 + 1.5 * q), 0.03 * (1 - q)
    end = seg(f, 148, 158)
    for k, (o, (x, z)) in enumerate(zip(w.saved, w.REST)):
        t0 = 30 + 5 * k
        v = max(0.0, min(1.0, (f - t0) / 12)) if c else 0.0
        zz = 4.4 + (z - 4.4) * v * v
        if v >= 1:
            b = (f - t0 - 12) / 6
            zz += 0.07 * math.sin(math.pi * b) if 0 < b < 1 else 0
        for h0 in (90, 116):  # duas ondas de pulinhos com o bolso cheio
            b = (f - h0 - 2.2 * k) / 11
            zz += 0.17 * math.sin(math.pi * b) if 0 < b < 1 else 0
        o.location = (x * (0.35 + 0.65 * min(1, v * 1.2)), 0, zz)
        o.rotation_euler = (math.pi / 2, 0.12 * math.sin(k * 2.0) * v + 0.6 * (1 - v), 0.5 * (1 - v))
        a = seg(v, 0, 0.12) * (1 - end)
        o.scale = tiny(a)
        for ch in o.children:
            ch.hide_render = a < 0.01
        r = seg(f, 149, 170)
        m = w.motes[k]
        m.location = (x * (1 + 0.5 * r), -0.1, z + 2.0 * r)
        ma = bump(f, 149, 154, 160, 170) * (0.7 + 0.5 * (k % 3) / 2) if c else 0
        m.scale, m.hide_render = tiny(ma), ma < 0.01
    a1 = 1 - seg(f, 20, 25) + seg(f, 170, 179) if c else 1.0
    a2 = bump(f, 25, 31, 154, 162) * (1 + 0.10 * party * abs(math.sin(TAU * f / 24))) if c else 0.0
    for T, a in ((w.T1, a1), (w.T2, a2)):
        T.scale = tiny(a)
        for ch in T.children:
            ch.hide_render = a < 0.01


if len(argv) >= 4:
    for f in range(int(argv[2]), int(argv[3]) + 1):
        out = f"{argv[1]}/f{f:04d}.png"
        if os.path.exists(out):
            continue
        s.frame_set(f)
        pose(f, argv[0])
        s.render.filepath = out
        bpy.ops.render.render(write_still=True)
