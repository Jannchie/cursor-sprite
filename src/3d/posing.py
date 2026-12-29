"""What the two bakes share: moving bones about by name, and recording the clips.

Both models face -Y, stand on z = 0 and name their bones alike. open_model() comes first, then
stand() once the model is in the pose it stands in.
"""
import base64
import json
import math
import os

import bpy
import numpy as np
from mathutils import Matrix, Vector

from figure import ease, twitch  # noqa: F401 (for the bakes)
from sculpt import pack

PIVOT = Vector((0, 0.08, 0))  # the floor point the cat turns around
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
    "hide": dict(frames=12, fps=4, loop=True, samples=36),
}
DRAG = dict(sweep=0.26, duty=0.55)
LEGS = {  # upper, lower, foot
    "FL": ("Bone.011.L.001", "Bone.013.L.001", "Bone.012.L.001"),
    "FR": ("Bone.011.R.001", "Bone.013.R.001", "Bone.012.R.001"),
    "HL": ("Bone.023.L", "Bone.024.L", "Bone.025.L"),
    "HR": ("Bone.023.R", "Bone.024.R", "Bone.025.R"),
}

rig = None
TAIL = []  # the tail's bones from the root to the tip
REST, LEVEL = {}, {}  # where each foot is and how it is turned, standing


def open_model(path, tail):
    """Open a .blend of assets/. Returns the bones and the skin."""
    global rig
    bpy.ops.wm.open_mainfile(filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../assets", path), load_ui=False)
    rig = bpy.data.objects["Kitty_Bones"]
    TAIL[:] = tail
    return rig, bpy.data.objects["Kitty_Poly"]


def track(keys, i):
    """Value at frame i of a list of (frame, value) keys, eased between them."""
    for (a, x), (b, y) in zip(keys, keys[1:]):
        if i <= b:
            return x + (y - x) * ease((i - a) / (b - a))
    return keys[-1][1]


def now():
    return {pb.name: pb.matrix_basis.copy() for pb in rig.pose.bones}


def apply(pose_a, pose_b=None, k=0.0):
    for pb in rig.pose.bones:
        m = pose_a[pb.name]
        pb.matrix_basis = m.lerp(pose_b[pb.name], k) if pose_b else m
    bpy.context.view_layer.update()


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


def stand(pose):
    """Take a pose for the one it stands in."""
    apply(pose)
    for n, (_, _, foot) in LEGS.items():
        REST[n] = rig.pose.bones[foot].matrix.translation.copy()
        LEVEL[n] = rig.pose.bones[foot].matrix.to_quaternion().copy()


def plant(leg, y, z, pitch=0.0):
    """Two-bone IK in the side plane: put the ankle at (y, z), stretching a little if needed."""
    up, low, foot = (rig.pose.bones[n] for n in LEGS[leg])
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
    m = (Matrix.Rotation(math.radians(pitch), 3, "X") @ LEVEL[leg].to_matrix()).to_4x4()
    m.translation = foot.matrix.translation
    foot.matrix = m
    bpy.context.view_layer.update()


def wag(up=0.0, side=0.0, curl=0.0):
    """Tail: lift at the root, swing from side to side, curl along its length."""
    spin(TAIL[0], up)
    for n in TAIL:
        spin(n, side, "Y")
        if curl:
            spin(n, curl, "Z")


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


def turned(clip, i):
    """How far the cat has spun by frame i of a clip, in degrees; the poses themselves all face the same way."""
    if clip == "purr":
        return -360 * track([(2, 0), (23, 1)], i)
    if clip == "fall":  # twice round after the tail, and a bit further as it topples
        return -720 * track([(1, 0), (23, 1)], i) - 50 * track([(21, 0), (25, 1), (35, 1), (40, 0)], i)
    return 0.0


# ---------------------------------------------------------------- export


def flat(m):
    return [m[r][c] for r in range(3) for c in range(4)]


class Skeleton:
    """The bones by name, numbered so that parents come first."""

    def __init__(self, names):
        bones = rig.data.bones
        self.order = sorted(names, key=lambda n: len(bones[n].parent_recursive))
        self.index = {n: i for i, n in enumerate(self.order)}
        self.parents = [self.index[bones[n].parent.name] if bones[n].parent else -1 for n in self.order]

    def local(self):
        """The pose the rig is in: every bone as its parent sees it."""
        at = [rig.pose.bones[n].matrix.copy() for n in self.order]
        return np.array([flat(m if p < 0 else at[p].inverted() @ m) for m, p in zip(at, self.parents)])

    def record(self, clips, pose, home):
        """Every clip, sampled. pose(name, frame) strikes a pose."""
        out, stream = {}, []
        for name, c in clips.items():
            n = c["frames"]
            cyclic = c.get("loop") or "fps" not in c
            seconds = (n if cyclic else n - 1) / c["fps"] if "fps" in c else None
            count = c.get("samples") or max(2, round(seconds * RATE))
            shots, turns = [], []
            for i in range(count):
                frame = i / count * n if cyclic else i / (count - 1) * (n - 1)
                pose(name, frame)
                turns.append(round(turned(name, frame), 2))
                shots.append(self.local())
            shots = np.array(shots)
            tracks = []
            for b in range(len(self.order)):
                t = shots[:, b]
                if np.abs(t - home[b]).max() < 1.5e-3:
                    continue
                still = np.abs(t - t[0]).max() < 1.5e-3
                tracks.append([b, sum(len(x) for x in stream) // 12, 0 if still else 1])
                stream.append((t[:1] if still else t).ravel())
            out[name] = dict(count=count, tracks=tracks)
            if seconds:
                out[name]["seconds"] = round(seconds, 3)
            if c.get("loop"):
                out[name]["loop"] = True
            if any(turns):
                out[name]["turn"] = turns
            print(f"DONE {name}: {count} samples, {sum(t[2] for t in tracks)} moving bones", flush=True)
        out["drag"]["stride"] = round(DRAG["sweep"] / DRAG["duty"], 4)
        return out, np.concatenate(stream)

    def roll(self, strike):
        """How far one turn of the ball takes it. strike(degrees) puts it that far round."""
        radii = []
        for i in range(24):
            strike(-15 * i)
            radii.append(sum(rig.pose.bones[b].matrix.translation.z for b in ("Bone.021", "Bone.004", "Bone.001")) / 3)
        print("DONE roll radius", [round(x, 2) for x in radii])
        return round(math.tau * sum(radii) / len(radii), 3)

    def write(self, path, lids, home, closed, clips, stream, mesh, **more):
        """The JSON the page reads. `mesh` is a dict of pos, nor, tex, bone, weight and tris."""
        index = self.index
        lids = [index[n] for n in lids if n in index]
        bind = np.array([flat(rig.data.bones[n].matrix_local.inverted()) for n in self.order])
        print("DONE range", np.abs(stream).max(), "corners", len(mesh["pos"]) // 3, "triangles", len(mesh["tris"]) // 3, "bones", len(self.order))
        raw = lambda a: base64.b64encode(np.array(a).tobytes()).decode()
        data = dict(
            rig=dict(root=index["Bone.010"], hips=index["Bone"], chest=index["Bone.004"], head=index["Bone.002"],
                     tail=[index[n] for n in TAIL], ears=[index["Bone.004.L"], index["Bone.004.R"]],
                     jaw=index["Bone.007"], muzzle=index["Bone.008"], eyes=[index["Bone.004.L.001"], index["Bone.004.R.001"]],
                     legs={n: [index[b] for b in LEGS[n]] for n in ("HL", "HR", "FL", "FR")}),
            pivot=PIVOT.y, head=index["Bone.002"], lids=lids, parents=self.parents, clips=clips, count=len(mesh["pos"]) // 3,
            bind=pack(bind, 8192), home=pack(home, 8192), closed=pack(closed[lids], 8192), stream=pack(stream, 8192),
            pos=pack(mesh["pos"], 8192), nor=pack(mesh["nor"], 32767), tex=pack(mesh["tex"], 32767),
            bone=raw(np.array(mesh["bone"], dtype="u1")), weight=raw(np.array(mesh["weight"], dtype="u1")), tris=raw(np.array(mesh["tris"], dtype="<u2")),
            **more,
        )
        with open(path, "w") as f:
            json.dump(data, f)
