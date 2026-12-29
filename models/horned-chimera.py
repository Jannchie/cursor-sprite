"""Sculpt the horned chimera: Kimera's body and bones, with parts that a recipe has no words for.

uv run models/horned-chimera.py

It writes models/horned-chimera.json, a complete model file (docs/model-format.md). Body, legs and skin
weights come from src/3d/sculpt.py. The face, horn, heart of chest fur, scaly toes and snake's tail are
meshes of their own. Their second `tex` number tells neighbouring areas apart, and the engine inks a line
wherever two areas meet.
"""
# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy"]
# ///
import json
import math
import pathlib
import sys

import numpy as np

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src" / "3d"))
import sculpt  # noqa: E402
from sculpt import LEG_X, ell, rgb, rod, smin  # noqa: E402

WHITE, BEIGE, TAN, GREEN, INK = "#fefdfb", "#f1e4da", "#f6c594", "#7f9569", "#17161a"
# Everything on the head was measured on a drawing of it from the front, as the camera sees it: x to the
# side, v up the picture from the middle of the eyes, 0.0029 to a pixel. The crown is a little
# higher than drawn, with the ears and the horn, or the head looks flat from the side.
SIGHT, UP = np.array([0, 0.8192, -0.5736]), np.array([0, 0.5736, 0.8192])
HEAD = {"Bone.002": 1.0}  # what moves with the head
FACE = 0.69  # v = 0 of the drawing, measured from the floor


def spot(x, v, y):
    """The point at depth y that shows at x, v."""
    return np.array([x, y, (v + FACE - UP[1] * y) / UP[2]])


def unit(v):
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


def outline(hub, rounds, ray):
    """How far ellipses (middle, half axes) reach from a point, together, in each direction."""
    far = np.zeros(len(ray))
    for x, z, rx, rz in rounds:
        k = 1 / np.array([rx, rz])
        o, d = (hub - [x, z]) * k, ray * k
        a, b, c = (d * d).sum(1), d @ o, o @ o - 1
        far = np.maximum(far, np.where(b * b > a * c, (-b + np.sqrt(np.maximum(b * b - a * c, 0))) / a, 0))
    return far


# Locks of the mane, down the side of the face: root and its thickness, tip and its. They are for the front view only.
# They stand straight out and melt into the cheek, so that they leave no spikes or stray lines from the side;
# there MANE takes over.
LOCKS = [(spot(0.325, 0.018, -0.04), 0.080, spot(0.436, 0.020, -0.04), 0.030), (spot(0.345, -0.098, -0.08), 0.078, spot(0.434, -0.140, -0.08), 0.030),
         (spot(0.320, -0.200, -0.14), 0.064, spot(0.386, -0.236, -0.14), 0.030)]
SHEAF = 1.6  # how much deeper than high they are
NOTCH = 0.004  # how softly they run into each other
MELT = 0.07  # how softly they run into the cheek
MANE = [  # three tufts on each side, one thick piece: middle (y, z), half length, half height
    (0.055, 0.932, 0.115, 0.092),
    (0.055, 0.798, 0.110, 0.071),
    (0.040, 0.692, 0.095, 0.055),
]
THICK = (0.72, 0.96), (0.070, 0.020)  # how far their hind edge stands off the head, by height: any more at the top shows from the front
SKIRT = 0.050  # how far behind that edge it takes to sink back into the fur
RISE = -0.090, 0.090  # the depths between which it gets there, from nothing
DIP = 0.5  # how much of that is lost at the upper and lower edge of a tuft
LIMBER = 0.5  # the snake bends only in this much of its length, next to the body; the rest of it keeps its curve
CHIN = (0, -0.070, 0.740), (0.392, 0.300, 0.165)  # middle and half axes; full enough to leave no crease under the cheek
LOBES = [(spot(0.282, 0.382, -0.03), 0.069), (spot(0.206, 0.376, -0.03), 0.046)]  # of an ear, outer and inner

PEN = 0.0075
EYE = [(0.180, 0.074), (0.214, 0.070), (0.248, 0.049), (0.270, 0.017), (0.276, -0.016), (0.265, -0.045), (0.238, -0.062), (0.204, -0.070),
       (0.156, -0.073), (0.117, -0.067), (0.093, -0.048), (0.086, -0.019), (0.089, 0.013), (0.103, 0.042), (0.132, 0.066)]  # of the left one, flat below
IRIS = (0.150, -0.021, 0.057, 0.065)
LID = 0.135
CURLS = {"L": [(0.152, -0.037), (0.139, -0.042), (0.134, -0.055), (0.138, -0.072)],
         "R": [(-0.131, -0.041), (-0.146, -0.042), (-0.154, -0.055), (-0.152, -0.072)]}
BROWS = [[(-0.098, 0.080), (-0.082, 0.063)], [(0.092, 0.079), (0.077, 0.060)]]
TONGUE = (0.003, -0.157, 0.041, 0.034)
MOUTH = [
    [(-0.047, -0.108), (-0.037, -0.123), (-0.020, -0.127), (-0.006, -0.119), (0, -0.101)],
    [(0.060, -0.108), (0.047, -0.123), (0.026, -0.127), (0.008, -0.119), (0, -0.101)],
    [(0, -0.101), (0, -0.125), (0.001, -0.150)],
]
HORN = [(0.0, 0.225), (0.013, 0.200), (0.026, 0.172), (0.031, 0.157), (0.022, 0.147), (0.0, 0.144)]  # half its outline

RECIPE = {
    "name": "horned-chimera",
    "title": "Horned Chimera",
    "author": "Cursor Sprite",
    "license": "Unofficial fan model for personal use; the character belongs to its creator",
    "palette": {"fur": WHITE, "mark": WHITE, "tongue": "#f89d92", "ink": INK},
    "shape": {
        "body": {"width": 1.12, "chest": 0},
        "ears": {"points": [[0.190, -0.03, 1.27], [0.230, -0.03, 1.32], [0.280, -0.03, 1.33], [0.330, -0.03, 1.32]]},
        "tail": {
            "points": [[0.50, 0.34], [0.62, 0.36], [0.73, 0.43], [0.80, 0.54], [0.82, 0.67], [0.80, 0.80], [0.78, 0.92], [0.80, 1.08]],
            "radii": [[0, 0.13], [0.2, 0.125], [0.45, 0.10], [0.7, 0.068], [0.88, 0.034], [1, 0.003]],
        },
    },
    "look": {
        # The face is made of meshes, so what the engine would draw is moved out of sight.
        "eye": [5, 5], "eyeSize": [0.05, 0.04], "round": 0.05, "muzzle": "small", "mouth": 5, "cap": None, "folds": None,
        "patches": [
            {"colour": BEIGE, "at": [0, 0.36, 0.17], "size": [0.6, 0.45, 0.27], "turn": [4, 0, 0]},
        ],
    },
    "style": {"step": 0.9, "bounce": 1.15, "tail": 0.5, "ears": 0.7, "tempo": 0.95, "moves": ["meow", "groom", "stretch"]},
}


def bends(line, off=0.001):
    """Which points of a line are needed to stay that close to it."""
    keep, spans = {0, len(line) - 1}, [(0, len(line) - 1)]
    while spans:
        i, j = spans.pop()
        if j - i < 2:
            continue
        way, rest = line[j] - line[i], line[i + 1:j] - line[i]
        t = np.clip(rest @ way / max(way @ way, 1e-12), 0, 1)
        far = np.linalg.norm(rest - t[:, None] * way, axis=1)
        if far.max() > off:
            k = i + 1 + int(far.argmax())
            keep.add(k)
            spans += [(i, k), (k, j)]
    return np.array(sorted(keep))


def cast(field, p, way):
    """Where points that move along `way` meet a surface."""
    for _ in range(60):
        p = p + 0.8 * field(p)[..., None] * way
    return p


class Chimera(sculpt.Body):
    def __init__(self, shape=None):
        super().__init__(shape)
        del self.parts["tail"]
        for ear in ("earL", "earR"):
            self.parts[ear] = (self.parts[ear][0], 0.07)
        self.pieces = []  # meshes: positions, faces, area number, colour, weights by bone

    def ear(self, s):
        """Two round lobes, the outer one hanging."""
        def f(p):
            q = p * np.array([s, 1, 1])
            (a, ra), (b, rb) = LOBES
            return smin(ell(q, a, (ra, 0.065, ra)), ell(q, b, (rb, 0.055, rb)), 0.010)
        return f

    def skull(self, p):
        """The head without its locks."""
        d = smin(ell(p, (0, -0.085, 0.955), (0.388, 0.375, 0.368)), ell(p, *CHIN), 0.18)
        return smin(d, ell(p, (0, 0.070, 0.890), (0.350, 0.330, 0.310)), 0.12)  # the back of the head

    def head(self, p):
        d = self.skull(p)
        for s in (1, -1):
            side = np.array([s, 1, 1])
            locks = 9.0
            for root, r, tip, point in LOCKS:
                a, c = root * side, tip * side
                b = a + 0.55 * (c - a)
                locks = smin(locks, np.minimum(rod(p, a, b, r, 0.7 * r, SHEAF), rod(p, b, c, 0.7 * r, point, SHEAF)), NOTCH)
            d = smin(d, locks, MELT)
        return d

    def tips(self):
        return []  # the locks are blunt, and the tail is no part of the skin

    def normals(self, pos, tris):
        """As if the parts of a surface that meet in a seam were one."""
        _, same = np.unique(np.round(pos, 5), axis=0, return_inverse=True)
        same = same.reshape(-1)
        first = np.zeros((same.max() + 1, 3))
        first[same] = pos
        return super().normals(first, same[tris])[same]

    # ------------------------------------------------------------ parts of their own

    def add(self, pos, faces, area, colour, weights):
        """A piece of the mesh. Points that fall together, as in the middle of a disc, become one."""
        pos = np.asarray(pos, dtype=float)
        _, first, same = np.unique(np.round(pos, 5), axis=0, return_index=True, return_inverse=True)
        same = same.reshape(-1).tolist()
        faces = [tuple(dict.fromkeys(same[i] for i in f)) for f in faces]
        weights = {b: w[first] if np.ndim(w) else w for b, w in weights.items()}
        self.pieces.append((pos[first], [f for f in faces if len(f) > 2], area, rgb(colour), weights))

    def sheet(self, grid, area, colour, weights, flip=False, ahead=None):
        """A surface from rows of points, turned to face `ahead` if that is given."""
        r, c, _ = grid.shape
        if ahead is not None:
            flip = (np.cross(grid[:-1, 1:] - grid[:-1, :-1], grid[1:, 1:] - grid[:-1, :-1]) @ ahead).sum() < 0
        at = lambda i, j: i * c + j
        faces = [(at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)) for i in range(r - 1) for j in range(c - 1)]
        self.add(grid.reshape(-1, 3), [f[::-1] for f in faces] if flip else faces, area, colour, weights)

    def seen(self, x, v):
        """The place on the head that shows at a point of the picture."""
        x, v = np.broadcast_arrays(np.asarray(x, dtype=float), v)
        return cast(self.head, x[..., None] * np.array([1.0, 0, 0]) + v[..., None] * UP - 1.2 * SIGHT, SIGHT)

    def pen(self, points, place, weights, area=0, width=PEN, ends=0.55):
        """A stroke of ink through points of a plane that `place` lays on a surface."""
        line = sculpt.curve(points, 6 * len(points))
        d = unit(np.gradient(line, axis=0))
        t = np.linspace(0, 1, len(line))
        w = width * np.minimum(1, ends + 4 * np.minimum(t, 1 - t))[:, None] * np.stack([-d[:, 1], d[:, 0]], axis=1)
        flat = np.stack([line + k * w for k in (-1, 0, 1)], axis=1)
        grid = place(flat[..., 0], flat[..., 1])
        self.sheet(grid, area, INK, weights, ahead=-SIGHT)

    def face(self):
        on_head = lambda lift: lambda x, v: self.seen(x, v + FACE) - lift * SIGHT
        for stroke in BROWS + MOUTH:
            self.pen(stroke, on_head(0.009), HEAD)
        x, v, rx, rv = TONGUE
        t, a = np.meshgrid(np.linspace(0, 1, 6), np.linspace(0, math.tau, 33), indexing="ij")
        self.sheet(on_head(0.005)(x + rx * t * np.cos(a), v + rv * t * np.sin(a)), 0, RECIPE["palette"]["tongue"], HEAD, ahead=-SIGHT)
        ring = np.linspace(0, math.tau, 13)
        self.pen(np.stack([x + rx * np.cos(ring), v + rv * np.sin(ring)], axis=1), on_head(0.007), HEAD, ends=1)

        edge = sculpt.curve(EYE + EYE[:1], 121)
        way = np.linspace(0, math.tau, 49)

        def reach(x, v):
            """How far it is from a point to the edge of the eye, all round."""
            d = edge[:-1] - [x, v]
            return np.interp(way, np.arctan2(d[:, 1], d[:, 0]) % math.tau, np.hypot(*d.T), period=math.tau)

        def disc(s, x, v, r, lift, *rest, rings):
            t = np.linspace(0, 1, rings)[:, None]
            self.sheet(on_head(lift(t) if callable(lift) else lift)(s * (x + t * r * np.cos(way)), v + t * r * np.sin(way)), *rest, ahead=-SIGHT)

        for side, s in (("L", 1), ("R", -1)):
            # The iris follows the eye's bone a little, and lies clear of the white: a glance tilts it, and
            # it must neither slide out of the eye nor cut into it.
            gaze, lid = {f"Bone.004.{side}.001": 0.2, "Bone.002": 0.8}, {f"Bone.004.{side}.011": 1.0}
            x, v, rx, rv = IRIS
            disc(s, 0.180, 0, reach(0.180, 0), 0.003, 1, WHITE, HEAD, rings=4)
            oval = 1 / np.hypot(np.cos(way) / rx, np.sin(way) / rv)
            disc(s, x, v, np.minimum(oval, reach(x, v) - 0.003), 0.012, 2, BEIGE, gaze, rings=3)
            self.pen(CURLS[side], on_head(0.015), gaze, area=2, width=PEN * 0.9)
            # Slid forward by its bone, the lid covers all that and runs out into the fur.
            swell = lambda t: (0.030 * (1 - t ** 4) ** 2 - 0.002)[..., None]
            disc(s, 0.180, 0, LID, swell, 0, WHITE, lid, rings=8)
            self.pen([(s * 0.180 + x, 11 * x * x - 0.040) for x in np.linspace(-0.072, 0.072, 7)], on_head(0.033), lid)

    def mane(self):
        way = np.linspace(0, math.tau, 241)
        ray, hub = np.stack([np.cos(way), np.sin(way)], axis=1), np.array(MANE[1][:2])
        edge = outline(hub, MANE, ray)

        def beside(s, y, z, lift):
            """The place on the side of the head at y, z, lifted off it."""
            p = np.stack([np.full(y.shape, s * 0.5), y, z], axis=-1)
            inwards = unit(np.stack([np.zeros(y.shape), y, np.maximum(z, 0.72)], axis=-1) - p)  # aimed so that none misses the chin
            p = cast(self.skull, p, inwards)
            return p + lift[..., None] * np.array([s, 0, 0])  # straight out: along the normal the lower tufts would fold under the chin

        t = np.linspace(0, 1, 16)[:, None]
        y, z = (hub[i] + t * edge * ray[:, i] for i in (0, 1))
        plump = np.max([1 - DIP * np.minimum(1, ((z - mid) / high) ** 2) for _, mid, _, high in MANE], axis=0)
        lift = np.interp(z, *THICK) * plump * np.clip((y - RISE[0]) / (RISE[1] - RISE[0]), 0, 1) - 0.004
        for s in (1, -1):
            top = beside(s, y, z, lift)
            keep = bends(top[-1])
            self.sheet(top[:, keep], 0, WHITE, HEAD, ahead=np.array([s, 0, 0]))
            # Behind the edge it runs out into the fur in a hollow, starting a hair off so that the edge stays sharp.
            u = np.linspace(0, 1, 5)[:, None]
            y1, z1 = (hub[i] + (edge + SKIRT * u) * ray[:, i] for i in (0, 1))
            self.sheet(beside(s, y1, z1, (lift[-1] - 2e-4) * (1 - u) ** 2 - 0.004 * u)[:, keep], 0, WHITE, HEAD, flip=s > 0)
            # A bead of ink along the edge, for from straight beside it there is no step to be seen.
            self.bead(top[-1], 1.1 * PEN * np.clip((y[-1] - 0.05) / 0.07, 0, 1), s, keep)

    def bead(self, line, thick, s, keep):
        """A string of ink along a closed line on one side of the head, where it is thicker than nothing, with rings at `keep`."""
        along = unit(np.gradient(line, axis=0))
        across = unit(np.cross(along, [s, 0, 0]))
        a = np.linspace(0, math.tau, 7)[:, None, None]
        tube = line + thick[:, None] * (np.cos(a) * across + np.sin(a) * np.cross(along, across))
        inked = keep[thick[keep] > 0]
        if thick[0] > 0:  # it runs over the seam of the closed line
            inked = np.roll(inked, -1 - np.diff(inked).argmax())
        self.sheet(tube[:, inked], 0, INK, HEAD, flip=s < 0)

    def horn(self):
        """Its outline turned about the axis, which lies in the plane of the picture."""
        line = sculpt.curve(HORN, 12)
        foot = self.seen(0, 0.175 + FACE) - 0.035 * SIGHT
        a = np.linspace(0, math.tau, 13)
        r, v = np.maximum(line[:, :1], 0.0004), line[:, 1:] - 0.155
        grid = foot + v[..., None] * UP + (r * np.cos(a))[..., None] * np.array([1.0, 0, 0]) - (r * np.sin(a))[..., None] * SIGHT
        self.sheet(grid, 1, TAN, HEAD)

    def front(self, x, z):
        """How far forward the body reaches at a place, smoothed over the gap between the legs."""
        y = np.linspace(-0.5, 0.1, 241)
        p = np.stack(np.broadcast_arrays(x[..., None], y, z[..., None]), axis=-1)
        d = np.minimum(self.torso(p), self.parts["neck"][0](p))
        d = smin(d, ell(p, (0, -0.10, 0.43), (0.28, 0.165, 0.22)), 0.05)
        hit = d < 0
        return np.where(hit.any(axis=-1), y[hit.argmax(axis=-1)], -0.10)

    def heart(self):
        """The fur on the chest: two big lobes above, small ones along the lower edge."""
        lobes = [(-0.128, 0.480, 0.135, 0.105), (0.128, 0.480, 0.135, 0.105), (-0.165, 0.405, 0.080, 0.065), (0.165, 0.405, 0.080, 0.065),
                 (-0.092, 0.350, 0.080, 0.058), (0.092, 0.350, 0.080, 0.058), (0, 0.325, 0.080, 0.062)]
        a = np.linspace(0, math.tau, 145)
        ray = np.stack([np.cos(a), np.sin(a)], axis=1)
        mid = np.array([0, 0.43])
        reach = outline(mid, lobes, ray)
        t = np.linspace(0, 1, 14)[:, None]
        x, z = t * reach * ray[:, 0] + mid[0], t * reach * ray[:, 1] + mid[1] - 0.02
        y = self.front(x, z) + 0.012 - 0.062 * np.sqrt(1 - t ** 8)
        self.sheet(np.stack([x, y, z], axis=-1), 2, WHITE, {"Bone.004": 1.0}, flip=True)

    def toe(self, base, yaw, k, bone, length=0.150, width=0.047):
        """A bird's toe in three scales, the last one pointed."""
        cy, sy = math.cos(yaw), math.sin(yaw)
        a = np.linspace(0, math.tau, 13)
        for n, (lo, hi) in enumerate(((0.0, 0.36), (0.36, 0.66), (0.66, 1.0))):
            t = np.linspace(lo, hi, 5)
            r = width * np.minimum(1, (t / 0.2) ** 0.5) * (1 - 0.18 * np.minimum(1, t / 0.66)) * (1 - np.maximum(0, (t - 0.66) / 0.34) ** 1.3)
            r = r * (1 + 0.10 * np.sin((t - lo) / (hi - lo) * math.pi)) + 0.0004  # each scale swells a little
            u, v = r[:, None] * np.cos(a), length * t[:, None] * np.ones_like(a)
            w = (0.022 * np.sin(t * math.pi * 0.8) - 0.040 * t * t)[:, None] + r[:, None] * 0.85 * np.sin(a)
            grid = np.stack([base[0] + cy * u + sy * v, base[1] + sy * u - cy * v, np.maximum(base[2] + w, 0.0)], axis=-1)
            self.sheet(grid, (k + n * 2) % 4 + 1, TAN, {bone: 1.0})

    def feet(self):
        for side, s in (("L", 1), ("R", -1)):
            for k in (-1, 0, 1):
                self.toe((s * LEG_X["F"] + k * 0.070, -0.215 + abs(k) * 0.026, 0.066), k * 0.30, k + 1, f"Bone.014.{side}")
                self.toe((s * LEG_X["H"] + k * 0.070, 0.170 + abs(k) * 0.026, 0.064), k * 0.30, k + 1, f"Bone.026.{side}")

    def snake(self):
        """The tail: green along the back, white plates below."""
        fine = np.linspace(0, 24, 97)
        pts = np.stack([np.interp(fine, range(25), self.tail_pts[:, i]) for i in range(3)], axis=1)
        for _ in range(3):
            pts[1:-1] = (pts[:-2] + 2 * pts[1:-1] + pts[2:]) / 4
        r = np.interp(fine, range(25), self.tail_r)
        d = unit(np.gradient(pts, axis=0))
        side = np.array([1.0, 0, 0])
        back = np.cross(side, d)  # to the inside of the bend, which is the upper side
        edge = 0.12  # how far the white comes up the flanks

        def strip(i0, i1, a0, a1, n, area, colour):
            a = np.linspace(a0, a1, n)[None, :, None]
            i = slice(i0, i1 + 1)
            grid = pts[i, None] + r[i, None, None] * (np.cos(a) * side + np.sin(a) * back[i, None])
            held = pts[np.minimum(np.arange(i0, i1 + 1), round(96 * LIMBER))]
            w = self.part_weights("tail", np.repeat(held, n, axis=0))
            self.sheet(grid, area, colour, w, flip=True)

        strip(0, 96, edge, math.pi - edge, 15, 1, GREEN)
        cuts = [0, 22, 32, 42, 52, 62, 73, 96]
        for n, (i0, i1) in enumerate(zip(cuts, cuts[1:])):
            strip(i0, i1, math.pi - edge, math.tau + edge, 15, 2 + n % 2, WHITE)

    def mesh(self, voxel=0.019):
        pos, quads = self.skin(voxel)
        self.add(pos, [tuple(map(int, q)) for q in quads], 0, WHITE, self.skin_weights(pos)[0])
        for part in (self.face, self.mane, self.horn, self.heart, self.feet, self.snake):
            part()
        count = sum(len(p) for p, *_ in self.pieces)
        verts, faces, groups, claw, self.paint, start = [], [], {}, [], [], 0
        for p, f, number, colour, weights in self.pieces:
            for b, w in weights.items():
                groups.setdefault(b, np.zeros(count))[start:start + len(p)] += w
            verts.append(p)
            faces += [tuple(start + i for i in q) for q in f]
            claw += [number] * len(p)
            self.paint += [colour] * len(p)
            start += len(p)
        # No area for the ears: they run into the head without a line.
        return np.concatenate(verts), faces, groups, {}, [0.0] * count, claw


if __name__ == "__main__":
    made = sculpt.model(RECIPE, kind=Chimera)
    out = ROOT / "models" / "horned-chimera.json"
    out.write_text(json.dumps(made, separators=(",", ":"), ensure_ascii=False), encoding="utf8")
    print(f"{out}: {made['count']} vertices")
