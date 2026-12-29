"""What the characters with bones and moves of their own share: poses, clips and the model file.

models/penguin.py and models/slime.py are made with it. Such a script names the bones and where they turn,
builds the parts from distance functions, and gives every clip as a function from 0..1 to a pose, a dict of
world matrices by bone. Needs numpy only. Characters face -Y, the floor is z = 0, angles are degrees.
"""
import base64
import json
import math

import numpy as np

import sculpt
from sculpt import A, pack, rgb


def turn(nod=0.0, roll=0.0, yaw=0.0):
    """Roll about y, then nod about x, then yaw about z: the order of the engine."""
    a, b, c = (math.radians(v) for v in (nod, roll, yaw))
    x = A([1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)])
    y = A([math.cos(b), 0, math.sin(b)], [0, 1, 0], [-math.sin(b), 0, math.cos(b)])
    z = A([math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1])
    return z @ x @ y


def frame(r, t):
    m = np.eye(4)
    m[:3, :3], m[:3, 3] = r, t
    return m


def ease(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def mix(a, b, k, rest=None):
    """Between two numbers, two tuples of them, or two dicts, where whatever only one of them has comes from `rest`."""
    if isinstance(a, dict):
        x, y = {**(rest or {}), **a}, {**(rest or {}), **b}
        return {n: mix(x[n], y[n], k) for n in {*a, *b}}
    if isinstance(a, tuple):
        return tuple(mix(x, y, k) for x, y in zip(a, b))
    return a if isinstance(a, str) else a + (b - a) * k


def keys(u, *at):
    """The value at u between (time, value) pairs; a value may be a number or a tuple of them."""
    for (a, x), (b, y) in zip(at, at[1:]):
        if u <= b:
            return mix(x, y, ease((u - a) / (b - a)))
    return at[-1][1]


wave = lambda u, n=1, off=0.0: math.sin(math.tau * (n * u + off))
swell = lambda u: 0.5 - 0.5 * math.cos(math.tau * u)


class Solid(sculpt.Body):
    """Anything given by a distance function, as a mesh."""

    def __init__(self, field):
        super().__init__()
        self.field = field
        # Where it is, roughly: the grid is as large as Kimera, and larger where this reaches further.
        at = np.stack(np.meshgrid(np.arange(-1, 1.01, 0.05), np.arange(-1, 1.41, 0.05), np.arange(0, 2.01, 0.05), indexing="ij"), axis=-1)
        near = at[np.concatenate([field(s) for s in at]).reshape(at.shape[:3]) < 0.045]
        room = 0.2 - 0.06  # what the grid leaves around these points, less a margin
        self.ear_pts = self.tail_pts = A(near.min(axis=0) + room, near.max(axis=0) - room) if len(near) else A([0, 0, 0])

    def net(self, voxel):
        """Positions and triangles."""
        pos, quads = self.even_surface(voxel)
        return pos, np.concatenate([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]])


class Skeleton:
    """Bones as (name, parent, where it turns), parents first; `rest` holds the turn of those that do not stand level."""

    def __init__(self, bones, rest=None):
        self.names = [b[0] for b in bones]
        self.parents = [self.names.index(b[1]) if b[1] else -1 for b in bones]
        self.home = {n: frame((rest or {}).get(n, np.eye(3)), A(*at)) for n, _, at in bones}

    def hang(self, W, local, shut=0.0, without=()):
        """Put the bones that are not in W yet, or `without`, on their parents, turned by what `local` has for them; `shut` lowers the lids."""
        for n, p in zip(self.names, self.parents):
            if n in W or n in without:
                continue
            move = self.home[n][:3, 3] - self.home[self.names[p]][:3, 3]
            if n.startswith("lid"):
                move = move + A(0, 0, -0.08 * shut)
            W[n] = W[self.names[p]] @ frame(local.get(n, np.eye(3)), move)

    def local(self, W):
        """Every bone as its parent sees it."""
        return np.array([(W[n] if p < 0 else np.linalg.inv(W[self.names[p]]) @ W[n])[:3].ravel() for n, p in zip(self.names, self.parents)])

    def record(self, pose, moves, turns, stride=None, round=None, strides=None):
        """Every clip, sampled. `moves` holds seconds, samples, whether it goes round, and what to pass to pose() at 0..1.
        `strides` holds the way covered in one round of `walk` and `run`, `stride` that of `drag`, and `round` that of `ball`."""
        home = self.local(pose())
        clips, stream, start = {}, [], 0
        for name, (seconds, count, cyclic, move) in moves.items():
            at = [i / (count if cyclic else count - 1) for i in range(count)]
            shots = np.array([self.local(pose(**move(u))) for u in at])
            tracks = []
            for b in range(len(self.names)):
                t = shots[:, b]
                if np.abs(t - home[b]).max() < 1e-3:
                    continue
                still = np.abs(t - t[0]).max() < 1e-3
                tracks.append([b, start, 0 if still else 1])
                stream.append((t[:1] if still else t).ravel())
                start += 1 if still else count
            clips[name] = dict(count=count, tracks=tracks)
            if seconds:
                clips[name]["seconds"] = seconds
                if cyclic:
                    clips[name]["loop"] = True
            if name in turns:
                clips[name]["turn"] = [float(f"{turns[name](u):.2f}") for u in at]
        for name, key, way in (("drag", "stride", stride), ("ball", "round", round), *((n, "stride", v) for n, v in (strides or {}).items())):
            if way:
                clips[name][key] = way
        return home, clips, np.concatenate(stream)


def write(path, skeleton, parts, clips, lids, closed, **more):
    """The model file. A part is (positions, triangles, weights by bone, colour or one for each vertex, number of its area[, how furry each vertex is])."""
    names, home, start = skeleton.names, skeleton.home, 0
    pos, tris, paint, area, weight, fur = [], [], [], [], [], []
    for p, t, w, colour, number, *furry in parts:
        full = np.zeros((len(p), len(names)))
        for b, v in w.items():
            full[:, names.index(b.rstrip("#"))] += v
        pos.append(p); tris.append(t + start); weight.append(full)
        paint.append(colour if isinstance(colour, np.ndarray) else np.tile(rgb(colour), (len(p), 1))); area.append(np.full(len(p), number / 4)); fur.append(furry[0] if furry else np.zeros(len(p)))
        start += len(p)
    pos, tris, paint, area, weight, fur = (np.concatenate(v) for v in (pos, tris, paint, area, weight, fur))
    bone, w = sculpt.influences(weight)
    raw = lambda a, kind: base64.b64encode(np.asarray(a).astype(kind).tobytes()).decode()
    at_home, clips, stream = clips
    lids = [names.index(n) for n in lids]
    made = dict(
        format="cursor-sprite/1", **more, parents=skeleton.parents, lids=lids,
        bind=pack([np.linalg.inv(home[b])[:3].ravel() for b in names], 8192), home=pack(at_home, 8192), closed=pack(skeleton.local(closed)[lids], 8192), stream=pack(stream, 8192), clips=clips,
        count=len(pos), pos=pack(pos, 8192), nor=pack(sculpt.normals(pos, tris), 32767), tex=pack(np.stack([fur, area], axis=1), 32767), paint=pack(paint, 4096),
        bone=raw(bone, "u1"), weight=raw(w, "u1"), tris=raw(tris, "<u2"),
    )
    path.write_text(json.dumps(made, separators=(",", ":"), ensure_ascii=False), encoding="utf8")
    print(f"{path}: {len(pos)} vertices, {len(tris)} triangles, {path.stat().st_size // 1024} KB")


def twitch(u, at, wide=0.05):
    """0 but for a quick there and back around `at`."""
    return max(0.0, 1 - abs(u - at) / wide) ** 0.7


def patch(colour, at, size, **more):
    """A marking for `look.patches`."""
    return dict(colour=rgb(colour), at=at, size=size, **more)
