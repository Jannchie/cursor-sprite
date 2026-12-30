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
from sculpt import SIGHT, A, pack, rgb, unit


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


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def normal(field, p, e=2e-3):
    return unit(np.stack([field(p + e * np.eye(3)[i]) - field(p - e * np.eye(3)[i]) for i in range(3)], axis=-1))


def cut(pos, tris, field):
    """A mesh in two along the line where a field is 0: first where it is below that."""
    f = field(pos)
    f = np.where(np.abs(f) < 1e-6, 1e-6, f)
    low = f < 0
    points, new = [None] * len(pos), {}

    def on(a, b):
        key = (min(a, b), max(a, b))
        if key not in new:
            new[key] = len(points)
            points.append(None)
        return new[key]

    sides = {True: [], False: []}
    for t in tris:
        if low[t].all() or not low[t].any():
            sides[bool(low[t[0]])].append(tuple(t))
            continue
        i = next(i for i in range(3) if low[t[i]] != low[t[i - 1]] and low[t[i]] != low[t[i - 2]])  # the one on its own
        a, b, c = (int(t[(i + k) % 3]) for k in range(3))
        ab, ac = on(a, b), on(a, c)
        sides[bool(low[a])].append((a, ab, ac))
        sides[not low[a]] += [(ab, b, c), (ab, c, ac)]
    # Where exactly each of these edges is cut, by halving: the lines are anything but straight.
    a, b = (np.array([k[i] for k in new], dtype=int) for i in (0, 1))
    near, far = np.where(low[a, None], pos[a], pos[b]), np.where(low[a, None], pos[b], pos[a])
    for _ in range(12):
        mid = (near + far) / 2
        inside = field(mid)[:, None] < 0
        near, far = np.where(inside, mid, near), np.where(inside, far, mid)
    points = np.concatenate([pos, near])
    out = []
    for side in (True, False):
        used, index = np.unique(np.array(sides[side]), return_inverse=True)
        out.append((points[used], index.reshape(-1, 3)))
    return out


def finer(pos, tris, field, where):
    """Halve every edge of a mesh whose ends are both marked, and bring the new points onto the surface."""
    a, b = (np.concatenate([tris[:, i], tris[:, (i + 1) % 3], tris[:, (i + 2) % 3]]) for i in (0, 1))
    edges = np.unique(np.sort(np.stack([a, b], axis=1), axis=1), axis=0)
    edges = edges[where[edges].all(axis=1)]
    mid = pos[edges].mean(axis=1)
    for _ in range(3):
        mid = mid - field(mid)[:, None] * normal(field, mid)
    half = {(int(i), int(j)): len(pos) + k for k, (i, j) in enumerate(edges)}
    out = []
    for t in tris.tolist():
        m = [half.get((min(i, j), max(i, j))) for i, j in zip(t, t[1:] + t[:1])]
        n = sum(v is not None for v in m)
        while 0 < n < 3 and (m[0] is None or m[2] is not None):  # turned until the whole edges come last
            t, m = t[1:] + t[:1], m[1:] + m[:1]
        (a, b, c), (ab, bc, ca) = t, m
        out += [[t], [(a, ab, c), (ab, b, c)], [(a, ab, c), (ab, bc, c), (ab, b, bc)], [(a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca)]][n]
    return np.concatenate([pos, mid]), np.array(out)


class Parts(list):
    """The meshes of a character, with its ink and how broad a stroke of it is."""

    def __init__(self, ink, pen):
        super().__init__()
        self.ink, self.pen = ink, pen
        self.masks = {}  # by the number of a part: 1 for one that others are seen through, 2 for those others

    def solid(self, field, voxel, colour, weights, area=0):
        pos, tris = Solid(field).net(voxel)
        self.append((pos, tris, weights(pos), colour, area))

    def sheet(self, grid, colour, weights, area=0, ahead=-SIGHT, mask=0):
        """A surface from rows of points, turned to face `ahead`, which may be a direction for each of them."""
        r, c, _ = grid.shape
        i = np.arange(r * c).reshape(r, c)
        quads = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], axis=-1).reshape(-1, 4)
        face = np.cross(grid[:-1, 1:] - grid[:-1, :-1], grid[1:, 1:] - grid[:-1, :-1])
        if (face * (ahead[:-1, :-1] if np.ndim(ahead) == 3 else ahead)).sum() < 0:
            quads = quads[:, ::-1]
        pos = grid.reshape(-1, 3)
        self.masks[len(self)] = mask
        self.append((pos, np.concatenate([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]]), weights(pos), colour, area))

    def stroke(self, line, field, weights, width=None, lift=0.0032, area=0, ends=0.5):
        """A stroke of ink along a line that lies on a surface."""
        out, along = normal(field, line), unit(np.gradient(line, axis=0))
        t = np.linspace(0, 1, len(line))
        w = (width or self.pen) * np.minimum(1, ends + 5 * np.minimum(t, 1 - t))[:, None] * unit(np.cross(out, along))
        grid = np.stack([line + k * w + lift * out for k in (-1, 0, 1)], axis=1)
        self.sheet(grid, self.ink, weights, area, ahead=np.repeat(out[:, None], 3, axis=1))


with_bone = lambda b: lambda p: {b: np.ones(len(p))}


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

    def clear(self, W, arm, hand, balls, solids, share=1.0):
        """Bring a hand forward until it is out of the body, or that `share` of the way; the arm turns and stretches after it.
        Seen from the front it stays where it was. `balls` are (point, radius) on the hand, `solids` (bone, distance function) make up the body, all as at rest."""
        hub, start, held = W[arm][:3, 3].copy(), W[hand][:3, 3].copy(), W[hand][:3, :3]
        back = {b: np.linalg.inv(W[b]) for b, _ in solids}

        def turned(to):
            """The shortest turn of the arm that points it there."""
            a, b = unit(start - hub), unit(to - hub)
            x = np.cross(a, b)
            k = A([0, -x[2], x[1]], [x[2], 0, -x[0]], [-x[1], x[0], 0])
            return np.eye(3) + k + k @ k / (1 + a @ b)

        to = start
        for _ in range(12):
            for at, radius in balls:
                for bone, field in solids:
                    w = to + turned(to) @ held @ (at - self.home[hand][:3, 3])
                    v = (back[bone][:3, :3] @ w + back[bone][:3, 3] + self.home[bone][:3, 3])[None]
                    deep = radius - field(v)[0]
                    if deep > 0:
                        to = to + 0.8 * deep * unit(back[bone][:3, :3].T @ (normal(field, v)[0] + A(0, -2, 0)))
        to = start + share * (to - start)
        r, way = turned(to), unit(start - hub)
        longer = np.linalg.norm(to - hub) / np.linalg.norm(start - hub)
        W[arm][:3, :3] = r @ (np.eye(3) + (longer - 1) * np.outer(way, way)) @ W[arm][:3, :3]
        W[hand] = frame(r @ held, to)

    def local(self, W):
        """Every bone as its parent sees it."""
        return np.array([(W[n] if p < 0 else np.linalg.inv(W[self.names[p]]) @ W[n])[:3].ravel() for n, p in zip(self.names, self.parents)])

    def touch(self, parts, skip=()):
        """The points that hang on each bone, as it sees them: what it may touch the floor with."""
        out = {}
        for b in self.names:
            at = np.concatenate([np.zeros((0, 3)), *(p[w[b] > 0.6] for p, _, w, *_ in parts if b in w)])
            if len(at) and not b.startswith(skip):
                out[b] = at - self.home[b][:3, 3]
        return out

    def ground(self, W, points, lift=0.0, down=1.0):
        """Let a pose down or lift it, by the share `down`, until its lowest point is on the floor; `lift` comes on top."""
        low = min((at @ W[b][2, :3] + W[b][2, 3]).min() for b, at in points.items())
        for n in W:
            W[n] = frame(np.eye(3), A(0, 0, lift - down * low)) @ W[n]

    def record(self, pose, moves, turns, stride=None, round=None, strides=None, fronts=None):
        """Every clip, sampled. `fronts` says how far a clip has turned to the viewer at 0..1. `moves` holds seconds, samples, whether it goes round, and what to pass to pose() at 0..1.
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
            if name in (fronts or {}):
                clips[name]["front"] = [float(f"{fronts[name](u):.3f}") for u in at]
        for name, key, way in (("drag", "stride", stride), ("ball", "round", round), *((n, "stride", v) for n, v in (strides or {}).items())):
            if way:
                clips[name][key] = way
        return home, clips, np.concatenate(stream)


def write(path, skeleton, parts, clips, lids, closed, **more):
    """The model file. A part is (positions, triangles, weights by bone, colour or one for each vertex, number of its area[, how furry each vertex is])."""
    names, home, start = skeleton.names, skeleton.home, 0
    masks = [getattr(parts, "masks", {}).get(i, 0) for i in range(len(parts))]
    pos, tris, paint, area, weight, fur = [], [], [], [], [], []
    for p, t, w, colour, number, *furry in parts:
        full = np.zeros((len(p), len(names)))
        for b, v in w.items():
            full[:, names.index(b.rstrip("#"))] += v
        pos.append(p); tris.append(t + start); weight.append(full)
        paint.append(colour if isinstance(colour, np.ndarray) else np.tile(rgb(colour), (len(p), 1))); area.append(np.full(len(p), number / 4)); fur.append(furry[0] if furry else np.zeros(len(p)))
        start += len(p)
    tris = [t for k in range(3) for t, m in zip(tris, masks) if m == k]  # what is masked goes last, and its mask before it
    if any(masks):
        more["mask"] = [sum(len(p[1]) for p, m in zip(parts, masks) if m == k) for k in (1, 2)]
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
