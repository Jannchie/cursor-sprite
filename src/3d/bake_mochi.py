"""Bake the original chibi cat "Mochi" into data for the real-time renderer.

blender -b -P src/3d/bake_mochi.py -- --out build/mochi

Opens assets/mochi/mochi.blend (made by mochi_build.py), paints it in flat vertex colours,
poses every clip on its rig and writes mesh, bones and clips as local bone matrices to
mochi.json. The page draws it flat, turns it to any heading and blends between clips.

The model faces -Y, the floor is z = 0. Same bone names as the old kitty, so gait.js,
blend.js and cat.js drive it unchanged (walking and running are not baked at all).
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
REACH = 0.50  # pivot to the spot a paw pats
EYE_X, EYE_Z = 0.150, 0.845  # eye centres, as built
EYE_R = 0.100
EYE_DISC = (335.5, 384.5)  # where the shader draws the iris, in 1024ths of the uv square
EYE_SCALE = 36.0 / EYE_R  # pixels of the iris disc per floor unit across the eyeball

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
LIDS = ["Bone.004.L.011", "Bone.004.R.011"]
LID_SINK = 0.105  # how far the lid shells slide into the head to open the eyes
LEGS = {  # upper, lower, foot
    "FL": ("Bone.011.L.001", "Bone.013.L.001", "Bone.012.L.001"),
    "FR": ("Bone.011.R.001", "Bone.013.R.001", "Bone.012.R.001"),
    "HL": ("Bone.023.L", "Bone.024.L", "Bone.025.L"),
    "HR": ("Bone.023.R", "Bone.024.R", "Bone.025.R"),
}
TAIL0 = 30  # tail bones Bone.030..Bone.036 (Bone.015..Bone.021 are in use elsewhere)
TAIL_BONES = [f"Bone.{n:03d}" for n in range(TAIL0, TAIL0 + 7)]

ap = argparse.ArgumentParser()
ap.add_argument("--out", default="build/mochi")
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])
here = os.path.dirname(os.path.abspath(__file__))
os.makedirs(args.out, exist_ok=True)

bpy.ops.wm.open_mainfile(filepath=os.path.join(here, "../../assets/mochi/mochi.blend"), load_ui=False)
sc = bpy.context.scene
rig, mesh = bpy.data.objects["Kitty_Bones"], bpy.data.objects["Kitty_Poly"]

# ---------------------------------------------------------------- colours

PALETTE = dict(
    fur=(0.985, 0.98, 0.965),
    blue=(0.455, 0.63, 0.735),
    mint=(0.78, 0.89, 0.91),
    tongue=(0.94, 0.62, 0.68),
    dark=(0.085, 0.085, 0.10),
    sclera=(0.99, 0.99, 0.98),
)
HEAD_C = Vector((0.0, -0.10, 0.92))


def ease(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def cap_line(a):
    """How low the blue cap comes down the head, as a function of azimuth (0 = front)."""
    a = (a + math.pi) % (2 * math.pi) - math.pi
    peak = 0.070 * math.exp(-(a / 0.28) ** 2)  # the point of the fringe between the eyes
    brow = 0.035 * (math.exp(-((a - 0.70) / 0.34) ** 2) + math.exp(-((a + 0.70) / 0.34) ** 2))  # rises over the eyes
    side = 0.10 * ease((abs(a) - 1.15) / 0.45) if abs(a) > 1.15 else 0.0  # drops again behind the cheeks
    return 1.055 - peak + brow - side


# ---------------------------------------------------------------- posing

IDENT = {pb.name: Matrix.Identity(4) for pb in rig.pose.bones}


def now():
    return {pb.name: pb.matrix_basis.copy() for pb in rig.pose.bones}


def apply(pose_a, pose_b=None, k=0.0):
    for pb in rig.pose.bones:
        m = pose_a[pb.name]
        pb.matrix_basis = m.lerp(pose_b[pb.name], k) if pose_b else m
    bpy.context.view_layer.update()


apply(IDENT)
for lid in LIDS:  # eyes open: the lid shells sit inside the head
    pb = rig.pose.bones[lid]
    pb.matrix = Matrix.Translation((0, LID_SINK, 0)) @ pb.matrix
bpy.context.view_layer.update()
STAND = now()
LID_OPEN = {n: STAND[n].copy() for n in LIDS}
LID_SHUT = {n: IDENT[n].copy() for n in LIDS}


def shut_eyes(k):
    for n in LIDS:
        pb = rig.pose.bones[n]
        pb.matrix_basis = LID_OPEN[n].lerp(LID_SHUT[n], k)
    bpy.context.view_layer.update()


def widen_eyes(k=0.0):
    pass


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


apply(STAND)
REST = {n: rig.pose.bones[b[2]].matrix.translation.copy() for n, b in LEGS.items()}
LEVEL = {n: rig.pose.bones[b[2]].matrix.to_quaternion().copy() for n, b in LEGS.items()}
TURN = 0.0  # how far a clip itself spins the cat, degrees


def track(keys, i):
    """Value at frame i of a list of (frame, value) keys, eased between them."""
    for (a, x), (b, y) in zip(keys, keys[1:]):
        if i <= b:
            return x + (y - x) * ease((i - a) / (b - a))
    return keys[-1][1]


def wag(up=0.0, side=0.0, curl=0.0):
    """Tail: lift at the root, swing from side to side, curl along its length."""
    spin(f"Bone.{TAIL0:03d}", up)
    for n in range(TAIL0, TAIL0 + 7):
        spin(f"Bone.{n:03d}", side, "Y")
        if curl:
            spin(f"Bone.{n:03d}", curl, "Z")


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


# ---------------------------------------------------------------- the poses


def sit_pose(breath=0.0):
    """Rump on the floor, chest up, front paws straight down, hind paws forward."""
    apply(STAND)
    stance(back=0.07, down=0.165, pitch=-30 - 0.8 * breath, chest=-14, nod=2 + 1.2 * breath,
           feet={"FL": (-0.01, 0.075, 0), "FR": (-0.01, 0.075, 0), "HL": (0.20, 0.075, 0), "HR": (0.20, 0.075, 0)})
    wag(up=34 + 2 * breath, side=0)
    return now()


SIT = sit_pose()


def mouth(k):
    pass  # the smile is part of the face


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
    for leg in (("FR", "FL") if both else (("FR",) if clip == "pawR" else ("FL",))):
        y, z = REST[leg].y, REST[leg].z
        high = (y - 0.08, z + (0.50 if both else 0.44))
        low = (PIVOT.y - REACH + 0.07, z)
        p = [a + (b - a) * load for a, b in zip((y, z), high)]
        p = [a + (b - a) * hit for a, b in zip(p, low)]
        feet[leg] = (p[0], p[1], 35 * load * (1 - hit))
    rear = 44 if both else 24
    stance(back=0.06 * load - 0.06 * hit, down=(0.02 if both else 0.045) * load + 0.10 * hit,
           pitch=-rear * load + 22 * hit, nod=rear * 0.5 * load - 8 * hit, feet=feet)
    wag(up=18 * hit - 24 * load)
    if both:
        return
    side, s = ("R", -1) if clip == "pawR" else ("L", 1)
    spin("Bone.002", s * (14 * load - 10 * hit), "Y")
    spin("Bone.002", s * (15 * load - 6 * hit), "Z")
    spin(f"Bone.011.{side}.001", -s * 30 * load, "Y")
    spin(f"Bone.011.{side}.001", s * (26 * load - 12 * hit), "Z")


def loaf(k=1.0, breath=0.0):
    """Paws tucked in, belly on the floor, chin down."""
    tuck = {"FL": (-0.06, 0.05, 0), "FR": (-0.06, 0.05, 0), "HL": (0.22, 0.05, 0), "HR": (0.22, 0.05, 0)}
    feet = {n: (REST[n].y + (t[0] - REST[n].y) * k, REST[n].z + (t[1] - REST[n].z) * k, 0) for n, t in tuck.items()}
    stance(back=0.02 * k, down=(0.245 - 0.010 * breath) * k, pitch=2 * k, nod=4 * k, feet=feet)
    spin(f"Bone.{TAIL0:03d}", -52 * k)
    for n in range(TAIL0 + 1, TAIL0 + 7):  # laid along the near side
        spin(f"Bone.{n:03d}", -24 * k, "Z")
    for side in "LR":
        spin(f"Bone.011.{side}.001", -30 * k)
        spin(f"Bone.013.{side}.001", 24 * k)


def bow(k):
    """The long front stretch: chest to the floor, rump in the air."""
    feet = {n: (REST[n].y - 0.20 * k, REST[n].z, 0) for n in ("FL", "FR")}
    stance(back=0.04 * k, down=0.02 * k, pitch=24 * k, nod=-22 * k, feet=feet)
    wag(up=24 * k)


def curl_up(k=1.0, breath=0.0):
    """Curled into a compact roll: body settled low, legs folded under, head tucked, tail wrapped."""
    apply(STAND)
    loaf(k, breath)
    spin("Bone.002", 26 * k)
    spin(f"Bone.{TAIL0:03d}", 40 * k)
    for n in range(TAIL0 + 1, TAIL0 + 7):
        spin(f"Bone.{n:03d}", -16 * k, "Z")


ROLL_AXIS = 0.36  # height of the line it turns about

WEIGHT_OF = [{mesh.vertex_groups[g.group].name: g.weight for g in v.groups} for v in mesh.data.vertices]


def wsum(vi, names):
    return sum(WEIGHT_OF[vi].get(n, 0.0) for n in names)


# the tail trails along the floor and is left out of "what touches the ground"
BODY = [v.index for v in mesh.data.vertices if wsum(v.index, TAIL_BONES) < 0.3]


def rest_on_floor(levels=2, maxdeg=18.0, lowest=0.03):
    """Set a rolled cat down: tip it so front and rear both touch, then drop it onto the floor."""
    pb = rig.pose.bones["Bone.010"]
    for _ in range(levels):
        ev = mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
        pts = {k: ev.matrix_world @ ev.data.vertices[k].co for k in BODY}
        a = min((pts[k] for k in BODY if pts[k].y < 0.02), key=lambda p: p.z)
        b = min((pts[k] for k in BODY if pts[k].y > 0.16), key=lambda p: p.z)
        ang = -math.atan2(b.z - a.z, max(0.25, b.y - a.y)) * 0.8
        ang = max(-math.radians(maxdeg), min(math.radians(maxdeg), ang))
        pb.matrix = Matrix.Translation(a) @ Matrix.Rotation(ang, 4, "X") @ Matrix.Translation(-a) @ pb.matrix
        bpy.context.view_layer.update()
    ev = mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
    z = [(ev.matrix_world @ ev.data.vertices[k].co).z for k in BODY]
    lift(lowest - min(z))


def roll_to(deg, height=ROLL_AXIS, lowest=0.03):
    """Roll the curled cat sideways about its long axis, keeping it resting on the floor."""
    pb = rig.pose.bones["Bone.010"]
    c = Vector((0, 0.1, height))
    pb.matrix = Matrix.Translation(c) @ Matrix.Rotation(math.radians(deg), 4, "Y") @ Matrix.Translation(-c) @ pb.matrix
    bpy.context.view_layer.update()
    rest_on_floor(levels=2, maxdeg=18.0, lowest=lowest)


def tumble(deg, axis, height, dip=0.0, lowest=0.03, rest=0.0):
    """Turn the whole cat about its middle, then rest it on the floor."""
    pb = rig.pose.bones["Bone.010"]
    c = Vector((0, 0.1, height))
    pb.matrix = Matrix.Translation(c) @ Matrix.Rotation(math.radians(deg), 4, axis) @ Matrix.Translation(-c) @ pb.matrix
    bpy.context.view_layer.update()
    if dip:  # bring the rump down to the floor
        pb.matrix = Matrix.Translation(c) @ Matrix.Rotation(math.radians(dip), 4, "X") @ Matrix.Translation(-c) @ pb.matrix
        bpy.context.view_layer.update()
    if rest > 0.01:
        # tip toward the floor part of the way, then drop it down
        for _ in range(2):
            ev = mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
            pts = {k: ev.matrix_world @ ev.data.vertices[k].co for k in BODY}
            a = min((pts[k] for k in BODY if pts[k].y < 0.02), key=lambda p: p.z)
            b = min((pts[k] for k in BODY if pts[k].y > 0.16), key=lambda p: p.z)
            ang = -math.atan2(b.z - a.z, max(0.25, b.y - a.y)) * rest * 0.8
            ang = max(-0.42, min(0.42, ang))
            q = Matrix.Translation(a) @ Matrix.Rotation(ang, 4, "X") @ Matrix.Translation(-a)
            pb.matrix = q @ pb.matrix
            bpy.context.view_layer.update()
    ev = mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
    z = [(ev.matrix_world @ ev.data.vertices[k].co).z for k in BODY]
    up = lowest - min(z)
    lift(up)
    if os.environ.get("DEBUG"):
        ev = mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
        co = [ev.matrix_world @ v.co for v in ev.data.vertices]
        print("DBG tumble", round(deg, 1), "h", round(height, 2), "up", round(up, 2), "root", tuple(round(x, 2) for x in rig.pose.bones["Bone.010"].matrix.translation),
              "bbox x", round(min(c.x for c in co), 2), round(max(c.x for c in co), 2), "y", round(min(c.y for c in co), 2), round(max(c.y for c in co), 2), "z", round(min(c.z for c in co), 2), round(max(c.z for c in co), 2))
    return height + up


def sprawl(deg, belly=0.0, breath=0.0):
    """Asleep on the floor, rolled `deg` degrees off its paws; belly 0 = on its side, 1 = paws in the air."""
    apply(STAND)
    loaf(1, breath)
    spin("Bone.002", 18)
    tucked = now()
    apply(STAND)
    for m, side in enumerate("LR"):
        out = 1 if side == "L" else -1
        spin(f"Bone.011.{side}.001", -30 - 12 * m + (18 - 8 * m) * belly)
        spin(f"Bone.013.{side}.001", -22 + 8 * m - 56 * belly)
        spin(f"Bone.023.{side}", -18 + 10 * m + 32 * belly)
        spin(f"Bone.024.{side}", 24 - 8 * m + 20 * belly)
        spin(f"Bone.023.{side}", -out * 18 * belly, "Y")
        spin(f"Bone.011.{side}.001", -out * 10 * belly, "Y")
    spin("Bone.004", 8 - 5 * belly + breath)
    spin("Bone.002", 10 - 7 * belly)
    spin("Bone.002", 22 * belly, "Y")
    spin(f"Bone.{TAIL0:03d}", -58)
    for n in range(TAIL0 + 1, TAIL0 + 7):
        spin(f"Bone.{n:03d}", -12 + 4 * belly, "Z")
    loose = now()
    apply(tucked, loose, ease(deg / 70))
    shut_eyes(1)
    tumble(deg, "Y", 0.34, rest=ease(deg / 80))


def pose(clip, i):
    """Put the rig in the pose for frame i (fractions welcome)."""
    global TURN
    TURN = 0.0
    c = CLIPS[clip]
    n = c["frames"]
    u, a = i / (n - 1), i / n * math.tau
    if clip == "sit":
        apply(SIT)
        widen_eyes()
        spin("Bone.004", 0.8 * math.sin(a))
        spin("Bone.002", 1.2 * math.sin(a + 0.6))
        wag(up=2.5 * math.sin(a), side=4 * math.sin(a * 0.5))
        return
    if clip == "groom":
        apply(SIT)
        widen_eyes()
        h = ease(i / 4) * ease((n - 1 - i) / 4)
        lick = math.sin(u * math.tau * 3)
        spin("Bone.002", (3 + 6 * lick) * h)
        spin("Bone.011.R.001", (-62 + 5 * lick) * h)
        spin("Bone.013.R.001", -62 * h)
        spin("Bone.011.R.001", 10 * h, "Z")
        shut_eyes(h)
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
        spin("Bone.002", track([(5, 0), (11, 20)], i))
        shut_eyes(track([(0, 0), (1, 1), (2, 1), (3, 0), (8, 0), (9, 1)], i))
    elif clip == "sleep":
        loaf(1, math.sin(a))
        spin("Bone.002", 20 - 1.6 * math.sin(a))
        shut_eyes(1)
    elif clip == "stretch":
        bow(track([(0, 0), (5, 1), (14, 1), (19, 0)], i))
        h = track([(3, 0), (6, 1), (13, 1), (16, 0)], i)
        shut_eyes(h)
    elif clip == "meow":
        h = track([(0, 0), (2, 1), (8, 1), (11, 0)], i)
        stance(pitch=-5 * h, nod=-13 * h)
        wag(up=10 * h)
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
                feet[n2] = (REST[n2].y - 0.06 * bend * math.cos(step + ph), REST[n2].z + 0.09 * bend * max(0, w), 0)
            stance(down=0.045 * bend, feet=feet)
            spin("Bone.004", -24 * bend, "Z")
            spin("Bone.002", -34 * bend, "Z")
            wag(up=-34 * bend, curl=15 * bend)
        else:
            for m, side in enumerate("LR"):
                kick = 9 * math.sin(i * 1.3 + m * 2)
                spin(f"Bone.011.{side}.001", (-20 + kick) * over)
                spin(f"Bone.013.{side}.001", (-62 - kick) * over)
                spin(f"Bone.023.{side}", (14 - kick) * over)
                spin(f"Bone.024.{side}", (30 + kick) * over)
            spin("Bone.004", 12 * over)
            wag(up=-75 * over)
            spin("Bone.002", 34 * over)
            spin("Bone.002", 6 * math.sin(i * 0.9) * over, "Z")
            shut_eyes(1 if over > 0.5 else 0)
            tumble(-158 * over, "Y", 0.40, rest=ease(over))
    elif clip == "curl":  # drop to the floor, ready to roll
        before = now()
        curl_up(1)
        shut_eyes(1)
        roll_to(-90, ROLL_AXIS)
        apply(before, now(), ease(u))
    elif clip == "ball":  # over once, back and belly to the floor in turn; driven by the distance scrolled
        curl_up(1)
        shut_eyes(1)
        roll_to(-360 * i / n, ROLL_AXIS)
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
                feet[k] = (y + s / 2 - s * ease(q), z + 0.085 * math.sin(math.pi * q), 20 * math.sin(math.pi * q))
        stance(back=-0.06, down=0.085 + 0.012 * math.cos(a * 2), pitch=18, nod=-14, feet=feet)
        wag(up=10 + 6 * math.sin(a), side=5 * math.sin(a))


# ---------------------------------------------------------------- export


def pack(values, scale):
    a = np.clip(np.round(np.asarray(values, dtype=np.float64) * scale), -32767, 32767).astype("<i2")
    return base64.b64encode(a.tobytes()).decode()


def export():
    me = mesh.data
    tags = me.attributes["tag"].data

    # colours, per vertex
    paint = np.zeros((len(me.vertices), 3), dtype=np.float64)
    dark = np.array(PALETTE["dark"])
    for vi, v in enumerate(me.vertices):
        t = tags[vi].value
        if t in (1, 2):  # eyes: sclera; the shader paints pupil, iris and highlight
            paint[vi] = PALETTE["sclera"]
            continue
        if t in (20, 21):  # lid shells: fur, the shader draws the closed-eye line
            paint[vi] = PALETTE["fur"]
            continue
        if t == 10:
            paint[vi] = dark
            continue
        if t == 11:
            paint[vi] = PALETTE["tongue"]
            continue
        if t in (3, 4, 5, 6):
            paint[vi] = PALETTE["mint"]
            continue
        x, y, z = v.co
        if wsum(vi, TAIL_BONES) > 0.5:
            paint[vi] = PALETTE["blue"]
        elif z > cap_line(math.atan2(x, -(y - HEAD_C.y))):
            paint[vi] = PALETTE["blue"]
        else:
            paint[vi] = PALETTE["fur"]
    paint = np.round(paint * 1024) / 1024

    # uv: only the eyes use it, mapped onto the shader's iris disc
    def uv_of(vi):
        t = tags[vi].value
        if t in (1, 2, 20, 21):
            s = 1 if t in (1, 20) else -1
            x, y, z = me.vertices[vi].co
            dx, dz = (x - s * EYE_X) * EYE_SCALE, (z - EYE_Z) * EYE_SCALE
            return [(EYE_DISC[0] + dx) / 1024.0, (EYE_DISC[1] - dz) / 1024.0]
        return [0.0, 0.0]

    order = [b.name for b in rig.data.bones]
    order.sort(key=lambda n: len(rig.data.bones[n].parent_recursive))
    index = {n: i for i, n in enumerate(order)}
    parents = [index[rig.data.bones[n].parent.name] if rig.data.bones[n].parent else -1 for n in order]
    flat = lambda m: [m[r][c] for r in range(3) for c in range(4)]

    def local():
        now_m = {n: rig.pose.bones[n].matrix.copy() for n in order}
        return np.array([flat(now_m[n] if p < 0 else now_m[order[p]].inverted() @ now_m[n]) for n, p in zip(order, parents)])

    pos, nor, tex, bone, weight = [], [], [], [], []
    tris = []
    verts = me.vertices
    names = [g.name for g in mesh.vertex_groups]
    wlist = []
    for v in verts:
        ws = sorted(((g.weight, names[g.group]) for g in v.groups if g.weight > 0.005), reverse=True)[:4]
        total = sum(w for w, _ in ws) or 1.0
        ws = [(w / total, n) for w, n in ws] or [(1.0, "Bone")]
        wlist.append(ws)
    for v in verts:
        pos += list(v.co)
        nor += list(v.normal)
        tex += uv_of(v.index)
        ws = wlist[v.index] + [(0.0, order[0])] * (4 - len(wlist[v.index]))
        q = [round(w * 255) for w, _ in ws]
        q[0] += 255 - sum(q)
        weight += q
        bone += [index[n] for _, n in ws]
    for p in me.polygons:
        vs = list(p.vertices)
        for k in range(1, len(vs) - 1):
            tris += [vs[0], vs[k], vs[k + 1]]
    count = len(verts)
    print("DONE mesh", count, "corners", count, "triangles", len(tris) // 3, "bones", len(order))

    apply(STAND)
    widen_eyes()
    home = local()
    shut_eyes(1)
    closed = local()
    shut_eyes(0)

    clips, stream = {}, []
    for name, c in CLIPS.items():
        n = c["frames"]
        cyclic = c.get("loop") or "fps" not in c
        seconds = (n if cyclic else n - 1) / c["fps"] if "fps" in c else None
        cnt = c.get("samples") or max(2, round(seconds * 24))
        shots, turns = [], []
        for i in range(cnt):
            pose(name, i / cnt * n if cyclic else i / (cnt - 1) * (n - 1))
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
        clips[name] = dict(count=cnt, tracks=tracks)
        if seconds:
            clips[name]["seconds"] = round(seconds, 3)
        if c.get("loop"):
            clips[name]["loop"] = True
        if any(turns):
            clips[name]["turn"] = turns
        print(f"DONE {name}: {cnt} samples, {sum(t[2] for t in tracks)} moving bones", flush=True)

    radii = []
    for i in range(24):
        apply(STAND)
        curl_up(1)
        roll_to(-15 * i, ROLL_AXIS)
        radii.append(sum((rig.pose.bones[b].matrix.translation.z for b in ("Bone.021", "Bone.004", "Bone.001"))) / 3)
    clips["ball"]["round"] = round(math.tau * sum(radii) / len(radii), 3)
    print("DONE roll radius", [round(x, 2) for x in radii])
    clips["drag"]["stride"] = round(DRAG["sweep"] / DRAG["duty"], 4)

    bind = np.array([flat(rig.data.bones[n].matrix_local.inverted()) for n in order])
    stream = np.concatenate(stream)
    lids = [index[n] for n in LIDS]
    print("DONE range", np.abs(stream).max())

    data = dict(
        rig=dict(root=index["Bone.010"], hips=index["Bone"], chest=index["Bone.004"], head=index["Bone.002"],
                 tail=[index[n] for n in TAIL_BONES], ears=[index["Bone.004.L"], index["Bone.004.R"]],
                 jaw=index["Bone.007"], muzzle=index["Bone.008"],
                 eyes=[index["Bone.004.L.001"], index["Bone.004.R.001"]],
                 legs={k: [index[b] for b in LEGS[k]] for k in ("HL", "HR", "FL", "FR")}),
        reach=REACH, pivot=PIVOT.y, head=index["Bone.002"], lids=lids, parents=parents, clips=clips,
        line=list(PALETTE["dark"]), ink=list(PALETTE["dark"]), lash=list(PALETTE["dark"]),
        count=count, defaultCoat="mochi", top=[0, 0.60, 0], mouthpos=[0, -0.52, 0.71],
        bind=pack(bind, 8192), home=pack(home, 8192), closed=pack(closed[lids], 8192), stream=pack(stream, 8192),
        pos=pack(pos, 8192), nor=pack(nor, 32767), tex=pack(tex, 32767), paint=pack(paint.ravel(), 4096),
        bone=base64.b64encode(bytes(bone)).decode(), weight=base64.b64encode(bytes(weight)).decode(),
        tris=base64.b64encode(np.array(tris, dtype="<u2").tobytes()).decode(),
    )
    with open(os.path.join(args.out, "mochi.json"), "w") as f:
        json.dump(data, f)


export()
