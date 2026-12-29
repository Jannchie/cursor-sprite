"""Build models/penguin.json, the first cat that is no cat: it goes on two legs.

uv run models/penguin.py

Needs numpy only. src/3d/pack.mjs puts the result into dist/cursor-sprite.js. The body is melted together from distance functions like the cats of sculpt.py. As the
moves of a four-legged animal are of no use to it, it brings bones and moves of its own: a clip is a
function from 0..1 to a pose, written in terms of a body, a head, two flippers and two feet. Walking and
sliding on its belly are not here; those the engine works out live.
It faces -Y, the floor is z = 0, lengths are floor units, angles degrees.
"""
# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy"]
# ///
import functools
import math
import pathlib
import sys

import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src" / "3d"))
import figure  # noqa: E402
import sculpt  # noqa: E402
from figure import Skeleton, Solid, ease, frame, keys, patch, swell, turn, twitch, wave, write  # noqa: E402
from sculpt import A, ell, hats, rod, smin  # noqa: E402

DARK, WHITE, ORANGE, SUN, BLUSH = "#5b6f8f", "#fbfaf5", "#f6a13c", "#f9cf62", "#f7b3b0"
COVER = (0.365, -0.27, 0.89), (0.065, -0.40, 0.99)  # where a flipper bends and ends when it covers the eyes
MIDDLE = 0.42  # height of the point it turns about when it goes over
BELLY, SIDE, BACK = 0.325, 0.345, 0.335  # how high that point is, lying on each

# ---------------------------------------------------------------- bones

LEG_X, HIP, KNEE, ANKLE = 0.145, (0.010, 0.255), (0.030, 0.155), (0.010, 0.055)
BONES = [  # name, parent, where it turns
    ("root", None, (0, 0, 0)), ("hips", "root", (0, 0, 0.30)), ("chest", "hips", (0, 0, 0.50)), ("head", "chest", (0, 0, 0.74)),
    ("muzzle", "head", (0, -0.27, 0.800)), ("jaw", "head", (0, -0.26, 0.785)),
    ("eyeL", "head", (0.15, -0.26, 0.90)), ("eyeR", "head", (-0.15, -0.26, 0.90)), ("lidL", "head", (0.15, -0.26, 0.98)), ("lidR", "head", (-0.15, -0.26, 0.98)),
    ("tuftL", "head", (0.02, 0.0, 1.19)), ("tuftR", "head", (-0.02, 0.0, 1.19)), ("tail", "hips", (0, 0.29, 0.19)),
    ("armL", "chest", (0.315, 0.0, 0.665)), ("armR", "chest", (-0.315, 0.0, 0.665)),
    ("tipL", "armL", (0.405, 0.01, 0.50)), ("tipR", "armR", (-0.405, 0.01, 0.50)),
] + [(part + side, parent + (side if parent != "hips" else ""), (s * LEG_X, *at)) for side, s in (("L", 1), ("R", -1))
     for part, parent, at in (("up", "hips", HIP), ("low", "up", KNEE), ("foot", "low", ANKLE))]
AT = {n: A(*p) for n, _, p in BONES}
LEGS = [part + side for part in ("up", "low", "foot") for side in "LR"]


def along(d):
    """A frame whose y axis runs along d, in the plane from front to back: legs are stretched along y."""
    d = A(*d) / np.linalg.norm(d)
    return np.stack([A(1, 0, 0), d, np.cross(A(1, 0, 0), d)], axis=1)


REST = {}
for s in "LR":
    REST["up" + s], REST["low" + s] = along(AT["low" + s] - AT["up" + s]), along(AT["foot" + s] - AT["low" + s])
SKELETON = Skeleton(BONES, REST)
THIGH, SHIN = (float(np.linalg.norm(AT[a + "L"] - AT[b + "L"])) for a, b in (("low", "up"), ("foot", "low")))

# ---------------------------------------------------------------- poses


def pose(tip=0.0, lean=0.0, twist=0.0, about=MIDDLE, lift=0.0, back=0.0, hips=(0, 0, 0), chest=(0, 0, 0), head=(0, 0, 0),
         arms=(12, 0), left=None, right=None, jaw=0.0, tail=0.0, feet=None, breath=0.0, shut=0.0, cover=0.0):
    """
    World matrices of every bone. The whole of it is twisted about its own length, leant to a side and tipped
    forward about a point `about` high, then moved. `arms` is (out, forward) for both flippers, `left` and `right` for one.
    `feet` is one (y, z, toes down) for both or one each, on the floor; or ("body", kick, ...) to take them along with the body. `cover` holds the flippers in front of the eyes.
    """
    W = {}
    c = A(0, 0, about)
    r = turn(tip, lean) @ turn(yaw=twist)
    W["root"] = frame(r, c - r @ c + A(0, back, lift))
    local = {"hips": turn(*hips), "chest": turn(*chest), "head": turn(*head), "jaw": turn(jaw), "muzzle": turn(-0.35 * jaw), "tail": turn(tail)}
    for side, s, own in (("L", 1, left), ("R", -1, right)):
        out, forward = own or arms
        local["arm" + side] = turn(-forward, -s * (out - 12))
        local["tip" + side] = turn(-0.2 * forward, -s * 0.25 * (out - 12))
    local["chest"] = local["chest"] @ np.diag([1 + breath, 1 + breath, 1 + 0.4 * breath])
    SKELETON.hang(W, local, shut, without=LEGS)
    if cover:
        for side, s in (("L", 1), ("R", -1)):
            on_face = lambda p: (W["head"] @ A(*(A(s, 1, 1) * p - AT["head"]), 1))[:3]
            start = W["arm" + side][:3, 3] + W["chest"][:3, :3] @ A(0, -0.10, 0.05)
            bend, end = (on_face(A(*p)) for p in COVER)
            wide = W["head"][:3, 2]
            W["arm" + side] = frame(stretched(AT["tip" + side] - AT["arm" + side], bend - start, wide), start)
            W["tip" + side] = frame(stretched(A(s * 0.045, 0.04, -0.225), end - bend, wide), bend)
    feet = feet or (ANKLE[0], ANKLE[1], 0)
    for side, s, foot in (("L", 1, feet[0] if isinstance(feet[0], tuple) else feet), ("R", -1, feet[1] if isinstance(feet[0], tuple) else feet)):
        hip = W["hips"] @ A(*(AT["up" + side] - AT["hips"]), 1)
        if foot[0] == "body":
            _, y, z, down = foot
            goal, sole = W["hips"] @ A(*(A(s * LEG_X, y, z) - AT["hips"]), 1), W["hips"][:3, :3] @ turn(down)
        else:
            y, z, down = foot
            goal, sole = A(s * LEG_X, y, z, 1), turn(down)
        legs(W, side, hip[:3], goal[:3], sole)
    return W


def stretched(rest, now, wide):
    """What takes a piece of flipper lying along `rest` to `now`, as long as that, with its breadth along `wide`."""
    def axes(d, up):
        d = d / np.linalg.norm(d)
        up = up - d * (up @ d)
        up = up / np.linalg.norm(up)
        return np.stack([d, up, np.cross(d, up)], axis=1)
    return axes(now, wide) @ np.diag([np.linalg.norm(now) / np.linalg.norm(rest), 1, 1]) @ axes(rest, A(0, 1, 0)).T


def legs(W, side, hip, goal, sole):
    """Two bones from hip to ankle; a leg gives a little where it is too short."""
    to = goal - hip
    d = max(np.linalg.norm(to), 1e-6)
    k = float(np.clip(d / ((THIGH + SHIN) * 0.995), 1, 1.6))
    a, b = THIGH * k, SHIN * k
    reach = np.clip(d, abs(a - b) + 0.01, (a + b) * 0.9995)
    way = to / d
    far = (a * a + reach * reach - b * b) / (2 * reach)
    behind = np.cross(way, np.cross(W["hips"][:3, 1], way))
    behind = behind / max(np.linalg.norm(behind), 1e-6)
    knee = hip + way * far + behind * math.sqrt(max(0, a * a - far * far))
    end = hip + way * reach
    for n, at, d in (("up", hip, knee - hip), ("low", knee, end - knee)):
        y = d / np.linalg.norm(d)
        x = W["hips"][:3, 0] - y * (W["hips"][:3, 0] @ y)
        x = x / np.linalg.norm(x)
        W[n + side] = frame(np.stack([x, y * k, np.cross(x, y)], axis=1), at)
    W["foot" + side] = frame(sole, end)


# ---------------------------------------------------------------- moves


FLOOR = (ANKLE[0], ANKLE[1], 0)
DEFAULT = dict(tip=0, lean=0, twist=0, lift=0, back=0, hips=(0, 0, 0), chest=(0, 0, 0), head=(0, 0, 0), arms=(12, 0), left=(12, 0), right=(12, 0),
               jaw=0, tail=0, feet=(FLOOR, FLOOR), breath=0, shut=0)
mix = functools.partial(figure.mix, rest=DEFAULT)
TRAIL = ("body", 0.03, 0.02, 62)  # feet stretched out behind

SAT = dict(lift=-0.075, tip=-7, head=(6, 0, 0), arms=(20, 6), feet=((-0.150, 0.080, -52), (-0.150, 0.080, -52)))
PRONE = dict(tip=86, lift=BELLY - MIDDLE, head=(-88, 0, 0), arms=(34, -8), feet=(TRAIL, TRAIL))
ASLEEP = {**PRONE, "head": (-76, 0, 10), "arms": (30, -4), "shut": 1.0}
TUCKED = dict(lift=-0.06, chest=(16, 0, 0), head=(34, 0, 0), arms=(6, 34), feet=(("body", -0.09, 0.115, -30), ("body", -0.09, 0.115, -30)), shut=1.0)


def rolled(k):
    """Asleep on its belly, k = 0, its side, 1, or its back, 2."""
    high = keys(k, (0, BELLY), (0.5, SIDE + 0.02), (1, SIDE), (1.5, SIDE + 0.01), (2, BACK))
    legs = keys(k, (0, (0.03, 0.02, 62)), (1, (-0.03, 0.02, 20)), (2, (-0.03, 0.03, 0)))
    return dict(tip=86, twist=-90 * k, lift=high - MIDDLE, head=keys(k, (0, (-76, 0, 10)), (1, (4, 0, 0)), (2, (34, 0, 0))), shut=1.0,
                left=keys(k, (0, (30, -4)), (1, (34, 42)), (2, (72, 10))), right=keys(k, (0, (30, -4)), (1, (16, 60)), (2, (72, 10))),
                feet=(("body", *legs), ("body", *legs)))


def paddle(u, high=0.05):
    return tuple(("body", 0.03 + high * wave(u, 1, o), 0.02, 62 + 14 * wave(u, 1, o + 0.2)) for o in (0, 0.5))


def stand(u):
    return dict(breath=0.012 * swell(u), arms=(12 + 2 * swell(u), 0), head=(-0.8 * swell(u), 0, 0))


def sit(u):
    return {**SAT, "breath": 0.016 * swell(u), "arms": (20 + 3 * swell(u), 6)}


def peck(u, side):
    """Bows from the ankles and hits the spot with its beak, flippers thrown back."""
    k = keys(u, (0, 0.0), (0.18, -0.22), (0.42, 1.0), (0.55, 0.93), (1, 0.0))
    return dict(about=0.05, tip=41 * k, lift=0.05 * max(0, k), head=(27 * k, side * 9 * k, side * 5 * k), jaw=16 * keys(u, (0, 0), (0.25, 1), (0.42, 0)),
                arms=(12 + 46 * abs(k), -26 * k), tail=20 * k)


def stomp(u):
    """Both feet at once, flippers up."""
    high = keys(u, (0, 0.0), (0.2, 0.0), (0.38, 0.17), (0.54, 0.0), (1, 0.0))
    low = keys(u, (0, 0.0), (0.2, 0.06), (0.36, 0.0), (0.54, 0.0), (0.66, 0.065), (0.85, 0.0))
    foot = (ANKLE[0] - 0.7 * high, ANKLE[1] + 0.9 * high, -90 * high)
    out = keys(u, (0, 12), (0.18, 20), (0.36, 118), (0.6, 40), (1, 12))
    return dict(about=0.05, lift=high - low, tip=keys(u, (0, 0), (0.3, -8), (0.58, 12), (1, 0)), arms=(out, 0), feet=(foot, foot), head=(keys(u, (0, 0), (0.3, -8), (0.6, 14), (1, 0)), 0, 0),
                jaw=14 * keys(u, (0, 0), (0.35, 1), (0.6, 0)))


def groom(u):
    """Lifts a flipper and works through the down under it with its beak."""
    k = keys(u, (0, 0.0), (0.2, 1.0), (0.82, 1.0), (1, 0.0))
    nibble = k * wave(u, 9)
    return mix(sit(u), {**SAT, "lean": -3, "head": (22 + 5 * nibble, 0, 74 + 4 * wave(u, 3)), "chest": (0, 0, 14), "left": (74 + 4 * nibble, 12), "right": (18, 0),
                        "jaw": 9 + 9 * nibble, "shut": 1.0}, k)


def hide(u):
    """Sits with its head down and both flippers in front of its eyes; now and then a shiver."""
    s = twitch(u, 0.3) * wave(u, 24) + twitch(u, 0.82) * wave(u, 24)
    return {**SAT, "breath": 0.02 * swell(u), "chest": (10, 0, 0), "head": (20 + 1.5 * swell(u), 0, 5 * s), "cover": 1.0, "tail": 14 * s, "shut": 1.0}


def reach_up(u):
    """On tiptoe, flippers up and back; then a shiver from the head down to the tail."""
    k = keys(u, (0, 0.0), (0.12, -0.25), (0.38, 1.0), (0.58, 1.0), (0.74, 0.0))
    s = keys(u, (0.7, 0.0), (0.78, 1.0), (0.88, 1.0), (1, 0.0)) * wave(u, 13) if u > 0.7 else 0
    foot = (ANKLE[0], ANKLE[1] + 0.03 * max(0, k), 26 * max(0, k))
    return dict(about=0.05, tip=-6 * k, lift=0.075 * k, chest=(-5 * k, 0, 0), head=(-24 * k, 0, 12 * s), hips=(0, 5 * s, 0), arms=(12 + 104 * max(0, k) + 14 * abs(s), -22 * k),
                jaw=17 * max(0, k), shut=max(0, k), feet=(foot, foot), tail=24 * s)


def peep(u):
    """Two calls with the beak up, flippers beating time."""
    k = keys(u, (0, 0.0), (0.2, 1.0), (0.36, 0.55), (0.52, 1.0), (0.75, 0.9), (1, 0.0))
    call = max(keys(u, (0, 0.0), (0.2, 1.0), (0.36, 0.1), (1, 0.0)), keys(u, (0.36, 0.0), (0.52, 1.0), (0.72, 0.9), (0.9, 0.0)))
    return dict(about=0.05, tip=-5 * k, lift=0.012 * k, head=(-23 * k, 0, 0), jaw=27 * call, arms=(12 + 38 * k + 14 * call * wave(u, 6), 0), tail=-14 * k)


def twirl(u):
    """Once round on pattering feet, flippers out."""
    k = keys(u, (0, 0.0), (0.12, 1.0), (0.86, 1.0), (1, 0.0))
    step = lambda o: (ANKLE[0], ANKLE[1] + 0.055 * k * max(0, wave(u, 5, o)), 0)
    return dict(about=0.05, lean=8 * k * wave(u, 5), lift=0.012 * k * abs(wave(u, 5)), arms=(12 + 58 * k + 10 * k * wave(u, 10), 0), head=(-10 * k, -7 * k * wave(u, 5), 0), shut=k, feet=(step(0.0), step(0.5)))


def topple(u):
    """Reels round and round, goes over on its back, lies there kicking, and scrambles up."""
    reel = keys(u, (0, 0.0), (0.1, 1.0), (0.5, 1.0), (0.58, 0.0))
    down = keys(u, (0.5, 0.0), (0.62, 1.06), (0.67, 0.98), (0.72, 1.0), (0.86, 1.0), (1, 0.0)) if u > 0.5 else 0
    step = lambda o: (ANKLE[0], ANKLE[1] + 0.05 * reel * max(0, wave(u, 9, o)), 0)
    up = dict(lean=9 * reel * wave(u, 4.5), tip=6 * reel * wave(u, 3.2), head=(4 * reel * wave(u, 4.5, 0.2), -10 * reel * wave(u, 4.5, 0.1), 0), arms=(12 + 60 * reel, 0), left=(12 + 60 * reel + 14 * reel * wave(u, 7), 0),
              right=(12 + 60 * reel - 14 * reel * wave(u, 7), 0), feet=(step(0.0), step(0.5)))
    if not down:
        return up
    kick = lambda o: ("body", -0.02 + 0.03 * wave(u, 8, o), 0.03, 8 * wave(u, 8, o))
    lying = dict(tip=-86, lift=BACK - MIDDLE, head=(16, 7 * wave(u, 5), 0), arms=(76, 0), left=(76 + 6 * wave(u, 5), 0), right=(76 - 6 * wave(u, 5), 0), feet=(kick(0), kick(0.5)))
    # Its feet leave the floor as it goes over, and find it again at the end.
    on = ("body", ANKLE[0], ANKLE[1], 0)
    out = mix({**up, "feet": (on, on)}, lying, down)
    out["lift"] = out["lift"] + 0.05 * math.sin(math.pi * min(1, abs(down)))
    return out


MOVES = {  # seconds, samples, whether it goes round, and the pose at 0..1
    "drag": (None, 24, True, lambda u: {**PRONE, "back": 0.24, "head": (-86 + 2 * wave(u, 2), 0, 4 * wave(u)), "arms": (52 + 5 * wave(u, 2), -10), "twist": 5 * wave(u), "feet": paddle(u)}),
    "ball": (None, 36, True, lambda u: {**TUCKED, "tip": 360 * u}),
    "stand": (2.5, 20, True, stand),
    "sit": (3.0, 24, True, sit),
    "sleep": (3.2, 16, True, lambda u: {**ASLEEP, "breath": 0.022 * swell(u), "lift": BELLY - MIDDLE + 0.006 * swell(u)}),
    "pawR": (0.40, 20, False, lambda u: peck(u, -1)),
    "pawL": (0.40, 20, False, lambda u: peck(u, 1)),
    "paws": (0.52, 24, False, stomp),
    "settle": (0.45, 12, False, lambda u: mix(dict(DEFAULT), SAT, keys(u, (0, 0.0), (0.6, 1.12), (1, 1.0)))),
    "groom": (2.2, 60, False, groom),
    "lie": (1.0, 26, False, lambda u: mix({**DEFAULT, "feet": (("body", *FLOOR), ("body", *FLOOR))}, ASLEEP, keys(u, (0, 0.0), (0.18, -0.06), (0.55, 1.05), (0.7, 0.98), (1, 1.0)))),
    "toSide": (1.6, 36, False, lambda u: rolled(ease(u))),
    "side": (3.6, 16, True, lambda u: {**rolled(1), "breath": 0.022 * swell(u)}),
    "toBelly": (1.6, 36, False, lambda u: rolled(1 + ease(u))),
    "belly": (4.0, 30, True, lambda u: {**rolled(2), "breath": 0.024 * swell(u), "left": (72 + 4 * wave(u), 10), "right": (72 - 4 * wave(u), 10)}),
    "stretch": (2.0, 60, False, reach_up),
    "meow": (1.1, 32, False, peep),
    "purr": (2.0, 60, False, twirl),
    "fall": (3.1, 78, False, topple),
    "hide": (3.0, 48, True, hide),
    "curl": (0.29, 14, False, lambda u: mix({**DEFAULT, "feet": (("body", *FLOOR), ("body", *FLOOR))}, TUCKED, ease(u))),
}
TURNS = {"purr": lambda u: -360 * keys(u, (0.08, 0.0), (0.9, 1.0)),
         "fall": lambda u: -720 * keys(u, (0.02, 0.0), (0.56, 1.0)) - 50 * keys(u, (0.5, 0.0), (0.62, 1.0), (0.86, 1.0), (1, 0.0))}


# ---------------------------------------------------------------- body


def body(p):
    d = smin(ell(p, (0, 0.015, 0.405), (0.350, 0.325, 0.325)), ell(p, (0, 0.0, 0.60), (0.290, 0.265, 0.24)), 0.12)
    d = smin(d, ell(p, (0, -0.005, 0.905), (0.325, 0.300, 0.300)), 0.10)
    d = smin(d, rod(p, (0, 0.27, 0.215), (0, 0.44, 0.135), 0.085, 0.018), 0.05)  # tail
    for s in (1, -1):  # tuft
        d = smin(d, sculpt.chain(p, [(s * 0.010, -0.01, 1.17), (s * 0.028, 0.02, 1.245), (s * 0.050, 0.075, 1.285)], [0.036, 0.026, 0.008]), 0.022)
    return d


def flipper(s):
    q = lambda p: p * A(s, 1, 1)

    def f(p):  # flat from side to side: as thin as 0.42 of its breadth
        slim = A(1 / 0.42, 1, 1)
        pts = [(0.318, 0.0, 0.655), (0.392, 0.010, 0.51), (0.435, 0.030, 0.36), (0.450, 0.050, 0.275)]
        return 0.6 * sculpt.chain(q(p) * slim, [A(*v) * slim for v in pts], [0.070, 0.100, 0.076, 0.030])
    return f


def beak(p, up):
    high = 0.040 if up else 0.026
    d = ell(p, (0, -0.300, 0.792), (0.088, 0.135, high))
    return np.maximum(d, (0.790 - p[..., 2]) if up else (p[..., 2] - 0.790))


def foot(s):
    def f(p):
        q = p - A(s * LEG_X, 0, 0)
        d = rod(q, (0, 0.0, 0.060), (0, -0.01, 0.050), 0.052, 0.050)
        for k in (-1, 0, 1):
            d = smin(d, rod(q, (k * 0.012, 0.0, 0.040), (s * 0.012 + k * 0.080, -0.190 + abs(k) * 0.030, 0.030), 0.040, 0.026), 0.030)
        web = np.maximum(ell(q, (s * 0.008, -0.085, 0.024), (0.092, 0.105, 0.022)), 0.004 - p[..., 2])
        return np.maximum(smin(d, web, 0.012), 0.003 - p[..., 2])
    return f


def shank(s):
    return lambda p: rod(p, (s * LEG_X, 0.01, 0.060), (s * LEG_X, 0.01, 0.235), 0.044, 0.050)


def mesh():
    """Positions, triangles, weights, colours and the number of the area for all the parts together."""
    parts = []

    def add(field, voxel, colour, area, weights):
        pos, tris = Solid(field).net(voxel)
        parts.append((pos, tris, weights(pos), colour, area))

    def of_body(p):
        tail = np.clip((p[:, 1] - 0.29) / 0.08, 0, 1) * (p[:, 2] < 0.32)
        tuft = np.clip((p[:, 2] - 1.19) / 0.05, 0, 1)
        out = {b: v * (1 - tail) * (1 - tuft) for b, v in hats(p[:, 2], [(0.32, "hips"), (0.55, "chest"), (0.66, "chest#"), (0.84, "head")]).items()}
        return {**out, "tail": tail, "tuftL": tuft * (p[:, 0] >= 0), "tuftR": tuft * (p[:, 0] < 0)}

    solid = lambda b: lambda p: {b: np.ones(len(p))}
    add(body, 0.026, DARK, 0, of_body)
    for side, s in (("L", 1), ("R", -1)):
        add(flipper(s), 0.021, DARK, 3, lambda p, side=side: hats(-p[:, 2], [(-0.54, "arm" + side), (-0.42, "tip" + side)]))
        add(foot(s), 0.015, ORANGE, 2, solid("foot" + side))
        add(shank(s), 0.018, ORANGE, 2, lambda p, side=side: hats(p[:, 2], [(0.06, "foot" + side), (0.10, "low" + side), (0.17, "low" + side + "#"), (0.21, "up" + side)]))
    add(lambda p: beak(p, True), 0.011, ORANGE, 1, solid("muzzle"))
    add(lambda p: beak(p, False), 0.011, "#e58a2c", 2, solid("jaw"))
    return parts


if __name__ == "__main__":
    n = SKELETON.names.index
    write(
        ROOT / "models" / "penguin.json", SKELETON, mesh(), SKELETON.record(pose, MOVES, TURNS, stride=0.9, round=round(math.tau * 0.36, 3)), ["lidL", "lidR"], pose(shut=1),
        name="penguin", title="Penguin", author="Cursor Sprite", license="See README.md", head=n("head"),
        rig=dict(root=n("root"), hips=n("hips"), chest=n("chest"), head=n("head"), jaw=n("jaw"), muzzle=n("muzzle"), eyes=[n("eyeL"), n("eyeR")], ears=[n("tuftL"), n("tuftR")],
                 tail=[n("tail")], legs={"H" + s: [n("up" + s), n("low" + s), n("foot" + s)] for s in "LR"}, arms={s: [n("arm" + s), n("tip" + s)] for s in "LR"}),
        pivot=0.0, reach=0.5, top=[0, 0, 0.50], mouthpos=[0, -0.42, 0.79],
        ink=sculpt.INK,
        look=dict(
            axis=0.0, round=0.32, eye=[0.150, 0.905], eyeSize=[0.058, 0.066], mouth=0.79, capMiddle=0.9, muzzle="none", sly=0, iris=[0.16, 0.13, 0.17],
            mark=sculpt.rgb(DARK), fur=sculpt.rgb(WHITE), tongue=sculpt.rgb(BLUSH),
            patches=[
                patch(WHITE, [0, -0.32, 0.38], [0.280, 0.34, 0.340]),
                patch(WHITE, [0.140, -0.27, 0.895], [0.175, 0.25, 0.190]), patch(WHITE, [0, -0.30, 0.80], [0.215, 0.24, 0.150]),
                patch(BLUSH, [0.232, -0.235, 0.795], [0.052, 0.12, 0.034]),
            ]),
    )
