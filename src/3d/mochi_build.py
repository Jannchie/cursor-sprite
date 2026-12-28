"""Build the original chibi cat model "Mochi" from a signed distance field.

blender -b -P src/3d/mochi_build.py -- --out assets/mochi/mochi.blend

White round cat: wide head with cheek tufts, leaf-shaped
ears, chubby limbs, fat mint claws and a short flame of a tail. Every part is a distance
function; parts melt together by their own amount, so joins are soft where the drawing has
no line and the tufts stay sharp. Skin weights come from the same distances.
The face, the cap and the ear folds are not modelled: the shader inks them (see FACE in bake_mochi.py).
The bones follow the conventions of bake.py (model faces -Y, floor z = 0, same bone names).

Vertex attributes: "area" how much a vertex belongs to the tail (up to 1) or to an ear (down to -1); "claw" 0 = skin, 1..3 = which claw.
"""
import argparse
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

ap = argparse.ArgumentParser()
ap.add_argument("--out", default="assets/mochi/mochi.blend")
ap.add_argument("--voxel", type=float, default=0.019)
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])

bpy.ops.wm.read_factory_settings(use_empty=True)
V = Vector
A = lambda *v: np.array(v, dtype=np.float64)

# ---------------------------------------------------------------- distance functions


def ell(p, c, r):
    q = p - A(*c)
    r = A(*r)
    k0 = np.linalg.norm(q / r, axis=-1)
    k1 = np.linalg.norm(q / (r * r), axis=-1)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-6)


def rod(p, a, b, ra, rb, squash=None):
    """A stick from a to b, ra thick at one end and rb at the other; squash flattens it along y."""
    a, b = A(*a), A(*b)
    if squash:
        s = A(1, 1 / squash, 1)
        p, a, b = p * s, a * s, b * s
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)


def chain(p, pts, radii, squash=None):
    return np.minimum.reduce([rod(p, a, b, ra, rb, squash) for a, b, ra, rb in zip(pts, pts[1:], radii, radii[1:])])


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def curve(pts, n):
    """Catmull-Rom through the points."""
    P = [A(*p) for p in pts]
    P = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]
    out = []
    for t in np.linspace(0, len(pts) - 1, n):
        i = min(int(t), len(pts) - 2)
        f = t - i
        a, b, c, d = P[i:i + 4]
        out.append(0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3))
    return np.array(out)


# ---------------------------------------------------------------- the parts

LEG_X = {"F": 0.175, "H": 0.205}
EYE_X, EYE_Z = 0.185, 0.985
EAR = [(0.200, -0.05, 1.12), (0.208, -0.045, 1.24), (0.214, -0.035, 1.37), (0.214, -0.02, 1.50)]
EAR_PTS = curve(EAR, 13)
_t = np.linspace(0, 1, 13)
EAR_R = 0.140 * (1 - _t ** 2.1) * np.interp(_t, [0, 0.2], [0.80, 1]) + 0.004
TAIL_JOINTS = [(0.47, 0.45), (0.57, 0.47), (0.65, 0.54), (0.69, 0.64), (0.69, 0.75), (0.70, 0.86), (0.74, 0.98)]
TAIL_PTS = curve([(0, 0.36, 0.42)] + [(0, y, z) for y, z in TAIL_JOINTS] + [(0, 0.82, 1.14)], 25)
_t = np.linspace(0, 1, 25)
TAIL_R = np.interp(_t, [0, 0.12, 0.3, 0.5, 0.68, 0.85, 1], [0.060, 0.072, 0.125, 0.158, 0.135, 0.075, 0.004])


def tail_tufts():
    """Locks of fur that peel off the tail and point to its tip."""
    out = []
    for t, turn, reach in ((0.34, 90, 0.17), (0.42, -90, 0.18), (0.54, 80, 0.18), (0.62, -80, 0.17),
                           (0.38, 0, 0.18), (0.38, 180, 0.18), (0.56, 10, 0.18), (0.56, 170, 0.18)):
        i = int(t * 24)
        c, d = TAIL_PTS[i], TAIL_PTS[i + 1] - TAIL_PTS[i - 1]
        d = d / np.linalg.norm(d)
        side = A(1, 0, 0)
        out_dir = side * math.cos(math.radians(turn)) + np.cross(d, side) * math.sin(math.radians(turn))
        r = TAIL_R[i]
        a = c + out_dir * r * 0.55
        out.append((a, c + out_dir * (r + 0.050) + d * reach * 0.85, r * 0.60))
    return out


TUFTS = tail_tufts()

# cheek locks: root y and z, tip x and z
CHEEKS = ((-0.13, 0.885, 0.474, 0.838), (-0.13, 0.835, 0.440, 0.776), (-0.12, 0.795, 0.372, 0.728))

# chest locks: root, tip. Low, blunt bumps under the strokes the shader inks (FACE["chest"] in bake_mochi.py).
CHEST = (
    ((0.050, -0.262, 0.545), (0.108, -0.264, 0.540)), ((0.050, -0.275, 0.488), (0.118, -0.290, 0.482)),
    ((0.045, -0.270, 0.440), (0.092, -0.288, 0.420)),
    ((-0.060, -0.268, 0.530), (-0.120, -0.276, 0.518)), ((-0.060, -0.272, 0.482), (-0.120, -0.282, 0.470)),
    ((-0.055, -0.268, 0.440), (-0.108, -0.280, 0.428)),
)


def head(p):
    d = smin(ell(p, (0, -0.10, 0.945), (0.385, 0.345, 0.315)), ell(p, (0, -0.12, 0.865), (0.408, 0.335, 0.215)), 0.10)
    for s in (1, -1):  # cheek tufts, three locks a side
        for y, z, x1, z1 in CHEEKS:
            d = smin(d, rod(p, (s * 0.30, y, z), (s * x1, y + 0.02, z1), 0.078, 0.002), 0.016)
    return d


def torso(p):
    # a pear, about as wide as the head
    d = smin(ell(p, (0, 0.10, 0.42), (0.280, 0.31, 0.225)), ell(p, (0, 0.24, 0.385), (0.320, 0.225, 0.240)), 0.10)
    d = smin(d, ell(p, (0, -0.07, 0.47), (0.245, 0.170, 0.190)), 0.08)
    # the puff of fur on the chest: a round swell with a few low locks on it
    d = smin(d, ell(p, (0, -0.200, 0.470), (0.175, 0.125, 0.135)), 0.07)
    for a, b in CHEST:
        d = smin(d, rod(p, a, b, 0.034, 0.018), 0.030)
    return d


def foreleg(s):
    x = s * LEG_X["F"]

    def f(p):
        d = chain(p, [(s * 0.165, -0.095, 0.45), (x, -0.115, 0.28), (x, -0.125, 0.11)], [0.108, 0.100, 0.094])
        return smin(d, ell(p, (x, -0.165, 0.072), (0.114, 0.132, 0.072)), 0.045)
    return f


def hindleg(s):
    x = s * LEG_X["H"]

    def f(p):
        d = smin(ell(p, (s * 0.195, 0.27, 0.32), (0.140, 0.180, 0.180)), rod(p, (x, 0.33, 0.21), (x, 0.30, 0.10), 0.102, 0.092), 0.05)
        return smin(d, ell(p, (x, 0.235, 0.072), (0.114, 0.144, 0.072)), 0.045)
    return f


def ear(s):
    def f(p):
        q = p * A(s, 1, 1)
        return chain(q, EAR_PTS, EAR_R, squash=0.48)
    return f


def tail(p):
    d = chain(p, TAIL_PTS, TAIL_R)
    for a, b, r in TUFTS:
        d = smin(d, rod(p, a, b, r, 0.003), 0.018)
    return d


# name: (distance function, how softly it melts into what came before)
PARTS = {
    "torso": (torso, 0),
    "HL": (hindleg(1), 0.05), "HR": (hindleg(-1), 0.05),
    "FL": (foreleg(1), 0.04), "FR": (foreleg(-1), 0.04),
    "neck": (lambda p: rod(p, (0, -0.04, 0.50), (0, -0.08, 0.72), 0.155, 0.15), 0.05),
    "head": (head, 0.025),
    "earL": (ear(1), 0.045), "earR": (ear(-1), 0.045),
    "tail": (tail, 0.03),
}


def field(p):
    d = None
    for f, k in PARTS.values():
        e = f(p)
        d = e if d is None else smin(d, e, k)
    return d


# ---------------------------------------------------------------- surface nets


def skin_surface(h):
    lo, hi = A(-0.56, -0.56, -0.05), A(0.56, 1.0, 1.66)
    n = np.ceil((hi - lo) / h).astype(int)
    axes = [lo[i] + h * np.arange(n[i]) for i in range(3)]
    g = np.stack(np.meshgrid(*axes, indexing="ij"), axis=-1)
    d = np.concatenate([field(s) for s in np.array_split(g, 12, axis=0)], axis=0)
    inside = d < 0
    cells = tuple(n - 1)
    total, count = np.zeros(cells + (3,)), np.zeros(cells)
    corner = lambda a, o: a[tuple(slice(o[i], n[i] - 1 + o[i]) for i in range(3))]
    for axis in range(3):
        for u in (0, 1):
            for w in (0, 1):
                o = [0, 0, 0]
                o[(axis + 1) % 3], o[(axis + 2) % 3] = u, w
                q = list(o)
                q[axis] = 1
                a, b = corner(d, o), corner(d, q)
                cross = (a < 0) != (b < 0)
                f = np.where(cross, a / np.where(cross, a - b, 1), 0)
                at = np.zeros(cells + (3,)) + A(*o)
                at[..., axis] = f
                total += at * cross[..., None]
                count += cross
    used = count > 0
    index = np.full(cells, -1)
    index[used] = np.arange(used.sum())
    where = np.argwhere(used)
    pos = lo + h * (where + total[used] / count[used][:, None])
    quads = []
    for axis in range(3):
        u, w = (axis + 1) % 3, (axis + 2) % 3
        a = inside[tuple(slice(0, -1) if i == axis else slice(None) for i in range(3))]
        b = inside[tuple(slice(1, None) if i == axis else slice(None) for i in range(3))]
        for flip in (False, True):
            e = np.argwhere(~a & b if flip else a & ~b)
            du, dw = np.eye(3, dtype=int)[u], np.eye(3, dtype=int)[w]
            c = [index[tuple((e - x).T)] for x in (du + dw, dw, 0 * du, du)]
            quads.append(np.stack(c[::-1] if flip else c, axis=1))
    return pos, np.concatenate(quads)


def slope(p, e=2e-3):
    g = np.stack([field(p + e * np.eye(3)[i]) - field(p - e * np.eye(3)[i]) for i in range(3)], axis=-1)
    return g / np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-9)


pos, quads = skin_surface(args.voxel)
for _ in range(3):  # even the net out, then pull it back onto the true surface
    near, cnt = np.zeros_like(pos), np.zeros(len(pos))
    for a, b in ((0, 1), (1, 2), (2, 3), (3, 0)):
        for i, j in ((a, b), (b, a)):
            np.add.at(near, quads[:, i], pos[quads[:, j]])
            np.add.at(cnt, quads[:, i], 1)
    d0 = field(pos)
    pos = pos + 0.4 * (near / cnt[:, None] - pos)
    for _ in range(2):
        pos = pos - np.clip(field(pos), -0.01, 0.01)[:, None] * slope(pos)
# The grid is too coarse for the points of the locks: pull the nearest vertex out to each tip.
tips = [b for _, b, _ in TUFTS] + [TAIL_PTS[-1]]
tips += [A(s * x, y + 0.02, z) for y, _, x, z in CHEEKS for s in (1, -1)]
tips += [EAR_PTS[-1] * A(s, 1, 1) for s in (1, -1)]
for tip in tips:
    pos[np.argmin(np.linalg.norm(pos - tip, axis=1))] = tip
print("DONE skin verts", len(pos), "quads", len(quads), "off surface", round(float(np.abs(field(pos)).max()), 4))

# ---------------------------------------------------------------- weights


def hats(x, stops):
    """Blend between bones along a line: stops is [(place, bone)] in rising order."""
    xs = [s[0] for s in stops]
    return {b: np.interp(x, xs, np.eye(len(stops))[i]) for i, (_, b) in enumerate(stops)}


def part_weights(name, p):
    x, y, z = p.T
    one = np.ones(len(p))
    if name == "torso":
        return hats(y, [(0.05, "Bone.004"), (0.17, "Bone.021"), (0.28, "Bone")])
    if name == "neck":
        return hats(z, [(0.56, "Bone.004"), (0.64, "Bone.001"), (0.72, "Bone.002")])
    if name == "head":
        return {"Bone.002": one}
    if name.startswith("ear"):
        s = name[-1]
        return hats(z, [(1.10, "Bone.002"), (1.20, f"Bone.004.{s}"), (1.32, f"Bone.004.{s}#"), (1.44, f"Bone.005.{s}")])
    if name == "tail":
        # nearest place on the curve
        i = np.argmin(np.linalg.norm(p[:, None] - TAIL_PTS[None], axis=-1), axis=1)
        return hats(i / 24, [((k + 0.9) / 8, f"Bone.{30 + k:03d}") for k in range(7)])
    s = name[1]
    if name[0] == "F":
        return hats(z, [(0.075, f"Bone.012.{s}.001"), (0.13, f"Bone.013.{s}.001"), (0.22, f"Bone.013.{s}.001#"),
                        (0.31, f"Bone.011.{s}.001"), (0.42, f"Bone.011.{s}.001#"), (0.54, "Bone.004")])
    return hats(z, [(0.075, f"Bone.025.{s}"), (0.13, f"Bone.024.{s}"), (0.17, f"Bone.024.{s}#"),
                    (0.25, f"Bone.023.{s}"), (0.36, f"Bone.023.{s}#"), (0.50, "Bone")])


def skin_weights(p):
    dist = np.stack([f(p) for f, _ in PARTS.values()], axis=1)
    share = np.exp(-(dist - dist.min(axis=1, keepdims=True)) / 0.018)
    share /= share.sum(axis=1, keepdims=True)
    total = {}
    for k, name in enumerate(PARTS):
        for b, w in part_weights(name, p).items():
            b = b.rstrip("#")
            total[b] = total.get(b, 0) + share[:, k] * w
    at = list(PARTS).index
    return total, share[:, at("tail")] - share[:, at("earL")] - share[:, at("earR")]


groups, area = skin_weights(pos)

# ---------------------------------------------------------------- claws

verts, faces = [tuple(p) for p in pos], [tuple(int(i) for i in q) for q in quads]
claw_of = [0] * len(verts)
rigid = {}


def claw(base, yaw, k, bone, length=0.122, width=0.042, seg=12, rings=9):
    """A fat leaf: round at the root, pointed at the tip, drooping to the floor."""
    start = len(verts)
    cy, sy = math.cos(yaw), math.sin(yaw)

    def put(x, y, z):  # y runs out along the claw
        verts.append((base[0] + cy * x + sy * y, base[1] + sy * x - cy * y, base[2] + z))
        claw_of.append(k)

    put(0, 0, 0)
    for i in range(1, rings):
        s = i / rings
        r = width * min(1.0, (s / 0.32) ** 0.5) * (1 - max(0, (s - 0.32) / 0.68) ** 1.7)
        for j in range(seg):
            a = j / seg * math.tau
            put(r * math.cos(a), length * s, 0.022 * math.sin(s * math.pi * 0.8) - 0.040 * s * s + r * 0.85 * math.sin(a))
    put(0, length, 0.022 * math.sin(math.pi * 0.8) - 0.040)
    ring = lambda i, j: start + 1 + (i - 1) * seg + j % seg
    for j in range(seg):
        faces.append((start, ring(1, j + 1), ring(1, j)))
        for i in range(1, rings - 1):
            faces.append((ring(i, j), ring(i, j + 1), ring(i + 1, j + 1), ring(i + 1, j)))
        faces.append((ring(rings - 1, j), ring(rings - 1, j + 1), start + 1 + (rings - 1) * seg))
    rigid.setdefault(bone, []).extend(range(start, len(verts)))


for side, s in (("L", 1), ("R", -1)):
    for k in (-1, 0, 1):
        claw((s * LEG_X["F"] + k * 0.068, -0.232 + abs(k) * 0.024, 0.074), k * 0.24, k + 2, f"Bone.014.{side}")
        claw((s * LEG_X["H"] + k * 0.068, 0.152 + abs(k) * 0.024, 0.072), k * 0.24, k + 2, f"Bone.026.{side}")

mesh = bpy.data.meshes.new("Kitty_Poly")
mesh.from_pydata(verts, [], faces)
mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
mesh.attributes.new("area", "FLOAT", "POINT").data.foreach_set("value", list(area) + [0.0] * (len(verts) - len(pos)))
mesh.attributes.new("claw", "INT", "POINT").data.foreach_set("value", claw_of)
mesh.update()
mesh_obj = bpy.data.objects.new("Kitty_Poly", mesh)
bpy.context.scene.collection.objects.link(mesh_obj)
print("DONE mesh verts", len(mesh.vertices), "polys", len(mesh.polygons))

# ---------------------------------------------------------------- the rig

# name: (head, tail, parent, deform)
BONES = {
    "Bone.010": ((0, 0, 0), (0, 0, 0.08), None, False),
    "Bone": ((0, 0.28, 0.40), (0, 0.28, 0.52), "Bone.010", True),
    "Bone.021": ((0, 0.28, 0.50), (0, 0.14, 0.54), "Bone", True),
    "Bone.004": ((0, 0.14, 0.54), (0, -0.04, 0.58), "Bone.021", True),
    "Bone.001": ((0, -0.02, 0.58), (0, -0.07, 0.64), "Bone.004", True),
    "Bone.005": ((0, -0.07, 0.64), (0, -0.07, 0.68), "Bone.001", False),
    "Bone.002": ((0, -0.07, 0.66), (0, -0.12, 1.02), "Bone.004", True),
    # ears
    "Bone.003.L": ((0, -0.04, 1.20), (0.200, -0.05, 1.12), "Bone.002", False),
    "Bone.004.L": ((0.200, -0.05, 1.12), (0.211, -0.04, 1.31), "Bone.003.L", True),
    "Bone.005.L": ((0.211, -0.04, 1.31), (0.214, -0.02, 1.50), "Bone.004.L", True),
    "Bone.003.R": ((0, -0.04, 1.20), (-0.200, -0.05, 1.12), "Bone.002", False),
    "Bone.004.R": ((-0.200, -0.05, 1.12), (-0.211, -0.04, 1.31), "Bone.003.R", True),
    "Bone.005.R": ((-0.211, -0.04, 1.31), (-0.214, -0.02, 1.50), "Bone.004.R", True),
    # eyes
    "Bone.004.L.001": ((EYE_X, -0.30, EYE_Z), (EYE_X, -0.42, EYE_Z), "Bone.002", True),
    "Bone.004.R.001": ((-EYE_X, -0.30, EYE_Z), (-EYE_X, -0.42, EYE_Z), "Bone.002", True),
    "Bone.004.L.011": ((EYE_X, -0.30, 0.99), (EYE_X, -0.38, 0.99), "Bone.002", False),
    "Bone.004.R.011": ((-EYE_X, -0.30, 0.99), (-EYE_X, -0.38, 0.99), "Bone.002", False),
    # jaw and muzzle: kept so the gait and clip code find their names
    "Bone.007": ((0, -0.45, 0.76), (0, -0.45, 0.70), "Bone.002", False),
    "Bone.008": ((0, -0.40, 0.78), (0, -0.45, 0.76), "Bone.002", False),
}
for s in ("L", "R"):
    sx = 1 if s == "L" else -1
    # foreleg
    BONES[f"Bone.010.{s}.004"] = ((0, -0.04, 0.52), (sx * 0.165, -0.11, 0.46), "Bone.004", False)
    BONES[f"Bone.011.{s}.001"] = ((sx * 0.165, -0.11, 0.46), (sx * LEG_X["F"], -0.12, 0.26), f"Bone.010.{s}.004", True)
    BONES[f"Bone.013.{s}.001"] = ((sx * LEG_X["F"], -0.12, 0.26), (sx * LEG_X["F"], -0.13, 0.075), f"Bone.011.{s}.001", True)
    BONES[f"Bone.012.{s}.001"] = ((sx * LEG_X["F"], -0.13, 0.075), (sx * LEG_X["F"], -0.15, 0.05), f"Bone.013.{s}.001", True)
    BONES[f"Bone.014.{s}"] = ((sx * LEG_X["F"], -0.18, 0.060), (sx * LEG_X["F"], -0.28, 0.050), f"Bone.012.{s}.001", True)
    # hind leg
    BONES[f"Bone.022.{s}"] = ((0, 0.28, 0.45), (sx * LEG_X["H"], 0.28, 0.38), "Bone", False)
    BONES[f"Bone.023.{s}"] = ((sx * LEG_X["H"], 0.28, 0.38), (sx * LEG_X["H"], 0.37, 0.19), "Bone", True)
    BONES[f"Bone.024.{s}"] = ((sx * LEG_X["H"], 0.37, 0.19), (sx * LEG_X["H"], 0.30, 0.075), f"Bone.023.{s}", True)
    BONES[f"Bone.025.{s}"] = ((sx * LEG_X["H"], 0.30, 0.075), (sx * LEG_X["H"], 0.28, 0.05), f"Bone.024.{s}", True)
    BONES[f"Bone.026.{s}"] = ((sx * LEG_X["H"], 0.22, 0.05), (sx * LEG_X["H"], 0.13, 0.045), f"Bone.025.{s}", True)
# tail
BONES["Bone.022.R.001"] = ((0, 0.28, 0.46), (0, 0.38, 0.43), "Bone", False)
prev = "Bone.022.R.001"
for i, (y, z) in enumerate(TAIL_JOINTS):
    name = f"Bone.{30 + i:03d}"
    BONES[name] = ((0, TAIL_JOINTS[i - 1][0] if i else 0.38, TAIL_JOINTS[i - 1][1] if i else 0.43), (0, y, z), prev, True)
    prev = name

arm = bpy.data.armatures.new("Rig")
rig = bpy.data.objects.new("Kitty_Bones", arm)
bpy.context.scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="EDIT")
done = set()
remaining = dict(BONES)
while remaining:
    progressed = False
    for name, (h, t, p, d) in list(remaining.items()):
        if p is not None and p not in done:
            continue
        eb = arm.edit_bones.new(name)
        eb.head, eb.tail = V(h), V(t)
        eb.use_deform = d
        if p is not None:
            eb.parent = arm.edit_bones[p]
            eb.use_connect = False
        done.add(name)
        del remaining[name]
        progressed = True
    if not progressed:
        raise RuntimeError("bad bone hierarchy: " + str(list(remaining)))
bpy.ops.object.mode_set(mode="OBJECT")

# ---------------------------------------------------------------- skinning

for name, w in groups.items():
    vg = mesh_obj.vertex_groups.new(name=name)
    for vi in np.nonzero(w > 0.004)[0]:
        vg.add([int(vi)], float(w[vi]), "REPLACE")
for name, ids in rigid.items():
    vg = mesh_obj.vertex_groups.get(name) or mesh_obj.vertex_groups.new(name=name)
    vg.add(ids, 1.0, "REPLACE")
missing = [g.name for g in mesh_obj.vertex_groups if g.name not in arm.bones]
if missing:
    raise RuntimeError("weights for bones that do not exist: " + str(missing))
mesh_obj.parent = rig
mesh_obj.modifiers.new("Armature", "ARMATURE").object = rig

os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(args.out))
print("DONE saved", args.out, "verts", len(mesh.vertices))
