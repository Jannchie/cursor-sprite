"""Sculpt a cat from a recipe: distance functions, melted together and turned into a skinned mesh.

uv run src/3d/sculpt.py recipe.json --out my-cat.json

Needs numpy only. A recipe says how the cat differs from Kimera (docs/model-format.md); an empty one is
Kimera itself, and hachiware_kimera_build.py makes the Blender model of Kimera with the same code.
The model faces -Y, the floor is z = 0. Every part is a distance function; parts melt together by their
own amount, so joins are soft where the drawing has no line and the tufts stay sharp. Skin weights come
from the same distances.
"""
# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy"]
# ///
import argparse
import base64
import json
import math

import numpy as np

A = lambda *v: np.array(v, dtype=np.float64)

# What a recipe can change, and what Kimera has.
SHAPE = dict(
    head=dict(width=1.0, height=1.0, cheeks=1.0),
    body=dict(width=1.0, chest=1.0),
    legs=dict(width=1.0, claws=True),
    ears=dict(points=[[0.200, -0.05, 1.12], [0.208, -0.045, 1.24], [0.214, -0.035, 1.37], [0.214, -0.02, 1.50]],
              width=0.140, taper=2.1, flat=0.48),
    tail=dict(points=[[0.47, 0.45], [0.57, 0.47], [0.65, 0.54], [0.69, 0.64], [0.69, 0.75], [0.70, 0.86], [0.74, 0.98], [0.82, 1.14]],
              radii=[[0, 0.060], [0.12, 0.072], [0.3, 0.125], [0.5, 0.158], [0.68, 0.135], [0.85, 0.075], [1, 0.004]], tufts=True),
)
LEG_X = {"F": 0.175, "H": 0.205}

# Kimera's skeleton, in the order the engine numbers it.
BONES = [
    "Bone.010", "Bone", "Bone.021", "Bone.022.L", "Bone.023.L", "Bone.022.R", "Bone.023.R", "Bone.022.R.001",
    "Bone.004", "Bone.024.L", "Bone.024.R", "Bone.030", "Bone.001", "Bone.002", "Bone.010.L.004", "Bone.010.R.004",
    "Bone.025.L", "Bone.025.R", "Bone.031", "Bone.005", "Bone.003.L", "Bone.003.R", "Bone.004.L.001",
    "Bone.004.R.001", "Bone.004.L.011", "Bone.004.R.011", "Bone.007", "Bone.008", "Bone.011.L.001", "Bone.011.R.001",
    "Bone.026.L", "Bone.026.R", "Bone.032", "Bone.004.L", "Bone.004.R", "Bone.013.L.001", "Bone.013.R.001",
    "Bone.033", "Bone.005.L", "Bone.005.R", "Bone.012.L.001", "Bone.012.R.001", "Bone.034", "Bone.014.L",
    "Bone.014.R", "Bone.035", "Bone.036",
]

# chest locks: root, tip. Low, blunt bumps under the strokes the shader inks (FACE["chest"] in bake_hachiware_kimera.py).
CHEST = (
    ((0.050, -0.262, 0.545), (0.108, -0.264, 0.540)), ((0.050, -0.275, 0.488), (0.118, -0.290, 0.482)),
    ((0.045, -0.270, 0.440), (0.092, -0.288, 0.420)),
    ((-0.060, -0.268, 0.530), (-0.120, -0.276, 0.518)), ((-0.060, -0.272, 0.482), (-0.120, -0.282, 0.470)),
    ((-0.055, -0.268, 0.440), (-0.108, -0.280, 0.428)),
)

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


def hats(x, stops):
    """Blend between bones along a line: stops is [(place, bone)] in rising order."""
    xs = [s[0] for s in stops]
    return {b: np.interp(x, xs, np.eye(len(stops))[i]) for i, (_, b) in enumerate(stops)}


# ---------------------------------------------------------------- the cat


class Body:
    """The parts of one cat, and the mesh and the weights that come of them."""

    paint = None  # a colour for each vertex, if mesh() gives any other than those of the palette

    def __init__(self, shape=None):
        s = {k: {**v, **(shape or {}).get(k, {})} for k, v in SHAPE.items()}
        self.shape = s
        self.ear_pts = curve(s["ears"]["points"], 13)
        t = np.linspace(0, 1, 13)
        self.ear_r = s["ears"]["width"] * (1 - t ** s["ears"]["taper"]) * np.interp(t, [0, 0.2], [0.80, 1]) + 0.004
        self.tail_joints = [tuple(p) for p in s["tail"]["points"][:7]]
        self.tail_pts = curve([(0, 0.36, 0.42)] + [(0, y, z) for y, z in s["tail"]["points"]], 25)
        self.tail_r = np.interp(np.linspace(0, 1, 25), *zip(*s["tail"]["radii"]))
        self.tufts = self.tail_tufts() if s["tail"]["tufts"] else []
        c = s["head"]["cheeks"]
        # cheek locks: root y and z, tip x and z
        self.cheeks = [(y, z, 0.30 + (x - 0.30) * c, z + (zt - z) * c) for y, z, x, zt in
                       ((-0.13, 0.885, 0.474, 0.838), (-0.13, 0.835, 0.440, 0.776), (-0.12, 0.795, 0.372, 0.728))] if c else []
        # name: (distance function, how softly it melts into what came before)
        self.parts = {
            "torso": (self.torso, 0),
            "HL": (self.hindleg(1), 0.05), "HR": (self.hindleg(-1), 0.05),
            "FL": (self.foreleg(1), 0.04), "FR": (self.foreleg(-1), 0.04),
            "neck": (lambda p: rod(p, (0, -0.04, 0.50), (0, -0.08, 0.72), 0.155, 0.15), 0.05),
            "head": (self.head, 0.025),
            "earL": (self.ear(1), 0.045), "earR": (self.ear(-1), 0.045),
            "tail": (self.tail, 0.03),
        }

    def tail_tufts(self):
        """Locks of fur that peel off the tail and point to its tip."""
        out = []
        for t, turn, reach in ((0.34, 90, 0.17), (0.42, -90, 0.18), (0.54, 80, 0.18), (0.62, -80, 0.17),
                               (0.38, 0, 0.18), (0.38, 180, 0.18), (0.56, 10, 0.18), (0.56, 170, 0.18)):
            i = int(t * 24)
            c, d = self.tail_pts[i], self.tail_pts[i + 1] - self.tail_pts[i - 1]
            d = d / np.linalg.norm(d)
            side = A(1, 0, 0)
            out_dir = side * math.cos(math.radians(turn)) + np.cross(d, side) * math.sin(math.radians(turn))
            r = self.tail_r[i]
            a = c + out_dir * r * 0.55
            out.append((a, c + out_dir * (r + 0.050) + d * reach * 0.85, r * 0.60))
        return out

    def head(self, p):
        w, h = self.shape["head"]["width"], self.shape["head"]["height"]
        d = smin(ell(p, (0, -0.10, 0.945), (0.385 * w, 0.345, 0.315 * h)), ell(p, (0, -0.12, 0.865), (0.408 * w, 0.335, 0.215)), 0.10)
        for s in (1, -1):  # cheek tufts, three locks a side
            for y, z, x1, z1 in self.cheeks:
                d = smin(d, rod(p, (s * 0.30, y, z), (s * x1, y + 0.02, z1), 0.078, 0.002), 0.016)
        return d

    def torso(self, p):
        # a pear, about as wide as the head
        w, c = self.shape["body"]["width"], self.shape["body"]["chest"]
        d = smin(ell(p, (0, 0.10, 0.42), (0.280 * w, 0.31, 0.225)), ell(p, (0, 0.24, 0.385), (0.320 * w, 0.225, 0.240)), 0.10)
        d = smin(d, ell(p, (0, -0.07, 0.47), (0.245 * w, 0.170, 0.190)), 0.08)
        if c:  # the puff of fur on the chest: a round swell with a few low locks on it
            d = smin(d, ell(p, (0, -0.200, 0.470), (0.175 * c, 0.125 * c, 0.135 * c)), 0.07)
            for a, b in CHEST:
                d = smin(d, rod(p, a, b, 0.034, 0.018), 0.030)
        return d

    def foreleg(self, s):
        x, w = s * LEG_X["F"], self.shape["legs"]["width"]

        def f(p):
            d = chain(p, [(s * 0.165, -0.095, 0.45), (x, -0.115, 0.28), (x, -0.125, 0.11)], [0.108 * w, 0.100 * w, 0.094 * w])
            return smin(d, ell(p, (x, -0.165, 0.072), (0.114 * w, 0.132, 0.072)), 0.045)
        return f

    def hindleg(self, s):
        x, w = s * LEG_X["H"], self.shape["legs"]["width"]

        def f(p):
            d = smin(ell(p, (s * 0.195, 0.27, 0.32), (0.140, 0.180, 0.180)), rod(p, (x, 0.33, 0.21), (x, 0.30, 0.10), 0.102 * w, 0.092 * w), 0.05)
            return smin(d, ell(p, (x, 0.235, 0.072), (0.114 * w, 0.144, 0.072)), 0.045)
        return f

    def ear(self, s):
        def f(p):
            q = p * A(s, 1, 1)
            return chain(q, self.ear_pts, self.ear_r, squash=self.shape["ears"]["flat"])
        return f

    def tail(self, p):
        d = chain(p, self.tail_pts, self.tail_r)
        for a, b, r in self.tufts:
            d = smin(d, rod(p, a, b, r, 0.003), 0.018)
        return d

    def field(self, p):
        d = None
        for f, k in self.parts.values():
            e = f(p)
            d = e if d is None else smin(d, e, k)
        return d

    # ------------------------------------------------------------ surface nets

    def skin_surface(self, h):
        lo, hi = A(-0.56, -0.56, -0.05), A(0.56, 1.0, 1.66)
        # Room for ears and tails of any length, in whole steps, so that the grid itself stays where it is.
        ears, tail = self.ear_pts, self.tail_pts
        reach = np.concatenate([ears + 0.2, ears - 0.2, ears * A(-1, 1, 1) - 0.2, tail + 0.25, tail - 0.25,
                                [A(0.42 * self.shape["head"]["width"], 0, 0) + 0.06, A(0.34 * self.shape["body"]["width"], 0, 0) + 0.06]])
        reach = np.concatenate([reach, reach * A(-1, 1, 1)])
        lo -= h * np.maximum(0, np.ceil((lo - reach.min(axis=0)) / h)) * A(1, 1, 0)
        hi = np.maximum(hi, reach.max(axis=0))
        n = np.ceil((hi - lo) / h).astype(int)
        axes = [lo[i] + h * np.arange(n[i]) for i in range(3)]
        g = np.stack(np.meshgrid(*axes, indexing="ij"), axis=-1)
        d = np.concatenate([self.field(s) for s in np.array_split(g, 12, axis=0)], axis=0)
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

    def slope(self, p, e=2e-3):
        g = np.stack([self.field(p + e * np.eye(3)[i]) - self.field(p - e * np.eye(3)[i]) for i in range(3)], axis=-1)
        return g / np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-9)

    def even_surface(self, voxel):
        pos, quads = self.skin_surface(voxel)
        for _ in range(3):  # even the net out, then pull it back onto the true surface
            near, cnt = np.zeros_like(pos), np.zeros(len(pos))
            for a, b in ((0, 1), (1, 2), (2, 3), (3, 0)):
                for i, j in ((a, b), (b, a)):
                    np.add.at(near, quads[:, i], pos[quads[:, j]])
                    np.add.at(cnt, quads[:, i], 1)
            pos = pos + 0.4 * (near / cnt[:, None] - pos)
            for _ in range(2):
                pos = pos - np.clip(self.field(pos), -0.01, 0.01)[:, None] * self.slope(pos)
        return pos, quads

    def tips(self):
        """The points of the locks, the tail and the ears."""
        tips = [b for _, b, _ in self.tufts] + [self.tail_pts[-1]]
        tips += [A(s * x, y + 0.02, z) for y, _, x, z in self.cheeks for s in (1, -1)]
        return tips + [self.ear_pts[-1] * A(s, 1, 1) for s in (1, -1)]

    def skin(self, voxel):
        pos, quads = self.even_surface(voxel)
        for tip in self.tips():  # the grid is too coarse for them: pull the nearest vertex out to each
            pos[np.argmin(np.linalg.norm(pos - tip, axis=1))] = tip
        return pos, quads

    # ------------------------------------------------------------ weights

    def part_weights(self, name, p):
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
            bones = ["Bone.002", f"Bone.004.{s}", f"Bone.004.{s}#", f"Bone.005.{s}"]
            root, tip = self.ear_pts[0][2], self.ear_pts[-1][2]
            if tip - root > 0.15:  # upright: by height
                return hats(z, list(zip([root + (tip - root) * k for k in (-1 / 19, 4 / 19, 10 / 19, 16 / 19)], bones)))
            i = np.argmin(np.linalg.norm(p[:, None] * A(1 if s == "L" else -1, 1, 1) - self.ear_pts[None], axis=-1), axis=1)
            return hats(i / 12, list(zip((-0.05, 0.21, 0.53, 0.84), bones)))
        if name == "tail":
            # nearest place on the curve
            i = np.argmin(np.linalg.norm(p[:, None] - self.tail_pts[None], axis=-1), axis=1)
            return hats(i / 24, [((k + 0.9) / 8, f"Bone.{30 + k:03d}") for k in range(7)])
        s = name[1]
        if name[0] == "F":
            return hats(z, [(0.075, f"Bone.012.{s}.001"), (0.13, f"Bone.013.{s}.001"), (0.22, f"Bone.013.{s}.001#"),
                            (0.31, f"Bone.011.{s}.001"), (0.42, f"Bone.011.{s}.001#"), (0.54, "Bone.004")])
        return hats(z, [(0.075, f"Bone.025.{s}"), (0.13, f"Bone.024.{s}"), (0.17, f"Bone.024.{s}#"),
                        (0.25, f"Bone.023.{s}"), (0.36, f"Bone.023.{s}#"), (0.50, "Bone")])

    def skin_weights(self, p):
        dist = np.stack([f(p) for f, _ in self.parts.values()], axis=1)
        share = np.exp(-(dist - dist.min(axis=1, keepdims=True)) / 0.018)
        share /= share.sum(axis=1, keepdims=True)
        total = {}
        for k, name in enumerate(self.parts):
            for b, w in self.part_weights(name, p).items():
                b = b.rstrip("#")
                total[b] = total.get(b, 0) + share[:, k] * w
        area = {"tail": 1, "earL": -1, "earR": -1}
        return total, share @ [area.get(name, 0) for name in self.parts]

    def normals(self, pos, tris):
        return normals(pos, tris)

    # ------------------------------------------------------------ all of it

    def mesh(self, voxel=0.019):
        """Vertices, faces, weights by bone name, tail or ear by vertex, claw by vertex."""
        pos, quads = self.skin(voxel)
        groups, area = self.skin_weights(pos)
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

        for side, s in (("L", 1), ("R", -1)) if self.shape["legs"]["claws"] else ():
            for k in (-1, 0, 1):
                claw((s * LEG_X["F"] + k * 0.068, -0.232 + abs(k) * 0.024, 0.074), k * 0.24, k + 2, f"Bone.014.{side}")
                claw((s * LEG_X["H"] + k * 0.068, 0.152 + abs(k) * 0.024, 0.072), k * 0.24, k + 2, f"Bone.026.{side}")
        return verts, faces, groups, rigid, list(area) + [0.0] * (len(verts) - len(pos)), claw_of


# ---------------------------------------------------------------- the model file

INK = [0.085, 0.085, 0.10]
PALETTE = dict(fur=[0.985, 0.98, 0.965], mark=[0.455, 0.635, 0.745], claws=[0.765, 0.885, 0.890], tongue=[0.97, 0.68, 0.73], ink=INK)
# What the shader draws on the head and chest; see "look" in docs/model-format.md.
LOOK = dict(
    axis=-0.10, round=0.40, eye=[0.196, 0.985], eyeSize=[0.104, 0.079], mouth=0.888, capMiddle=0.90,
    cap=[[0, 58], [0.25, 47.5], [0.50, 40], [0.80, 35], [1.05, 32], [1.30, 29.5], [1.55, 25], [1.95, 12], [2.4, 0], [3.1416, -9]],
    folds=[[0.196, 1.395, 0.180, 1.250], [0.180, 1.250, 0.226, 1.266], [0.190, 1.218, 0.224, 1.226]],
)


def rgb(c):
    """A colour as [r, g, b] from 0 to 1, from that or from "#rrggbb"."""
    return [round(int(c[i:i + 2], 16) / 255, 4) for i in (1, 3, 5)] if isinstance(c, str) else list(c)


def normals(pos, tris):
    """Of each vertex: those of its faces, by the angle they meet it at."""
    out = np.zeros_like(pos)
    p = pos[tris]
    n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    for i in range(3):
        a, b = p[:, (i + 1) % 3] - p[:, i], p[:, (i + 2) % 3] - p[:, i]
        c = (a * b).sum(axis=1) / np.maximum(np.linalg.norm(a, axis=1) * np.linalg.norm(b, axis=1), 1e-12)
        np.add.at(out, tris[:, i], n * np.arccos(np.clip(c, -1, 1))[:, None])
    return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)


def pack(values, scale):
    a = np.clip(np.round(np.asarray(values, dtype=np.float64) * scale), -32767, 32767).astype("<i2")
    return base64.b64encode(a.tobytes()).decode()


def influences(weight, least=0):
    """The four bones that hold each vertex, and by how much, adding up to 255; anything below `least` does not count."""
    bone = np.argsort(-weight, axis=1, kind="stable")[:, :4]
    w = np.take_along_axis(weight, bone, axis=1)
    w[w < least] = 0
    w = np.round(w / w.sum(axis=1, keepdims=True) * 255).astype(int)
    w[:, 0] += 255 - w.sum(axis=1)
    return bone, w


def model(recipe, voxel=0.019, kind=Body):
    """The model file, ready for json.dump. `kind` is the class of the body, for a cat with parts that a recipe has no words for."""
    known = {"name", "title", "author", "license", "palette", "shape", "look", "style", "effects"}
    if set(recipe) - known:
        raise SystemExit(f"the recipe has unknown keys: {', '.join(sorted(set(recipe) - known))}")
    for part, given in recipe.get("shape", {}).items():
        extra = [part] if part not in SHAPE else [f"{part}.{k}" for k in given if k not in SHAPE[part]]
        if extra:
            raise SystemExit(f"the shape has no {', '.join(extra)}")
    body = kind(recipe.get("shape"))
    if len(body.shape["tail"]["points"]) < 8:
        raise SystemExit("shape.tail.points needs at least 8 points: the seven joints and the tip")
    verts, faces, groups, rigid, area, claw_of = body.mesh(voxel)
    pos, count = np.array(verts), len(verts)
    if count > 65535:
        raise SystemExit(f"{count} vertices are too many; raise --voxel")
    tris = np.array([(f[0], f[k], f[k + 1]) for f in faces for k in range(1, len(f) - 1)])

    weight = np.zeros((count, len(BONES)))
    for name, w in groups.items():
        weight[:len(w), BONES.index(name)] = w
    for name, ids in rigid.items():
        weight[ids] = 0
        weight[ids, BONES.index(name)] = 1
    bone, w = influences(weight, 0.005)

    colours = {k: rgb(v) for k, v in {**PALETTE, **recipe.get("palette", {})}.items()}
    claw = np.array(claw_of)
    look = {**LOOK, **recipe.get("look", {})}
    look = {k: v for k, v in look.items() if v is not None}  # null takes a thing away
    for k in ("iris", "nose"):
        if k in look:
            look[k] = rgb(look[k])
    if "inner" in look:
        look["inner"] = {**look["inner"], "colour": rgb(look["inner"]["colour"])}
    if "patches" in look:
        look["patches"] = [{**p, "colour": rgb(p["colour"])} for p in look["patches"]]
    look.update({k: colours[k] for k in ("mark", "fur", "tongue")})

    # Joints that are not where Kimera has them.
    joints = {}
    ears, tail = body.shape["ears"]["points"], body.tail_joints
    if ears != SHAPE["ears"]["points"]:
        mid = body.ear_pts[6]
        for side, s in (("L", 1), ("R", -1)):
            joints[f"ear{side}"] = [s * ears[0][0], *ears[0][1:]]
            joints[f"ear{side}2"] = [round(float(s * mid[0]), 4), round(float(mid[1]), 4), round(float(mid[2]), 4)]
    if [list(p) for p in tail] != SHAPE["tail"]["points"][:7]:
        for i in range(1, 7):  # a tail bone turns about the end of the one before
            joints[f"tail{i + 1}"] = [0, *tail[i - 1]]

    out = dict(format="cursor-sprite/1", **{k: recipe.get(k, "") for k in ("name", "title", "author", "license")})
    if joints:
        out["joints"] = joints
    for key in ("style", "effects"):
        if recipe.get(key):
            out[key] = recipe[key]
    out.update(
        ink=colours["ink"], look=look, count=count,
        pos=pack(pos, 8192), nor=pack(body.normals(pos, tris), 32767), tex=pack(np.stack([area, claw / 4], axis=1), 32767),
        paint=pack(np.where(claw[:, None] > 0, colours["claws"], colours["fur"]) if body.paint is None else body.paint, 4096),
        bone=base64.b64encode(bone.astype(np.uint8).tobytes()).decode(), weight=base64.b64encode(w.astype(np.uint8).tobytes()).decode(),
        tris=base64.b64encode(tris.astype("<u2").tobytes()).decode(),
    )
    return out

# ---------------------------------------------------------------- what shows from the front

SIGHT, UP = A(0, 0.8192, -0.5736), A(0, 0.5736, 0.8192)  # the way the camera looks, and up the picture


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def cast(field, p, way):
    """Where points that move along `way` meet a surface."""
    for _ in range(60):
        p = p + 0.8 * field(p)[..., None] * way
    return p


def radius(edge, hub, way):
    """How far it is from a point to a closed line round it, in each direction."""
    d = edge[:-1] - np.asarray(hub)
    return np.interp(way, np.arctan2(d[:, 1], d[:, 0]) % math.tau, np.hypot(*d.T), period=math.tau)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Sculpt a cat model from a recipe.")
    ap.add_argument("recipe")
    ap.add_argument("--out", required=True)
    ap.add_argument("--voxel", type=float, default=0.019, help="size of the grid; larger is faster and coarser")
    args = ap.parse_args()
    with open(args.recipe, encoding="utf8") as f:
        made = model(json.load(f), args.voxel)
    with open(args.out, "w", encoding="utf8") as f:
        json.dump(made, f, separators=(",", ":"), ensure_ascii=False)
    print(f"{args.out}: {made['count']} vertices")
