"""Bake "Cute Little Kitty" (Diskette96, CC BY 4.0) into data for the real-time renderer.

blender -b -P src/3d/bake.py -- --out build/kitty [--coat black|orange]

Writes mesh, texture, bones and every clip as local bone matrices to kitty.json. The
page draws it flat, turns it to any heading and blends between clips.

Sitting comes from the author's clip; the other moves are posed here. Walking and running
are not baked at all: gait.js works them out live.
The model faces -Y, the floor is z = 0.
"""
import argparse
import base64
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

PIVOT = Vector((0, 0.08, 0))  # the floor point the cat turns around
REACH = 0.57  # pivot to the spot a paw pats
RATE = 24  # samples per second; the page interpolates

# frames / fps give the length; poses are written against those frame numbers.
CLIPS = {
    "drag": dict(frames=12, samples=24),
    "ball": dict(frames=36, samples=36),
    "stand": dict(frames=10, fps=4, loop=True, samples=20),
    "sit": dict(frames=12, fps=4, loop=True, samples=30),
    "sleep": dict(frames=10, fps=3.2, loop=True, samples=16),
    "pawR": dict(frames=10, fps=24, samples=20),
    "pawL": dict(frames=10, fps=24, samples=20),
    "paws": dict(frames=12, fps=23, samples=24),
    "settle": dict(frames=7, fps=14),
    "groom": dict(frames=20, fps=12),
    "lie": dict(frames=12, fps=10),
    "toSide": dict(frames=24, fps=12),
    "side": dict(frames=10, fps=2.8, loop=True, samples=16),
    "toBelly": dict(frames=24, fps=12),
    "belly": dict(frames=20, fps=5, loop=True, samples=30),
    "stretch": dict(frames=20, fps=10),
    "meow": dict(frames=12, fps=11),
    "purr": dict(frames=26, fps=10),
    "fall": dict(frames=42, fps=13),
    "curl": dict(frames=6, fps=24),
}
DRAG = dict(sweep=0.26, duty=0.55)
LIDS = [f"Bone.004.{s}.{i:03d}" for s in "LR" for i in range(2, 11)]
LEGS = {  # upper, lower, foot
    "FL": ("Bone.011.L.001", "Bone.013.L.001", "Bone.012.L.001"),
    "FR": ("Bone.011.R.001", "Bone.013.R.001", "Bone.012.R.001"),
    "HL": ("Bone.023.L", "Bone.024.L", "Bone.025.L"),
    "HR": ("Bone.023.R", "Bone.024.R", "Bone.025.R"),
}

ap = argparse.ArgumentParser()
ap.add_argument("--out", default="build/kitty")
ap.add_argument("--coat", default="black")
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])
here = os.path.dirname(os.path.abspath(__file__))
os.makedirs(args.out, exist_ok=True)

bpy.ops.wm.open_mainfile(filepath=os.path.join(here, "../../assets/cute-little-kitty/kitty.blend"), load_ui=False)
sc = bpy.context.scene
rig, mesh = bpy.data.objects["Kitty_Bones"], bpy.data.objects["Kitty_Poly"]
for t in rig.animation_data.nla_tracks:
    t.mute = True


# ---------------------------------------------------------------- colours

PALETTE = dict(
    black=dict(fur=(0.115, 0.105, 0.150), line=(0.40, 0.38, 0.50), lash=(0.72, 0.70, 0.80), ink=(0.115, 0.105, 0.150)),
    orange=dict(fur=(0.96, 0.62, 0.22), line=(0.62, 0.32, 0.10), lash=(0.35, 0.16, 0.05), ink=(0.45, 0.22, 0.07)),
)[args.coat]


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



# ----------------------------------------------------------------- posing


recolour(bpy.data.images["kitty_texture.jpg"])


def source(action, frame):
    """Every bone's own transform at one moment of an author clip."""
    a = bpy.data.actions[action]
    rig.animation_data.action = a
    if a.slots:
        rig.animation_data.action_slot = a.slots[0]
    sc.frame_set(int(frame), subframe=frame % 1)
    now = {pb.name: pb.matrix_basis.copy() for pb in rig.pose.bones}
    rig.animation_data.action = None  # or it would be evaluated again at render time
    return now


def apply(pose_a, pose_b=None, k=0.0):
    for pb in rig.pose.bones:
        m = pose_a[pb.name]
        pb.matrix_basis = m.lerp(pose_b[pb.name], k) if pose_b else m
    bpy.context.view_layer.update()


def ease(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def spin(name, deg, axis="X"):
    """Swing a bone about its own head, around a model axis."""
    pb = rig.pose.bones[name]
    h = pb.matrix.translation.copy()
    pb.matrix = Matrix.Translation(h) @ Matrix.Rotation(math.radians(deg), 4, axis) @ Matrix.Translation(-h) @ pb.matrix
    bpy.context.view_layer.update()


def lift(dz):
    pb = rig.pose.bones["Bone.010"]
    pb.matrix = Matrix.Translation((0, 0, dz)) @ pb.matrix
    bpy.context.view_layer.update()


def angle(v):
    return math.degrees(math.atan2(v.z, v.y))


def plant(leg, y, z, pitch=0.0):
    """Two-bone IK in the side plane: put the ankle at (y, z), stretching a little if needed."""
    up, low, foot = (rig.pose.bones[n] for n in LEGS[leg])
    level = foot.matrix.to_quaternion().copy() if leg not in LEVEL else LEVEL[leg]
    goal = Vector((0, y, z))

    def at(pb):
        p = pb.matrix.translation
        return Vector((0, p.y, p.z))

    a, b = (at(low) - at(up)).length, (at(foot) - at(low)).length
    d = max(abs(a - b) + 0.01, (goal - at(up)).length)
    if d > (a + b) * 0.995:
        k = min(1.35, d / ((a + b) * 0.995))
        up.matrix_basis = up.matrix_basis @ Matrix.Diagonal((1, k, 1, 1))
        bpy.context.view_layer.update()
        a, b = (at(low) - at(up)).length, (at(foot) - at(low)).length
        d = min(d, (a + b) * 0.9999)
    # Elbows bend backwards (+Y), so do the hocks.
    want = math.degrees(math.acos(max(-1, min(1, (a * a + d * d - b * b) / (2 * a * d)))))
    spin(up.name, angle(goal - at(up)) + want - angle(at(low) - at(up)))
    spin(low.name, angle(goal - at(low)) - angle(at(foot) - at(low)))
    m = (Matrix.Rotation(math.radians(pitch), 3, "X") @ level.to_matrix()).to_4x4()
    m.translation = foot.matrix.translation
    foot.matrix = m
    bpy.context.view_layer.update()


SIT, SLEEP, STAND = source("Sitting", 1), source("Sleeping", 1), source("Static", 1)
LEVEL, TURN = {}, 0.0  # TURN: how far a clip itself spins the cat, degrees
apply(STAND)
REST = {n: rig.pose.bones[b[2]].matrix.translation.copy() for n, b in LEGS.items()}
LEVEL = {n: rig.pose.bones[b[2]].matrix.to_quaternion().copy() for n, b in LEGS.items()}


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


def track(keys, i):
    """Value at frame i of a list of (frame, value) keys, eased between them."""
    for (a, x), (b, y) in zip(keys, keys[1:]):
        if i <= b:
            return x + (y - x) * ease((i - a) / (b - a))
    return keys[-1][1]


def wag(up=0.0, side=0.0, curl=0.0):
    """Tail: lift at the root, swing from side to side, curl along its length."""
    spin("Bone.015", up)
    for n in range(15, 21):
        spin(f"Bone.0{n}", side, "Y")
        if curl:
            spin(f"Bone.0{n}", curl, "Z")


def stance(back=0.0, down=0.0, pitch=0.0, chest=0.0, nod=0.0, feet=None):
    """Stand with the paws on the floor and move the body over them."""
    pb = rig.pose.bones["Bone.010"]
    pb.matrix = Matrix.Translation((0, back, -down)) @ pb.matrix
    bpy.context.view_layer.update()
    if pitch:
        spin("Bone", pitch)
    if chest:
        spin("Bone.004", chest)
    if nod:
        spin("Bone.002", nod)
    for leg, rest in REST.items():
        y, z, tip = (feet or {}).get(leg, (rest.y, rest.z, 0))
        plant(leg, y, z, tip)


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


def tumble(deg, axis, height, dip=0.0, lowest=0.03, rest=0.0):
    """Turn the whole cat about its middle, then rest it on the floor."""
    pb = rig.pose.bones["Bone.010"]
    c = Vector((0, 0.1, height))
    pb.matrix = Matrix.Translation(c) @ Matrix.Rotation(math.radians(deg), 4, axis) @ Matrix.Translation(-c) @ pb.matrix
    bpy.context.view_layer.update()
    if dip:  # bring the rump down to the floor
        pb.matrix = Matrix.Translation(c) @ Matrix.Rotation(math.radians(dip), 4, "X") @ Matrix.Translation(-c) @ pb.matrix
    bpy.context.view_layer.update()
    if rest:
        level(rest)
    ev = mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
    z = [(ev.matrix_world @ v.co).z for v in ev.data.vertices]
    up = lowest - (min(z) * (1 - rest) + min(z[k] for k in BODY) * rest)
    lift(up)
    return height + up


def now():
    return {pb.name: pb.matrix_basis.copy() for pb in rig.pose.bones}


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
    global TURN
    TURN = 0.0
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
        TURN = -360 * track([(2, 0), (23, 1)], i)
    elif clip == "fall":  # chase the tail, get dizzy, topple over, get up again
        bend = track([(0, 0), (4, 1), (20, 1), (23, 0)], i)
        over = track([(21, 0), (25, 1), (35, 1), (40, 0)], i)
        TURN = -720 * track([(1, 0), (23, 1)], i) - 50 * over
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


def pack(values, scale):
    a = np.clip(np.round(np.asarray(values, dtype=np.float64) * scale), -32767, 32767).astype("<i2")
    return base64.b64encode(a.tobytes()).decode()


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
    order = [b.name for b in rig.data.bones if b.name in used]  # parents come first
    order.sort(key=lambda n: len(rig.data.bones[n].parent_recursive))
    index = {n: i for i, n in enumerate(order)}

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

    parents = [index[rig.data.bones[n].parent.name] if rig.data.bones[n].parent else -1 for n in order]
    flat = lambda m: [m[r][c] for r in range(3) for c in range(4)]

    def local():
        now = {n: rig.pose.bones[n].matrix.copy() for n in order}
        return np.array([flat(now[n] if p < 0 else now[order[p]].inverted() @ now[n]) for n, p in zip(order, parents)])

    apply(STAND)
    widen_eyes()
    home = local()
    shut_eyes(1)
    closed = local()

    clips, stream = {}, []
    for name, c in CLIPS.items():
        n = c["frames"]
        cyclic = c.get("loop") or "fps" not in c
        seconds = (n if cyclic else n - 1) / c["fps"] if "fps" in c else None
        count = c.get("samples") or max(2, round(seconds * RATE))
        shots, turns = [], []
        for i in range(count):
            pose(name, i / count * n if cyclic else i / (count - 1) * (n - 1))
            shots.append(local())
            turns.append(round(TURN, 2))
        shots = np.array(shots)
        tracks = []
        for b in range(len(order)):
            t = shots[:, b]
            if np.abs(t - home[b]).max() < 1.5e-3:
                continue
            still = np.abs(t - t[0]).max() < 1.5e-3
            tracks.append([b, sum(len(x) for x in stream) // 12, 0 if still else 1])
            stream.append((t[:1] if still else t).ravel())
        clips[name] = dict(count=count, tracks=tracks)
        if seconds:
            clips[name]["seconds"] = round(seconds, 3)
        if c.get("loop"):
            clips[name]["loop"] = True
        if any(turns):
            clips[name]["turn"] = turns
        print(f"DONE {name}: {count} samples, {sum(t[2] for t in tracks)} moving bones", flush=True)
    radii = []
    for i in range(24):
        apply(STAND)
        tuck(1)
        tumble(-15 * i, "Y", ROLL_AXIS, rest=1)
        radii.append(sum((rig.pose.bones[b].matrix.translation.z for b in ("Bone.021", "Bone.004", "Bone.001"))) / 3)
    clips["ball"]["round"] = round(math.tau * sum(radii) / len(radii), 3)
    print("DONE roll radius", [round(x, 2) for x in radii])
    clips["drag"]["stride"] = round(DRAG["sweep"] / DRAG["duty"], 4)

    img = bpy.data.images["kitty_texture.jpg"]
    img.filepath_raw = os.path.abspath(os.path.join(args.out, "texture.png"))
    img.file_format = "PNG"
    img.save()
    lids = [index[n] for n in LIDS if n in index]
    bind = np.array([flat(rig.data.bones[n].matrix_local.inverted()) for n in order])
    stream = np.concatenate(stream)
    print("DONE range", np.abs(stream).max(), "corners", len(corners), "triangles", len(tris) // 3, "bones", len(order))
    data = dict(
        rig=dict(root=index["Bone.010"], hips=index["Bone"], chest=index["Bone.004"], head=index["Bone.002"],
                 tail=[index[f"Bone.0{n}"] for n in range(15, 21)], ears=[index["Bone.004.L"], index["Bone.004.R"]],
                 jaw=index["Bone.007"], muzzle=index["Bone.008"], eyes=[index["Bone.004.L.001"], index["Bone.004.R.001"]],
                 legs={n: [index[b] for b in LEGS[n]] for n in ("HL", "HR", "FL", "FR")}),
        reach=REACH, pivot=PIVOT.y, head=index["Bone.002"], lids=lids, parents=parents, clips=clips,
        line=PALETTE["line"], ink=PALETTE["ink"], lash=PALETTE["lash"], count=len(corners),
        bind=pack(bind, 8192), home=pack(home, 8192), closed=pack(closed[lids], 8192), stream=pack(stream, 8192),
        pos=pack(pos, 8192), nor=pack(nor, 32767), tex=pack(tex, 32767),
        bone=base64.b64encode(bytes(bone)).decode(), weight=base64.b64encode(bytes(weight)).decode(),
        tris=base64.b64encode(np.array(tris, dtype="<u2").tobytes()).decode(),
    )
    with open(os.path.join(args.out, "kitty.json"), "w") as f:
        json.dump(data, f)


export()
