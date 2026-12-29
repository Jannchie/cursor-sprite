"""Bake the original chibi cat "Hachiware Kimera" into data for the real-time renderer.

blender -b -P src/3d/bake_hachiware_kimera.py -- --out build/hachiware-kimera

Opens assets/hachiware-kimera/hachiware-kimera.blend (made by hachiware_kimera_build.py), paints it in flat vertex colours,
poses every clip on its rig and writes mesh, bones and clips as local bone matrices to
hachiware-kimera.json. The page draws it flat, turns it to any heading and blends between clips.

The model faces -Y, the floor is z = 0. Same bone names as the old kitty, so gait.js,
blend.js and sprite.js drive it unchanged (walking and running are not baked at all).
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
from sculpt import LOOK, PALETTE, pack  # noqa: E402

REACH = 0.50  # pivot to the spot a paw pats
CLIPS = {**CLIPS, "curl": dict(frames=9, fps=28, samples=18)}
LIDS = ["Bone.004.L.011", "Bone.004.R.011"]
LID_SINK = 0.105  # how far the lid shells slide into the head to open the eyes
TAIL_BONES = [f"Bone.{n:03d}" for n in range(30, 37)]  # Bone.015..Bone.021 are in use elsewhere

ap = argparse.ArgumentParser()
ap.add_argument("--out", default="build/hachiware-kimera")
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])
os.makedirs(args.out, exist_ok=True)

rig, mesh = open_model("hachiware-kimera/hachiware-kimera.blend", TAIL_BONES)

# ---------------------------------------------------------------- colours

# What the shader draws on the head, in the pose the model was built in: what any cat starts from, and
# the chest tuft, a curly edge on one side and three loose hairs on the other. Across the face, lengths
# are measured round the head: `round` times the azimuth about (x = 0, y = axis). Up is z.
FACE = dict(
    LOOK,
    # pen width at either end, then points in x and z
    chest=((0.45, 1, ((0.0609, 0.5703), (0.0813, 0.5750), (0.1000, 0.5709), (0.1141, 0.5569), (0.1234, 0.5372))),
         (1, 0.8, ((0.1234, 0.5372), (0.1000, 0.5366), (0.0859, 0.5319))),
         (0.8, 1.05, ((0.0859, 0.5319), (0.1047, 0.5209), (0.1156, 0.5037), (0.1234, 0.4819), (0.1234, 0.4709))),
         (1.05, 0.7, ((0.1234, 0.4709), (0.1047, 0.4725), (0.0875, 0.4794))),
         (0.7, 0.4, ((0.0875, 0.4794), (0.1016, 0.4631), (0.1078, 0.4381), (0.1031, 0.4131), (0.0875, 0.3875))),
         (0.4, 0.75, ((-0.1338, 0.5147), (-0.1172, 0.5334), (-0.0953, 0.5459), (-0.0781, 0.5453))),
         (0.35, 0.6, ((-0.1338, 0.4694), (-0.1219, 0.4881), (-0.1000, 0.5012))),
         (0.8, 0.45, ((-0.1234, 0.4287), (-0.1219, 0.4444), (-0.1125, 0.4569), (-0.1016, 0.4687)))),
)


# ---------------------------------------------------------------- posing

IDENT = {pb.name: Matrix.Identity(4) for pb in rig.pose.bones}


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


stand(STAND)


# ---------------------------------------------------------------- the poses


def sit_pose(breath=0.0):
    """Rump on the floor, chest up, front paws straight down, hind paws forward."""
    apply(STAND)
    stance(back=-0.015, down=0.150, pitch=-36 - 0.8 * breath, chest=-14, nod=42 + 1.2 * breath,
           feet={"FL": (-0.02, 0.075, 0), "FR": (-0.02, 0.075, 0), "HL": (0.17, 0.075, 0), "HR": (0.17, 0.075, 0)})
    wag(up=34 + 2 * breath, side=0)
    return now()


SIT = sit_pose()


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
    stance(back=0.02 * k, down=(0.165 - 0.010 * breath) * k, pitch=2 * k, nod=4 * k, feet=feet)
    spin(TAIL_BONES[0], -52 * k)
    for n in TAIL_BONES[1:]:  # laid along the near side
        spin(n, -24 * k, "Z")
    for side in "LR":
        spin(f"Bone.011.{side}.001", -30 * k)
        spin(f"Bone.013.{side}.001", 24 * k)


def hide(u):
    """Down on its belly, forepaws over its eyes and ears flat; now and then an ear gives a twitch."""
    a = u * math.tau
    loaf(1, math.sin(a))
    spin("Bone.002", 34 + 1.2 * math.sin(a + 0.5))
    for side, s in (("L", 1), ("R", -1)):
        plant("F" + side, -0.66, 0.46, -80)
        spin(f"Bone.011.{side}.001", -s * 10, "Z")
        flick = twitch(u, 0.3 if side == "L" else 0.36) + twitch(u, 0.8)
        spin(f"Bone.004.{side}", -26 + 22 * flick)
    shut_eyes(1)


def bow(k):
    """The long front stretch: chest to the floor, rump in the air."""
    feet = {n: (REST[n].y - 0.20 * k, REST[n].z, 0) for n in ("FL", "FR")}
    stance(back=0.04 * k, down=0.02 * k, pitch=24 * k, nod=-22 * k, feet=feet)
    wag(up=24 * k)


def curl_up(k=1.0, breath=0.0):
    """Rolled up like a woodlouse: back arched, chin on the belly, paws gathered in, tail wrapped over them."""
    apply(STAND)
    if k < 1e-4:
        return
    swell, pb = BALL["swell"], rig.pose.bones["Bone"]
    h = pb.matrix.translation.copy()  # bunched up, the trunk is thicker than it is standing
    pb.matrix = Matrix.Translation(h) @ Matrix.Diagonal((1, swell, swell, 1)) @ Matrix.Translation(-h) @ pb.matrix
    bpy.context.view_layer.update()
    spin("Bone", BALL["hips"])
    spin("Bone.021", BALL["waist"])
    spin("Bone.004", BALL["chest"])
    # The head is most of the ball: turned under, and drawn in against the chest.
    head = rig.pose.bones["Bone.002"]
    rest = Vector((0, *HEAD_MIDDLE))
    head.matrix = Matrix.Translation((0, *BALL["head"])) @ Matrix.Rotation(math.radians(BALL["nod"]), 4, "X") @ Matrix.Translation(-rest) @ rig.data.bones["Bone.002"].matrix_local
    bpy.context.view_layer.update()
    for side in "LR":  # ears flat along the back of the head
        spin(f"Bone.004.{side}", BALL["ears"])
        spin(f"Bone.005.{side}", BALL["ears"] * 0.35)
        ear = rig.pose.bones[f"Bone.004.{side}"]
        ear.matrix_basis = ear.matrix_basis @ Matrix.Diagonal((1, 0.72, 1, 1))
        bpy.context.view_layer.update()
    for leg, at in BALL["feet"].items():
        for s in "LR":
            plant(leg + s, *at)
    y, z = BALL["middle"]
    for i, n in enumerate(TAIL_BONES):  # the tail follows the outline, down behind and forward underneath
        pb = rig.pose.bones[n]
        pb.matrix_basis = pb.matrix_basis @ Matrix.Diagonal((1, 0.97, 1, 1))  # each a little shorter than the last: the tip stays under the chin
        bpy.context.view_layer.update()
        p, q = pb.matrix.translation, pb.matrix @ Vector((0, pb.length, 0))
        a, r = math.atan2(p.z - z, p.y - y), math.hypot(p.y - y, p.z - z)
        want = a - math.pi / 2 - pb.length / BALL["tail"] / 2 + max(-0.7, min(0.7, (BALL["tail"] - 0.012 * i - r) * 4))
        spin(pb.name, math.degrees(want - math.atan2(q.z - p.z, q.y - p.y)))
    if k < 1:
        apply(STAND, now(), k)


HEAD_MIDDLE = (-0.09, 0.94)  # y, z of the middle of the skull, standing
BALL = dict(
    swell=1.25, hips=8, waist=27, chest=47, head=(0.0, 0.372), nod=50, ears=-95,
    middle=(0.09, 0.32), radius=0.41,
    feet={"F": (0.13, 0.07, 0), "H": (0.25, 0.08, -15)},
    tail=0.35,  # how far from the middle it lies
)


def roundness():
    """Middle (y, z) and radius of the ball, seen from the side, and how far the outline strays from that circle."""
    ev = mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
    co = np.array([(ev.matrix_world @ v.co)[1:3] for v in ev.data.vertices])
    way = np.array([(math.cos(a), math.sin(a)) for a in np.arange(72) / 72 * math.tau])
    reach = (co @ way.T).max(axis=0)  # how far the outline reaches each way
    fit = np.linalg.lstsq(np.column_stack([way, np.ones(72)]), reach, rcond=None)[0]
    return fit[:2], fit[2], reach - way @ fit[:2]


WEIGHT_OF = [{mesh.vertex_groups[g.group].name: g.weight for g in v.groups} for v in mesh.data.vertices]


def wsum(vi, names):
    return sum(WEIGHT_OF[vi].get(n, 0.0) for n in names)


# the tail trails along the floor and is left out of "what touches the ground"
BODY = [v.index for v in mesh.data.vertices if wsum(v.index, TAIL_BONES) < 0.3][::3]


def roll_to(deg):
    """Roll the curled cat head over heels. Its middle keeps to one height, so it rolls without bobbing."""
    global ROLL
    if ROLL is None:
        ROLL = roundness()
    (y, z), r, _ = ROLL
    pb = rig.pose.bones["Bone.010"]
    pb.matrix = Matrix.Translation((0, PIVOT.y, r)) @ Matrix.Rotation(math.radians(deg), 4, "X") @ Matrix.Translation((0, -y, -z)) @ pb.matrix
    bpy.context.view_layer.update()


ROLL = None


def tumble(deg, axis, height, lowest=0.03, rest=0.0):
    """Turn the whole cat about its middle, then rest it on the floor."""
    pb = rig.pose.bones["Bone.010"]
    c = Vector((0, 0.1, height))
    pb.matrix = Matrix.Translation(c) @ Matrix.Rotation(math.radians(deg), 4, axis) @ Matrix.Translation(-c) @ pb.matrix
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
    lift(lowest - min(z))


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
    spin(TAIL_BONES[0], -58)
    for n in TAIL_BONES[1:]:
        spin(n, -12 + 4 * belly, "Z")
    loose = now()
    apply(tucked, loose, ease(deg / 70))
    shut_eyes(1)
    tumble(deg, "Y", 0.34, rest=ease(deg / 80))


def lay_tail(clear=0.10):
    """The tail lies on the floor, not in it: bone by bone, whatever points below is laid flat."""
    for n in TAIL_BONES:
        pb = rig.pose.bones[n]
        p = pb.matrix.translation.copy()
        d = pb.matrix @ Vector((0, pb.length, 0)) - p
        dz = min(d.length * 0.9, clear - p.z)
        if d.z >= dz:
            continue
        flat = Vector((d.x, d.y, 0))
        if flat.length < 1e-3:
            flat = Vector((0, 1, 0))
        to = flat.normalized() * math.sqrt(d.length_squared - dz * dz) + Vector((0, 0, dz))
        pb.matrix = Matrix.Translation(p) @ d.rotation_difference(to).to_matrix().to_4x4() @ Matrix.Translation(-p) @ pb.matrix
        bpy.context.view_layer.update()


def pose(clip, i):
    """Put the rig in the pose for frame i (fractions welcome)."""
    strike_pose(clip, i)
    if clip in ("lie", "sleep", "toSide", "side", "toBelly", "belly", "fall", "curl", "paws", "hide"):
        lay_tail()


def strike_pose(clip, i):
    c = CLIPS[clip]
    n = c["frames"]
    u, a = i / (n - 1), i / n * math.tau
    if clip == "sit":
        apply(SIT)
        spin("Bone.004", 0.8 * math.sin(a))
        spin("Bone.002", 1.2 * math.sin(a + 0.6))
        wag(up=2.5 * math.sin(a), side=4 * math.sin(a * 0.5))
        return
    if clip == "groom":
        apply(SIT)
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
        return

    apply(STAND)
    if clip == "stand":
        stance(down=0.006 + 0.006 * math.sin(a))
        wag(up=4 * math.sin(a), side=3.2 * math.sin(a))
    elif clip in ("pawR", "pawL", "paws"):
        pat(clip, i)
    elif clip == "lie":
        down = track([(2, 0), (8, 1)], i)
        if i < 3:
            apply(SIT, STAND, i / 3)
        loaf(down)
        spin("Bone.002", track([(5, 0), (11, 20)], i))
        shut_eyes(track([(0, 0), (1, 1), (2, 1), (3, 0), (8, 0), (9, 1)], i))
    elif clip == "sleep":
        loaf(1, math.sin(a))
        spin("Bone.002", 20 - 1.6 * math.sin(a))
        shut_eyes(1)
    elif clip == "hide":
        hide(i / n)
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
    elif clip == "fall":  # chase the tail, get dizzy, topple over, get up again
        bend = track([(0, 0), (4, 1), (20, 1), (23, 0)], i)
        over = track([(21, 0), (25, 1), (35, 1), (40, 0)], i)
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
    elif clip == "curl":  # crouch, tuck the head under and close up round it
        curl_up(1)
        roll_to(0)
        ball = now()
        apply(STAND)
        stance(down=0.10, pitch=6, chest=6, nod=26)
        crouch = now()
        if u < 0.4:
            apply(STAND, crouch, ease(u / 0.4))
        else:
            apply(crouch, ball, ease((u - 0.4) / 0.6))
        shut_eyes(ease(u / 0.6))
    elif clip == "ball":  # over once, head first; driven by the distance scrolled
        curl_up(1)
        shut_eyes(1)
        roll_to(360 * i / n)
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


def export():
    me = mesh.data
    area = me.attributes["area"].data
    claws = me.attributes["claw"].data

    # The skin is coloured by the shader; only the claws bring their own colour.
    paint = np.array([PALETTE["claws" if c.value else "fur"] for c in claws], dtype=np.float64)
    paint = np.round(paint * 1024) / 1024

    def uv_of(vi):
        """Not a texture place: tail (1) or ear (-1), and which claw (0 = skin)."""
        return [area[vi].value, claws[vi].value / 4]

    bones = Skeleton([b.name for b in rig.data.bones])
    order, index = bones.order, bones.index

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

    apply(STAND)
    home = bones.local()
    shut_eyes(1)
    closed = bones.local()
    shut_eyes(0)
    clips, stream = bones.record(CLIPS, pose, home)

    def ball(deg):
        apply(STAND)
        curl_up(1)
        roll_to(deg)

    clips["ball"]["round"] = bones.roll(ball)
    ink = PALETTE["ink"]
    bones.write(os.path.join(args.out, "hachiware-kimera.json"), LIDS, home, closed, clips, stream, dict(pos=pos, nor=nor, tex=tex, bone=bone, weight=weight, tris=tris),
                reach=REACH, line=ink, ink=ink, lash=ink, defaultCoat="hachiware-kimera", top=[0, 0.68, 0], mouthpos=[0, -0.50, FACE["mouth"]],
                look=dict(FACE, mark=PALETTE["mark"], fur=PALETTE["fur"], tongue=PALETTE["tongue"]), paint=pack(paint.ravel(), 4096))


export()
