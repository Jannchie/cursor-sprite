"""Bake "Cute Little Kitty" (Diskette96, CC BY 4.0) into data for the real-time renderer.

blender -b -P src/3d/bake.py -- --out build/kitty

Writes mesh, texture, bones and every clip as local bone matrices to kitty.json. The
page draws it flat, turns it to any heading and blends between clips.

Sitting comes from the author's clip; the other moves are posed here. Walking and running
are not baked at all: gait.js works them out live.
The model faces -Y, the floor is z = 0.
"""
import argparse
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from posing import (CLIPS, DRAG, PIVOT, REST, Skeleton, apply, ease, lift, now, open_model, plant, spin, stance, stand,  # noqa: E402
                    track, twitch, wag)

REACH = 0.57  # pivot to the spot a paw pats
LIDS = [f"Bone.004.{s}.{i:03d}" for s in "LR" for i in range(2, 11)]
TAIL_BONES = [f"Bone.{n:03d}" for n in range(15, 21)]

ap = argparse.ArgumentParser()
ap.add_argument("--out", default="build/kitty")
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])
os.makedirs(args.out, exist_ok=True)

rig, mesh = open_model("cute-little-kitty/kitty.blend", TAIL_BONES)
sc = bpy.context.scene
for t in rig.animation_data.nla_tracks:
    t.mute = True


# ---------------------------------------------------------------- colours

PALETTE = dict(fur=(0.115, 0.105, 0.150), line=(0.40, 0.38, 0.50), lash=(0.72, 0.70, 0.80), ink=(0.115, 0.105, 0.150))


def recolour(img):
    """Repaint the author's texture in flat colours, region by region."""
    w, h = img.size
    px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[::-1].copy()
    rgb = px[..., :3]
    yy, xx = np.mgrid[0:h, 0:w]

    def box(x0, x1, y0, y1):
        return (xx > x0) & (xx < x1) & (yy > y0) & (yy < y1)

    pale = rgb[..., 2] > 0.45
    res = np.where(pale[..., None], np.array([0.985, 0.975, 0.945]), np.array(PALETTE["fur"]))
    ears = box(835, 925, 180, 325) | box(255, 325, 700, 820)
    res[ears & pale] = (0.95, 0.60, 0.62)
    nose = box(536, 566, 306, 350) & (rgb[..., 0] - rgb[..., 1] > 0.25) & (rgb[..., 2] > 0.3)
    res[nose] = (0.93, 0.47, 0.50)
    mouth = box(360, 484, 0, 222) & (rgb[..., 1] < 0.45)
    res[mouth] = (0.55, 0.16, 0.20)
    iris = np.hypot(xx - 335, yy - 384)
    res[iris < 33] = (0.42, 0.86, 0.62)
    res[iris < 23] = (0.05, 0.045, 0.07)
    res[np.hypot(xx - 341, yy - 370) < 9] = (1, 1, 1)
    res[box(350, 402, 438, 574)] = PALETTE["line"]  # whiskers
    px[..., :3] = res
    img.pixels = px[::-1].ravel().tolist()
    img.update()


recolour(bpy.data.images["kitty_texture.jpg"])

# ----------------------------------------------------------------- posing


def source(action, frame):
    """Every bone's own transform at one moment of an author clip."""
    a = bpy.data.actions[action]
    rig.animation_data.action = a
    if a.slots:
        rig.animation_data.action_slot = a.slots[0]
    sc.frame_set(int(frame), subframe=frame % 1)
    taken = now()
    rig.animation_data.action = None  # or it would be evaluated again at render time
    return taken


SIT, SLEEP, STAND = source("Sitting", 1), source("Sleeping", 1), source("Static", 1)
stand(STAND)


def shut_eyes(k):
    for n in LIDS:
        pb = rig.pose.bones[n]
        pb.matrix_basis = pb.matrix_basis.lerp(SLEEP[n], k)
    bpy.context.view_layer.update()


def mouth(k):
    spin("Bone.007", 70 * k)  # jaw
    spin("Bone.008", -20 * k)  # muzzle


def widen_eyes(k=0.20):
    """Lift the lids past the author's rest pose, for a friendlier look."""
    for n in LIDS:
        pb = rig.pose.bones[n]
        pb.location = pb.location - k * (SLEEP[n].translation - pb.location)
    bpy.context.view_layer.update()


def pat(clip, i):
    """Rock back and lift, then pounce: chest low, paw flat on the dot."""
    both = clip == "paws"
    if both:
        load = track([(0, 0.1), (4, 1), (5, 1), (7, 0)], i)
        hit = track([(4, 0), (6, 1), (8, 1), (11, 0.08)], i)
    else:
        load = track([(0, 0.15), (3, 1), (5, 0)], i)
        hit = track([(2, 0), (4, 1), (6, 1), (9, 0.08)], i)
    feet = {}
    for leg in ("FR", "FL") if both else (("FR",) if clip == "pawR" else ("FL",)):
        y, z = REST[leg].y, REST[leg].z
        high = (y - 0.10, z + (0.62 if both else 0.52))
        low = (PIVOT.y - REACH + 0.07, z)
        p = [a + (b - a) * load for a, b in zip((y, z), high)]
        p = [a + (b - a) * hit for a, b in zip(p, low)]
        feet[leg] = (p[0], p[1], 35 * load * (1 - hit))
    rear = 50 if both else 26
    stance(back=0.07 * load - 0.07 * hit, down=(0.02 if both else 0.05) * load + 0.11 * hit,
           pitch=-rear * load + 25 * hit, nod=rear * 0.55 * load - 8 * hit, feet=feet)
    wag(up=18 * hit - 26 * load)
    if both:
        if 5 <= i <= 8:
            mouth(0.7)
        return
    # One-handed: lean away from the raised paw, swing it out wide, then in onto the dot.
    side, s = ("R", -1) if clip == "pawR" else ("L", 1)
    spin("Bone.002", s * (15 * load - 11 * hit), "Y")
    spin("Bone.002", s * (16 * load - 6 * hit), "Z")
    spin(f"Bone.011.{side}.001", -s * 34 * load, "Y")
    spin(f"Bone.011.{side}.001", s * (30 * load - 15 * hit), "Z")


def loaf(k=1.0, breath=0.0):
    """Paws tucked in, belly on the floor, chin down."""
    tuck = {"FL": (-0.13, 0.05, 0), "FR": (-0.13, 0.05, 0), "HL": (0.20, 0.05, 0), "HR": (0.20, 0.05, 0)}
    feet = {n: (REST[n].y + (t[0] - REST[n].y) * k, REST[n].z + (t[1] - REST[n].z) * k, 0) for n, t in tuck.items()}
    stance(down=(0.275 - 0.014 * breath) * k, pitch=2 * k, feet=feet)
    spin("Bone.015", -66 * k)
    for n in range(16, 21):  # laid along the near side
        spin(f"Bone.0{n}", -34 * k, "Z")


def hide(u):
    """Down on its belly, forepaws over its eyes and ears flat; now and then an ear gives a twitch."""
    a = u * math.tau
    loaf(1, math.sin(a))
    spin("Bone.002", 24 + 1.2 * math.sin(a + 0.5))
    for side, s in (("L", 1), ("R", -1)):
        plant("F" + side, -0.80, 0.62, -80)
        flick = twitch(u, 0.3 if side == "L" else 0.36) + twitch(u, 0.8)
        spin(f"Bone.004.{side}", -26 + 22 * flick)
    shut_eyes(1)


def bow(k):
    """The long front stretch: chest to the floor, rump in the air."""
    feet = {n: (REST[n].y - 0.27 * k, REST[n].z, 0) for n in ("FL", "FR")}
    stance(back=0.05 * k, down=0.02 * k, pitch=27 * k, nod=-24 * k, feet=feet)
    wag(up=26 * k)


def tuck(k):
    """Long and low, limbs drawn in and head in line with the back, ready to roll sideways."""
    spin("Bone.004", 16 * k)
    spin("Bone.002", 40 * k)
    for side in "LR":
        spin(f"Bone.011.{side}.001", -58 * k)
        spin(f"Bone.013.{side}.001", -96 * k)
        spin(f"Bone.023.{side}", -104 * k)
        spin(f"Bone.024.{side}", 118 * k)
        spin(f"Bone.025.{side}", 20 * k)
    spin("Bone.015", -58 * k)
    for n in range(16, 21):
        spin(f"Bone.0{n}", -13 * k)


ROLL_AXIS = 0.50  # height of the line it turns about, as measured standing
FORE = [v.index for v in mesh.data.vertices if v.co.z > 0.62 and v.co.y < 0.0]
TAIL = {mesh.vertex_groups[f"Bone.0{n}"].index for n in range(15, 21)}
BODY = [v.index for v in mesh.data.vertices if sum(g.weight for g in v.groups if g.group in TAIL) < 0.3]  # the tail just trails along
RUMP = [v.index for v in mesh.data.vertices if v.co.z < 0.70 and 0.12 < v.co.y < 0.48]


def level(k=1.0):
    """Tip the lying cat until head and rump both rest on the floor; k below 1 goes part of the way."""
    for _ in range(4 if k > 0.99 else 1):
        ev = mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
        at = lambda ids: min((ev.matrix_world @ ev.data.vertices[i].co for i in ids), key=lambda p: p.z)
        a, b = at(FORE), at(RUMP)
        pb = rig.pose.bones["Bone.010"]
        c = Matrix.Translation(a)
        pb.matrix = c @ Matrix.Rotation(-k * math.atan2(b.z - a.z, max(0.2, b.y - a.y)), 4, "X") @ c.inverted() @ pb.matrix
        bpy.context.view_layer.update()


def tumble(deg, axis, height, lowest=0.03, rest=0.0):
    """Turn the whole cat about its middle, then rest it on the floor."""
    pb = rig.pose.bones["Bone.010"]
    c = Vector((0, 0.1, height))
    pb.matrix = Matrix.Translation(c) @ Matrix.Rotation(math.radians(deg), 4, axis) @ Matrix.Translation(-c) @ pb.matrix
    bpy.context.view_layer.update()
    if rest:
        level(rest)
    ev = mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
    z = [(ev.matrix_world @ v.co).z for v in ev.data.vertices]
    lift(lowest - (min(z) * (1 - rest) + min(z[k] for k in BODY) * rest))


def sprawl(deg, belly=0.0, breath=0.0):
    """Asleep on the floor, rolled `deg` degrees off its paws; belly 0 = on its side, 1 = paws in the air."""
    apply(STAND)
    loaf(1, breath)
    spin("Bone.002", 22)
    tucked = now()
    apply(STAND)
    for m, side in enumerate("LR"):
        out = 1 if side == "L" else -1
        spin(f"Bone.011.{side}.001", -34 - 14 * m + (18 - 8 * m) * belly)
        spin(f"Bone.013.{side}.001", -26 + 10 * m - 62 * belly)
        spin(f"Bone.023.{side}", -20 + 12 * m + 34 * belly)
        spin(f"Bone.024.{side}", 26 - 8 * m + 22 * belly)
        spin(f"Bone.023.{side}", -out * 20 * belly, "Y")
        spin(f"Bone.011.{side}.001", -out * 12 * belly, "Y")
    spin("Bone.004", 10 - 6 * belly + breath)
    spin("Bone.002", 12 - 8 * belly)
    spin("Bone.002", 26 * belly, "Y")
    spin("Bone.015", -58)
    for n in range(16, 21):
        spin(f"Bone.0{n}", -12 + 4 * belly, "Z")
    loose = now()
    apply(tucked, loose, ease(deg / 70))
    shut_eyes(1)
    tumble(deg, "Y", 0.36, rest=ease(deg / 80))


def pose(clip, i):
    """Put the rig in the pose for frame i (fractions welcome)."""
    c = CLIPS[clip]
    n = c["frames"]
    u, a = i / (n - 1), i / n * math.tau
    if clip in ("sit", "groom"):
        apply(source("Sitting", 1 + 149 * i / n) if clip == "sit" else SIT)
        widen_eyes()
        if clip == "groom":
            h = ease(i / 4) * ease((n - 1 - i) / 4)
            lick = math.sin(u * math.tau * 3)
            spin("Bone.002", (2 + 5 * lick) * h)
            spin("Bone.011.R.001", (-66 + 5 * lick) * h)
            spin("Bone.013.R.001", -68 * h)
            spin("Bone.011.R.001", 12 * h, "Z")
            shut_eyes(h)
            mouth(0.2 * h * (1 + lick))
        return
    if clip == "toSide":
        sprawl(84 * ease(u ** 0.9))
        return
    if clip == "side":
        sprawl(84, 0, math.sin(a))
        return
    if clip == "toBelly":
        h = ease(u)
        sprawl(84 + 82 * h, h)
        return
    if clip == "belly":
        sprawl(166 + 1.2 * math.sin(a), 1, 1.2 * math.sin(a * 2))
        twitch = max(0, math.sin(a * 6)) * (1 if 0.55 < i / n < 0.75 else 0)
        spin("Bone.013.R.001", 16 * twitch)
        return
    if clip == "settle":
        apply(STAND, SIT, ease(u))
        widen_eyes()
        return

    apply(STAND)
    widen_eyes()
    if clip == "stand":
        stance(down=0.006 + 0.006 * math.sin(a))
        wag(up=4 * math.sin(a), side=3.2 * math.sin(a))
    elif clip in ("pawR", "pawL", "paws"):
        pat(clip, i)
    elif clip == "lie":
        down = track([(2, 0), (8, 1)], i)
        if i < 3:
            apply(SIT, STAND, i / 3)
            widen_eyes()
        loaf(down)
        spin("Bone.002", track([(5, 0), (11, 22)], i))
        shut_eyes(track([(0, 0), (1, 1), (2, 1), (3, 0), (8, 0), (9, 1)], i))
    elif clip == "sleep":
        loaf(1, math.sin(a))
        spin("Bone.002", 22 - 1.6 * math.sin(a))
        shut_eyes(1)
    elif clip == "hide":
        hide(i / n)
    elif clip == "stretch":
        bow(track([(0, 0), (5, 1), (14, 1), (19, 0)], i))
        h = track([(3, 0), (6, 1), (13, 1), (16, 0)], i)
        shut_eyes(h)
        mouth(1.1 * h)
    elif clip == "meow":
        h = track([(0, 0), (2, 1), (8, 1), (11, 0)], i)
        stance(pitch=-5 * h, nod=-13 * h)
        wag(up=10 * h)
        mouth(h * (0.9 + 0.12 * math.sin(i * 1.7)))
    elif clip == "purr":  # one slow, blissful turn on the spot
        h = track([(0, 0), (4, 1), (21, 1), (25, 0)], i)
        step = i / 26 * math.tau * 4
        feet = {}
        for n2, ph in dict(HL=0, FR=0.4, HR=math.pi, FL=math.pi + 0.4).items():
            feet[n2] = (REST[n2].y, REST[n2].z + 0.05 * h * max(0, math.sin(step + ph)), 0)
        stance(down=0.02 * h + 0.008 * h * math.sin(i * 2.6), nod=-6 * h, feet=feet)
        wag(up=12 * h, side=5 * h * math.sin(step / 2))
        spin("Bone.002", 7 * h * math.sin(step / 2), "Y")
        shut_eyes(h)
    elif clip == "fall":  # chase the tail, get dizzy, topple over, get up again
        bend = track([(0, 0), (4, 1), (20, 1), (23, 0)], i)
        over = track([(21, 0), (25, 1), (35, 1), (40, 0)], i)
        step = i * 1.5
        if over < 0.02:
            feet = {}
            for n2, ph in dict(HL=0, FR=0.3, HR=math.pi, FL=math.pi + 0.3).items():
                w = math.sin(step + ph)
                feet[n2] = (REST[n2].y - 0.07 * bend * math.cos(step + ph), REST[n2].z + 0.10 * bend * max(0, w), 0)
            stance(down=0.05 * bend, feet=feet)
            spin("Bone.004", -26 * bend, "Z")
            spin("Bone.002", -38 * bend, "Z")
            wag(up=-34 * bend, curl=15 * bend)
        else:
            for m, side in enumerate("LR"):
                kick = 9 * math.sin(i * 1.3 + m * 2)
                spin(f"Bone.011.{side}.001", (-20 + kick) * over)
                spin(f"Bone.013.{side}.001", (-62 - kick) * over)
                spin(f"Bone.023.{side}", (14 - kick) * over)
                spin(f"Bone.024.{side}", (30 + kick) * over)
            spin("Bone.004", 14 * over)
            wag(up=-75 * over)
            spin("Bone.002", 38 * over)
            spin("Bone.002", 6 * math.sin(i * 0.9) * over, "Z")
            shut_eyes(1 if over > 0.5 else 0)
            mouth(0.35 * over)
            tumble(-158 * over, "Y", 0.42, rest=ease(over))
    elif clip == "curl":  # drop to the floor, ready to roll
        before = now()
        tuck(1)
        shut_eyes(1)
        tumble(0, "Y", ROLL_AXIS, rest=1)
        apply(before, now(), ease(u))
    elif clip == "ball":  # over once, back and belly to the floor in turn; driven by the distance scrolled
        tuck(1)
        shut_eyes(1)
        tumble(-360 * i / n, "Y", ROLL_AXIS, rest=1)
    elif clip == "drag":  # both paws clamped on the dot, hind legs scrambling after
        t = i / n
        feet = {k: (PIVOT.y - REACH + 0.07, REST[k].z, 0) for k in ("FL", "FR")}
        s, duty = DRAG["sweep"], DRAG["duty"]
        for m, k in enumerate(("HL", "HR")):
            p = (t - m * 0.5) % 1
            y, z = REST[k].y - 0.04, REST[k].z
            if p < duty:
                feet[k] = (y - s / 2 + s * p / duty, z, 0)
            else:
                q = (p - duty) / (1 - duty)
                feet[k] = (y + s / 2 - s * ease(q), z + 0.09 * math.sin(math.pi * q), 20 * math.sin(math.pi * q))
        stance(back=-0.07, down=0.09 + 0.012 * math.cos(a * 2), pitch=20, nod=-16, feet=feet)
        wag(up=10 + 6 * math.sin(a), side=5 * math.sin(a))


# ----------------------------------------------------------------- export


def export():
    # The skin: smoothed once, split where the texture has seams, four bones to a vertex.
    # Made from a copy: the original stays on its bones, since poses are set down on the floor by measuring it.
    plain = mesh.copy()
    plain.data = mesh.data.copy()
    sc.collection.objects.link(plain)
    for m in list(plain.modifiers):
        plain.modifiers.remove(m)
    sub = plain.modifiers.new("sub", "SUBSURF")
    sub.levels = 1
    dg = bpy.context.evaluated_depsgraph_get()
    skin = bpy.data.meshes.new_from_object(plain.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    groups = [g.name for g in mesh.vertex_groups]
    deform = {b.name for b in rig.data.bones if b.use_deform}
    to_rig = rig.matrix_world.inverted() @ mesh.matrix_world
    weights = []
    used = set()
    for v in skin.vertices:
        w = sorted(((g.weight, groups[g.group]) for g in v.groups if groups[g.group] in deform and g.weight > 0.01), reverse=True)[:4]
        total = sum(x for x, _ in w) or 1
        w = [(x / total, n) for x, n in w] or [(1.0, "Bone")]
        used.update(n for _, n in w)
        weights.append(w)
    for n in list(used):  # parents are needed to place their children
        b = rig.data.bones[n]
        while b.parent:
            b = b.parent
            used.add(b.name)
    bones = Skeleton([b.name for b in rig.data.bones if b.name in used])
    order, index = bones.order, bones.index

    skin.calc_loop_triangles()
    uv = skin.uv_layers.active.data
    seen, corners, tris = {}, [], []
    for t in skin.loop_triangles:
        for loop in t.loops:
            vi = skin.loops[loop].vertex_index
            key = (vi, round(uv[loop].uv.x * 4096), round(uv[loop].uv.y * 4096))
            if key not in seen:
                seen[key] = len(corners)
                corners.append(key)
            tris.append(seen[key])
    pos, nor, tex, bone, weight = [], [], [], [], []
    for vi, tu, tv in corners:
        v = skin.vertices[vi]
        pos += list(to_rig @ v.co)
        nor += list((to_rig.to_3x3() @ v.normal).normalized())
        tex += [tu / 4096, 1 - tv / 4096]
        w = weights[vi] + [(0, order[0])] * (4 - len(weights[vi]))
        q = [round(x * 255) for x, _ in w]
        q[0] += 255 - sum(q)
        weight += q
        bone += [index[n] for _, n in w]

    apply(STAND)
    widen_eyes()
    home = bones.local()
    shut_eyes(1)
    closed = bones.local()
    clips, stream = bones.record(CLIPS, pose, home)

    def ball(deg):
        apply(STAND)
        tuck(1)
        tumble(deg, "Y", ROLL_AXIS, rest=1)

    clips["ball"]["round"] = bones.roll(ball)

    img = bpy.data.images["kitty_texture.jpg"]
    img.filepath_raw = os.path.abspath(os.path.join(args.out, "texture.png"))
    img.file_format = "PNG"
    img.save()
    bones.write(os.path.join(args.out, "kitty.json"), LIDS, home, closed, clips, stream, dict(pos=pos, nor=nor, tex=tex, bone=bone, weight=weight, tris=tris),
                reach=REACH, line=PALETTE["line"], ink=PALETTE["ink"], lash=PALETTE["lash"])


export()
