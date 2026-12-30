"""Build models/mermaid.json: one of the two little ones that follow the siren, an egg with a red tuft and a fish's tail.

uv run models/mermaid.py, then models/siren.py, which takes it along

Needs numpy only. It has no neck and no legs: it bobs along on its belly, swims when it is fast, and dances the
steps of models/siren.py at the same time. Its eyes are two dots, its mouth is always open.
"""
# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy"]
# ///
import functools
import math

import numpy as np

import siren  # which also finds src/3d
from siren import BLACK, DANCE, FRONTED, INK, PINK, RED, ROOT, TURNS, WHITE, danced

import figure
import sculpt
from figure import Parts, Skeleton, Solid, cut, ease, frame, keys, normal, smooth, swell, turn, twitch, wave, with_bone, write
from sculpt import SIGHT, UP, A, cast, curve, ell, rod, smin, unit

SIZE = 0.6  # everything below is drawn larger than it comes out
PEN = siren.PEN / SIZE  # but not the ink
SPINE = [(0, 0.02, 0.15), (0, 0.17, 0.115), (0, 0.255, 0.155), (0, 0.29, 0.225)]
FLUKE = A(0, 0.302, 0.285)
SHOULDER, WRIST = A(0.205, -0.02, 0.290), A(0.285, -0.04, 0.310)
FACE, HIGH = A(0, 0, 0.395), 0.030  # where the eyes are, and how far up the picture from there the tuft ends
def egg(p):
    return smin(ell(p, (0, 0, 0.375), (0.252, 0.238, 0.235)), ell(p, (0, 0.01, 0.195), (0.212, 0.205, 0.190)), 0.10)


def seen(x, v, lift=0.0):
    """The place that shows x to the side of the middle of the eyes and v above it, lifted towards the camera."""
    x, v = np.broadcast_arrays(np.asarray(x, dtype=float), v)
    return cast(egg, FACE + x[..., None] * A(1, 0, 0) + v[..., None] * UP - 1.0 * SIGHT, SIGHT) - lift * SIGHT


MOUTH = seen(0, -0.082)  # its middle
TAIL = ["tail1", "tail2", "tail3"]
BONES = [
    ("root", None, (0, 0, 0)), ("hips", "root", (0, 0.03, 0.12)), ("chest", "hips", (0, 0.01, 0.23)), ("head", "chest", (0, 0, 0.32)), ("jaw", "head", MOUTH),
    ("eyeL", "head", (0.045, -0.2, 0.42)), ("eyeR", "head", (-0.045, -0.2, 0.42)), ("lidL", "head", (0.045, -0.2, 0.43)), ("lidR", "head", (-0.045, -0.2, 0.43)),
    ("tail1", "hips", (0, 0.13, 0.12)), ("tail2", "tail1", SPINE[2]), ("tail3", "tail2", SPINE[3]),
    ("armL", "chest", SHOULDER), ("armR", "chest", SHOULDER * A(-1, 1, 1)), ("handL", "armL", WRIST), ("handR", "armR", WRIST * A(-1, 1, 1)),
]
SKELETON = Skeleton(BONES)
ARMS = ("armL", "armR", "handL", "handR")


def paw(p):
    d = rod(p, SHOULDER - A(0.03, 0, 0.005), WRIST, 0.044, 0.049)
    for k in (-1, 0, 1):
        d = smin(d, ell(p, WRIST + A(0.030 - 0.008 * abs(k), -0.004, 0.026 * k), (0.028, 0.032, 0.020)), 0.010)
    return d


def body(p):
    line = curve(SPINE, 25)
    d = smin(egg(p), sculpt.chain(p, list(line), list(np.interp(np.linspace(0, 1, 25), [0, 0.35, 0.7, 1], [0.13, 0.12, 0.068, 0.040]))), 0.05)
    for s in (1, -1):
        t = math.radians(38)
        q = p - (FLUKE + A(s * 0.055, 0, 0.012))
        q = np.stack([s * q[..., 0] * math.cos(t) - q[..., 2] * math.sin(t), q[..., 1], s * q[..., 0] * math.sin(t) + q[..., 2] * math.cos(t)], axis=-1)
        d = smin(d, 0.8 * ell(q, (0, 0, 0), (0.047, 0.028, 0.080)), 0.02)
    return d


def waist(p):
    """How far above the tail a point is; all of the fish behind is below it."""
    return p[:, 2] - 0.250 - 0.06 * p[:, 1] - 0.3 * smooth((p[:, 1] - 0.205) / 0.05)


def tuft(p):
    """How far outside of the tuft a point is, as seen from the front: a tongue of red from the crown down the forehead."""
    x, v = np.abs(p[:, 0]), (p - FACE) @ UP
    front = np.hypot(np.maximum(x - 0.012 - 0.09 * np.maximum(v - 0.09, 0), 0), np.minimum(v - HIGH - 0.075, 0)) - 0.040
    return np.where(p[:, 2] < 0.3, 1.0, np.maximum(front, np.hypot(np.maximum(x - 0.015, 0), np.maximum(p[:, 1] + 0.01, 0)) - 0.050))


def of_body(p):
    s = np.interp(p[:, 1], [0.09, 0.16, 0.225, 0.262, 0.29], [0, 1, 1.4, 2, 2.6]) * smooth((0.42 - p[:, 2]) / 0.05)
    tail, up = np.clip(s, 0, 1), p[:, 2]
    head, hips = smooth((up - 0.24) / 0.14), 1 - smooth((up - 0.10) / 0.14)
    held = {b: w * (1 - tail) for b, w in {"head": head, "hips": hips * (1 - head), "chest": (1 - head) * (1 - hips)}.items()}
    fish = {"tail1": np.clip(2 - s, 0, 1), "tail2": np.clip(1 - np.abs(s - 2), 0, 1), "tail3": np.clip(s - 2, 0, 1)}
    total = sum(fish.values())
    return {**held, **{b: tail * w / total for b, w in fish.items()}}


LID = 0.05


def mesh():
    parts = Parts(INK, PEN)
    pos, tris = Solid(body).net(0.0125)
    red_top, rest = cut(pos, tris, lambda p: tuft(p) + PEN)
    line, rest = cut(*rest, lambda p: tuft(p) - PEN)
    white, rest = cut(*rest, lambda p: -waist(p))
    pink, red = cut(*rest, lambda p: -waist(p) - 0.028)
    for (p, t), colour in ((red_top, RED), (line, INK), (white, WHITE), (pink, PINK), (red, RED)):
        parts.append((p, t, of_body(p), colour, 0))
    way = np.linspace(0, math.tau, 25)
    disc = lambda x, v, rx, rv, lift, colour, bone, area: parts.sheet(seen(x + (t := np.linspace(0, 1, 4)[:, None]) * rx * np.cos(way), v + t * rv * np.sin(way), lift), colour, with_bone(bone), area)
    for n, s in (("L", 1), ("R", -1)):
        disc(s * 0.052, 0, 0.0125, 0.0135, 0.004, BLACK, "eye" + n, 1)
        disc(s * 0.052, 0, 0.024, 0.024, 0.007 - LID, WHITE, "lid" + n, 0)
        x = np.linspace(-0.020, 0.020, 7)
        parts.sheet(np.stack([seen(s * 0.052 + x, 0.006 * (1 - (x / 0.02) ** 2) - 0.004 + k * 0.0045, 0.010 - LID) for k in (-1, 0, 1)]), INK, with_bone("lid" + n))
        flip = A(s, 1, 1)
        parts.solid(lambda p: paw(p * flip), 0.0085, WHITE, lambda p: {"hand" + n: (k := smooth((np.abs(p[:, 0]) - 0.235) / 0.04)), "arm" + n: 1 - k})
        for k in (-1, 1):  # between the toes
            x = np.linspace(0.291, 0.316, 5)
            start = np.stack([x, np.full(5, -0.4), np.full(5, 0.314 + 0.012 * k)], axis=1)
            parts.stroke(cast(paw, start, A(0, 1, 0)) * flip, lambda p: paw(p * flip), with_bone("hand" + n), width=PEN * 0.8)
    disc(0, -0.082, 0.028, 0.043, 0.007, BLACK, "jaw", 1)
    disc(0.002, -0.054, 0.010, 0.0065, 0.010, "#ffffff", "jaw", 1)
    disc(-0.002, -0.112, 0.008, 0.005, 0.010, "#ffffff", "jaw", 1)
    for s in (1, -1):  # two hairs on the crown
        a = np.stack([A(s * 0.020, 0.0, 0.602), A(s * 0.030, 0.0, 0.636), A(s * 0.046, -0.005, 0.664)])
        parts.solid(lambda p: np.minimum(rod(p, a[0], a[1], 0.0070, 0.0065), rod(p, a[1], a[2], 0.0065, 0.0055)), 0.006, INK, with_bone("head"))
    for low, turned, start, end in ((0.195, 0, -100, 100), (0.125, 0.5, -80, 80)):  # scales, laid on the skin
        for k in np.arange(start + 20 * turned * 2, end, 40):
            a = np.radians(np.linspace(k, k + 40, 13))
            z = low - 0.030 * np.sqrt(np.maximum(0, 1 - (2 * (np.degrees(a) - k) / 40 - 1) ** 2)) + 0.10 * -0.2 * np.cos(a)
            begin = np.stack([0.5 * np.sin(a), 0.01 - 0.5 * np.cos(a), z], axis=1)
            parts.stroke(cast(egg, begin, np.stack([-np.sin(a), np.cos(a), 0 * a], axis=1)), egg, of_body, width=PEN * 0.8, ends=1.0)
    return parts


# ---------------------------------------------------------------- moves

GROUND = {}
DEFAULT = dict(tip=0, lean=0, twist=0, about=0.3, lift=0, back=0, hips=(0, 0, 0), chest=(0, 0, 0), head=(0, 0, 0), left=(0, 0), right=(0, 0), curl=(0, 0, 0), sweep=(0, 0, 0), mouth=1.0, tall=1.0, shut=0.0, down=1.0, clear=0.0)
mix = functools.partial(figure.mix, rest=DEFAULT)


def pose(**given):
    """`left` and `right` are the paws: (forward, up). `curl` bends the tail up, `sweep` to its left, `mouth` is how far that is open, and `tall` stretches it."""
    o = {**DEFAULT, **given}
    W, c, r = {}, A(0, 0.02, o["about"]), turn(o["tip"], o["lean"]) @ turn(yaw=o["twist"])
    W["root"] = frame(r, c - r @ c + A(0, o["back"], 0))
    wide = o["tall"] ** -0.5
    local = {n: turn(*o[n]) for n in ("hips", "chest", "head")}
    local["hips"] = local["hips"] @ np.diag([wide, wide, o["tall"]])
    local["jaw"] = np.diag([0.55 + 0.45 * o["mouth"], 1, o["mouth"]])
    for n, s in (("L", 1), ("R", -1)):
        forward, up = o["left" if s > 0 else "right"]
        local["arm" + n] = turn(yaw=-s * 1.1 * forward) @ turn(0, -s * up)
    for i, n in enumerate(TAIL):
        local[n] = turn(o["curl"][i], 0, -o["sweep"][i])
    SKELETON.hang(W, local, without=ARMS)
    for n, s in (("L", 1), ("R", -1)):  # the paws go round the body as they go forward
        go = turn(yaw=-s * 0.72 * (o["left" if s > 0 else "right"][0]))
        at = SKELETON.home["arm" + n][:3, 3]
        W["arm" + n] = W["chest"] @ frame(local["arm" + n], go @ (at * A(1, 1, 0)) + A(0, 0, at[2] - SKELETON.home["chest"][2, 3]))
    SKELETON.hang(W, local)
    for n in "LR" if o["clear"] else "":  # the paws keep out of the body: they are too short to be turned away, so they are moved
        for _ in range(4):
            back = np.linalg.inv(W["chest"])
            v = (back[:3, :3] @ W["hand" + n][:3, 3] + back[:3, 3] + SKELETON.home["chest"][:3, 3])[None]
            off = o["clear"] * max(0.0, 0.046 - egg(v)[0]) * unit(W["chest"][:3, :3] @ normal(egg, v)[0])
            for b in ("arm" + n, "hand" + n):
                W[b] = frame(np.eye(3), off) @ W[b]
    for n in "LR":
        W["lid" + n] = W["lid" + n] @ frame(np.eye(3), -o["shut"] * LID * SIGHT)
    if GROUND:
        SKELETON.ground(W, GROUND, o["lift"], o["down"])
    return W


REST = dict(left=(8, 6), right=(8, 6), sweep=(26, 24, 14))
ASLEEP = dict(tip=12, head=(8, 0, 0), left=(66, -14), right=(66, -14), curl=(-4, -8, -10), sweep=(44, 40, 24), tall=0.90, mouth=0.4, shut=1.0)  # it nods off sitting
ROUND = dict(curl=(40, 40, 20), left=(50, 0), right=(50, 0), shut=1.0)
SWIM = dict(tip=62, lift=0.14, head=(-28, 0, 0), left=(-50, -10), right=(-50, -10), curl=(-20, -26, -20), about=0.25)
ripple = lambda u, size, n=1: tuple(size * (0.6 + 0.3 * i) * wave(u, n, -0.14 * i) for i in range(3))
_step = lambda lean, left, right, **more: {**DEFAULT, "lean": lean, "left": left, "right": right, **more}
STEPS = {  # as in models/siren.py
    "across": _step(3, (60, -10), (88, -8), sweep=(-14, -14, -10)),
    "up": _step(-9, (18, 46), (104, 12), head=(0, -3, 6), sweep=(-30, -24, -16)),
    "beat": _step(-13, (18, 30), (98, 0), head=(4, -3, 6), sweep=(-38, -30, -20)),
    "back": _step(-5, (72, -8), (52, -14), sweep=(-20, -16, -10)),
    "flung": _step(2, (-30, -30), (-30, -30), head=(-4, 0, 0), shut=1.0),
    "open": _step(0, (56, -12), (56, -12), sweep=(-16, -12, -8)),
    "clap": _step(-6, (86, 12), (86, 12), sweep=(-26, -20, -12)),
    "apart": _step(-9, (66, 14), (66, 14), sweep=(-34, -26, -16)),
    "dip": _step(5, (70, -20), (94, -20), hips=(10, 0, 0), tall=0.93, sweep=(-14, -10, -8)),
    "spread": _step(3, (6, 40), (6, 40), head=(-6, 0, 0), sweep=(28, 22, 14), tall=1.04, shut=1.0),
    "hips": _step(10, (46, -24), (46, -24), sweep=(38, 30, 18), shut=1.0),
    "sway": _step(-6, (74, -20), (74, -20), sweep=(-24, -18, -12), shut=1.0),
    "hold": _step(9, (86, 0), (86, 0), sweep=(34, 26, 16), shut=1.0),
}


def stand(u):
    s = swell(3 * u)
    k = siren.opened(u, 0.40, 0.72)
    paw = mix((8, 6), (6, 42 + 10 * wave(u, 9)), k)
    return {**REST, "tall": 1 + 0.018 * s, "left": paw, "right": paw, "sweep": tuple(a + b for a, b in zip(REST["sweep"], ripple(u, 10, 3))), "mouth": 1 - 0.25 * s}


def bob(u):
    s = wave(u, 1)
    return {**REST, "left": (-10, 0), "right": (-10, 0), "lift": 0.07 * max(0, s), "tall": 1 + 0.07 * s, "tip": 8 + 5 * s, "curl": ripple(u, 18), "sweep": ripple(u, 12)}


def swim(u, deep=1.0):
    s = wave(u)
    return {**SWIM, "tip": 62 + 5 * deep * s, "lift": 0.14 + 0.04 * deep * wave(u, 1, 0.3), "curl": tuple(a + b for a, b in zip(SWIM["curl"], ripple(u + 0.4, 34 * deep)))}


def bump(u, side):
    """Bends right down and pats with one paw."""
    k = keys(u, (0, 0.0), (0.18, -0.25), (0.42, 1.0), (0.6, 1.0), (1, 0.0))
    far = {**REST, "tip": 34, "back": -0.16, "hips": (10, 0, side * 16), "left" if side > 0 else "right": (84, -46), "curl": (10, 20, 20)}
    up = keys(u, (0, 0.0), (0.24, 1.0), (0.42, 0.0), (1, 0.0))
    out = mix(REST, far, k)
    n = "left" if side > 0 else "right"
    out[n] = (out[n][0], out[n][1] + 90 * up)
    return out


def flop(u):
    """Up with both paws in the air, and down on its belly."""
    hit = 0.52
    k = keys(u, (0, 0.0), (0.55 * hit, 0.0), (hit, 1.0), (hit + 0.18, 1.0), (1, 0.0))
    up = keys(u, (0, 0.0), (0.2 * hit, -0.1), (0.62 * hit, 1.0), (hit, 0.0), (1, 0.0))
    squash = keys(u, (hit - 0.02, 0.0), (hit + 0.05, 1.0), (hit + 0.22, 0.0), (1, 0.0)) if u > hit - 0.02 else 0
    out = mix(REST, {**REST, "tip": 66, "back": -0.14, "head": (-24, 0, 0), "left": (78, 10), "right": (78, 10), "curl": (16, 24, 20)}, k)
    return {**out, "lift": 0.2 * max(0, up), "left": (out["left"][0], out["left"][1] + 70 * up), "right": (out["right"][0], out["right"][1] + 70 * up), "tall": 1 + 0.07 * up - 0.08 * squash}


def topple(u):
    reel = keys(u, (0, 0.0), (0.1, 1.0), (0.5, 1.0), (0.58, 0.0))
    down = keys(u, (0.5, 0.0), (0.62, 1.0), (0.86, 1.0), (1, 0.0))
    s, c = wave(u, 4.5), wave(u, 4.5, 0.25)
    return mix({**REST, "lean": 12 * reel * s, "tip": 9 * reel * c}, {"tip": -82, "left": (20, 20 + 24 * wave(u, 6)), "right": (20, 20 - 24 * wave(u, 6)), "curl": ripple(u, 20, 5)}, down)


def rolled(k):
    side, back = {**ASLEEP, "tip": 0, "lean": 84, "tall": 1.0}, {**ASLEEP, "tip": -80, "tall": 1.0, "left": (0, -10), "right": (0, -10), "curl": (0, 0, 0)}
    return mix(ASLEEP, side, k) if k <= 1 else mix(side, back, k - 1)


def hide(u):
    s = (twitch(u, 0.3) + twitch(u, 0.82)) * wave(u, 24)
    return {**ASLEEP, "tip": 70, "left": (112, 30), "right": (112, 30), "head": (0, 0, 4 * s), "tall": 1 + 0.02 * swell(u)}


lying = lambda k: lambda u: {**(o := rolled(k)), "tall": o["tall"] + 0.03 * swell(u), "mouth": 0.35 + 0.15 * swell(u)}

MOVES = {
    "drag": (None, 20, True, lambda u: swim(u, 0.8)),
    "ball": (None, 30, True, lambda u: {**ROUND, "tip": 360 * u}),
    "stand": (7.5, 50, True, stand),
    "walk": (None, 20, True, bob),
    "run": (None, 20, True, swim),
    "sleep": (3.2, 14, True, lying(0)),
    "pawR": (0.44, 22, False, lambda u: bump(u, -1)),
    "pawL": (0.44, 22, False, lambda u: bump(u, 1)),
    "paws": (0.62, 30, False, flop),
    "lie": (0.9, 20, False, lambda u: mix(REST, ASLEEP, keys(u, (0, 0.0), (0.7, 1.05), (1, 1.0)))),
    "toSide": (1.4, 24, False, lambda u: rolled(ease(u))),
    "side": (3.6, 14, True, lying(1)),
    "toBelly": (1.4, 24, False, lambda u: rolled(1 + ease(u))),
    "belly": (4.0, 16, True, lying(2)),
    "dance": (DANCE, 124, False, lambda u: danced(u, STEPS, {**DEFAULT, **REST})),
    "purr": (1.8, 36, False, lambda u: {**REST, "lift": 0.10 * keys(u, (0, 0.0), (0.16, 1.0), (0.82, 1.0), (1, 0.0)), "left": (0, 20), "right": (0, 20)} if 0 < u < 1 else REST),
    "fall": (3.1, 70, False, topple),
    "hide": (3.0, 40, True, hide),
    "curl": (0.28, 10, False, lambda u: mix(REST, ROUND, ease(u))),
}

def small(**given):
    """A pose at the size it comes out."""
    W = pose(**given)
    for m in W.values():
        m[:3, 3] *= SIZE
    return W


if __name__ == "__main__":
    n = SKELETON.names.index
    parts = mesh()
    GROUND.update(SKELETON.touch(parts, skip=("lid", "eye")))
    parts = [(p * SIZE, *rest) for p, *rest in parts]
    skeleton = Skeleton([(b, p, SIZE * A(*at)) for b, p, at in BONES])
    clips = skeleton.record(small, MOVES, TURNS, stride=1.6 * SIZE, round=1.7 * SIZE, strides={"walk": 0.7 * SIZE, "run": 2.6 * SIZE}, fronts={"dance": FRONTED})
    write(
        ROOT / "models" / "mermaid.json", skeleton, parts, clips, ["lidL", "lidR"], small(shut=1),
        name="mermaid", title="Mermaid", author="Cursor Sprite", license="Unofficial fan model for personal use; the character belongs to its creator", head=n("head"),
        rig=dict(root=n("root"), hips=n("hips"), chest=n("chest"), head=n("head"), jaw=n("jaw"), muzzle=n("jaw"), eyes=[n("eyeL"), n("eyeR")], ears=[], tail=[n(b) for b in TAIL], legs={}, arms={s: [n("arm" + s), n("hand" + s)] for s in "LR"}, snap=[n("lidL"), n("lidR")]),
        pivot=0.02 * SIZE, reach=0.42 * SIZE, top=[0, -0.02 * SIZE, 0.62 * SIZE], mouthpos=[0, -0.24 * SIZE, 0.33 * SIZE], ink=sculpt.rgb(INK), line=sculpt.rgb(INK), lash=sculpt.rgb(INK),
        style=dict(tempo=1.0, puff=False, moves=["dance", "purr"]), habit="dance", effects=dict(dance=dict(text="♪", colour="#e07a9a", count=2)),
        look=dict(face=False, axis=0, capMiddle=0.6, mark=sculpt.rgb(BLACK), fur=sculpt.rgb(WHITE)),
    )
