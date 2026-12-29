"""Build models/slime.json, a drop of jelly without legs.

uv run models/slime.py

Needs numpy only. src/3d/pack.mjs puts the result into dist/cursor-sprite.js. It is one body on a short chain of
bones, so it can bend, and its root is stretched and squashed: wider when it is flat, as its volume stays
the same. How it hops along is not here; that the engine works out live.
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
from figure import Skeleton, Solid, ease, frame, keys, swell, turn, twitch, wave, write  # noqa: E402
from sculpt import A, ell, hats, smin  # noqa: E402

JELLY = "#74cf5c"
MIDDLE = 0.34  # height of the point it turns about when it rolls

BONES = [  # name, parent, where it turns
    ("root", None, (0, 0, 0)), ("hips", "root", (0, 0, 0.04)), ("chest", "hips", (0, 0, 0.16)), ("head", "chest", (0, 0, 0.27)), ("tip", "head", (0, 0, 0.44)),
    # It has no face, but every rig names a jaw, eyes and lids. Nothing hangs on these.
    ("jaw", "head", (0, -0.40, 0.30)), ("eyeL", "head", (0.15, -0.38, 0.41)), ("eyeR", "head", (-0.15, -0.38, 0.41)), ("lidL", "head", (0.15, -0.38, 0.49)), ("lidR", "head", (-0.15, -0.38, 0.49)),
]
SKELETON = Skeleton(BONES)

# ---------------------------------------------------------------- moves


def pose(tall=1.0, tip=0.0, about=0.0, lift=0.0, back=0.0, aside=0.0, bend=(0, 0), twist=0.0, head=(0, 0, 0), top=(0, 0), shut=0.0):
    """
    World matrices of every bone. It is made `tall` times as high, tipped forward about a point `about` high, and moved.
    `bend` is spread along the body, forward and to the side; `top` is the same for its uppermost part.
    """
    W = {}
    c, r = A(0, 0, about), turn(tip)
    W["root"] = frame(r @ np.diag([tall ** -0.5, tall ** -0.5, tall]), c - r @ c + A(aside, back, lift))
    b = [v / 3 for v in bend]
    local = {"hips": turn(*b, twist / 3), "chest": turn(*b, twist / 3), "head": turn(b[0] + head[0], b[1] + head[1], twist / 3 + head[2]), "tip": turn(0.35 * top[0], 0.35 * top[1])}
    SKELETON.hang(W, local, shut)
    return W


DEFAULT = dict(tall=1.0, tip=0, lift=0, back=0, aside=0, bend=(0, 0), twist=0, head=(0, 0, 0), top=(0, 0))
mix = functools.partial(figure.mix, rest=DEFAULT)
SAT = dict(tall=0.86, head=(-3, 0, 0))
DOZE, FLAT, PUDDLE = dict(tall=0.70, head=(-6, 0, 0)), dict(tall=0.55, head=(-9, 0, 5), top=(26, 20)), dict(tall=0.42, head=(-12, 0, 0), top=(40, -34))


def nudge(u, side):
    """Draws itself up and throws its whole weight on the spot."""
    k = keys(u, (0, 0.0), (0.2, -0.3), (0.42, 1.0), (0.56, 0.92), (1, 0.0))
    return dict(tall=keys(u, (0, 1.0), (0.18, 0.78), (0.34, 1.34), (0.46, 0.92), (0.6, 0.9), (1, 1.0)), tip=16 * k, back=-0.10 * k, bend=(26 * k, side * 10 * k), top=(-40 * k, 0), head=(0, 0, side * 6 * k))


def splat(u):
    """Straight up, and down as flat as it gets."""
    high = keys(u, (0, 0.0), (0.16, 0.0), (0.36, 0.42), (0.52, 0.0), (1, 0.0)) if u < 0.52 else 0
    tall = keys(u, (0, 1.0), (0.14, 0.62), (0.26, 1.32), (0.38, 1.0), (0.50, 1.2), (0.56, 0.46), (0.70, 1.22), (0.82, 0.90), (0.92, 1.04), (1, 1.0))
    return dict(tall=tall, lift=high, top=(keys(u, (0, 0), (0.3, 30), (0.52, -45), (0.7, 20), (1, 0)), 0))


def sway(u):
    """Rocks from side to side to a tune of its own."""
    k = keys(u, (0, 0.0), (0.14, 1.0), (0.86, 1.0), (1, 0.0))
    s = wave(u, 3)
    return mix(sit(u), {**SAT, "tall": 0.93 + 0.07 * wave(u, 6), "bend": (0, 26 * s), "aside": 0.03 * s, "head": (-3, 0, 6 * s), "top": (0, 34 * wave(u, 3, -0.12))}, k)


def draw_out(u):
    """Pulls itself up as long as it will go, and snaps back."""
    tall = keys(u, (0, 1.0), (0.12, 0.74), (0.44, 1.62), (0.60, 1.66), (0.68, 0.64), (0.75, 1.24), (0.82, 0.86), (0.89, 1.08), (1, 1.0))
    k = keys(u, (0.12, 0.0), (0.44, 1.0), (0.60, 1.0), (0.66, 0.0))
    return dict(tall=tall, bend=(0, 7 * k * wave(u, 5)), top=(-20 * k, 0))


def call(u):
    """Two bubbling calls."""
    k = max(keys(u, (0, 0.0), (0.2, 1.0), (0.38, 0.0), (1, 0.0)), keys(u, (0.4, 0.0), (0.56, 1.0), (0.76, 0.8), (0.94, 0.0)))
    return dict(tall=1 + 0.17 * k - 0.05 * math.sin(math.pi * u), bend=(-10 * k, 0), head=(-6 * k, 0, 0), top=(-22 * k + 8 * wave(u, 4), 0))


def hide(u):
    """Drawn together in a lump with its top bent down in front; now and then it quivers."""
    s = (twitch(u, 0.3, 0.09) + twitch(u, 0.8, 0.09)) * wave(u, 16)
    return dict(tall=0.66 + 0.03 * swell(u) + 0.03 * s, bend=(34, 5 * s), head=(12, 0, 0), top=(60, 14 * s))


def dance(u):
    """Bounces once round on the spot."""
    k = keys(u, (0, 0.0), (0.08, 1.0), (0.9, 1.0), (1, 0.0))
    hop = abs(math.sin(math.tau * 2 * u))
    return dict(lift=0.17 * k * hop, tall=1 + k * (0.36 * hop - 0.20), bend=(0, 10 * k * wave(u, 2)), top=(26 * k * wave(u, 4), 0))


def melt(u):
    """Winds itself up, runs out into a puddle, and comes back together."""
    reel = keys(u, (0, 0.0), (0.1, 1.0), (0.48, 1.0), (0.6, 0.0))
    tall = keys(u, (0, 1.0), (0.12, 1.12), (0.44, 1.2), (0.60, 0.33), (0.66, 0.42), (0.72, 0.36), (0.84, 0.38), (0.90, 1.24), (0.95, 0.90), (1, 1.0))
    down = keys(u, (0.48, 0.0), (0.6, 1.0), (0.84, 1.0), (0.9, 0.0))
    return dict(tall=tall, bend=(12 * reel * wave(u, 4, 0.25), 20 * reel * wave(u, 4)), twist=-50 * reel, head=(-16 * down, 0, 0), top=(30 * reel * wave(u, 6) + 45 * down, 40 * reel * wave(u, 6, 0.2) - 30 * down))


stand = lambda u: dict(tall=1 + 0.022 * wave(u), top=(4 * wave(u, 1, -0.15), 0))
sit = lambda u: {**SAT, "tall": 0.86 + 0.022 * wave(u), "top": (5 * wave(u, 1, -0.15), 0)}
asleep = lambda how, deep: lambda u: {**how, "tall": how["tall"] + deep * swell(u)}

MOVES = {  # seconds, samples, whether it goes round, and the pose at 0..1
    "drag": (None, 24, True, lambda u: dict(tall=1.32 + 0.05 * wave(u, 2), tip=58, back=0.42, lift=0.10, bend=(-10 + 5 * wave(u, 2), 9 * wave(u)), head=(-26, 0, 0), top=(-34, 22 * wave(u, 1, -0.15)))),
    "ball": (None, 36, True, lambda u: dict(tall=0.92, tip=360 * u, about=MIDDLE, lift=0.03, top=(50, 0))),
    "stand": (2.5, 20, True, stand),
    "sit": (3.0, 24, True, sit),
    "sleep": (3.2, 20, True, asleep(DOZE, 0.05)),
    "pawR": (0.42, 22, False, lambda u: nudge(u, -1)),
    "pawL": (0.42, 22, False, lambda u: nudge(u, 1)),
    "paws": (0.62, 34, False, splat),
    "settle": (0.55, 16, False, lambda u: {**mix({}, SAT, ease(u * 2)), "tall": keys(u, (0, 1.0), (0.35, 0.72), (0.62, 0.95), (0.82, 0.83), (1, 0.86))}),
    "groom": (2.4, 60, False, sway),
    "lie": (0.9, 24, False, lambda u: {**mix({}, DOZE, ease(u * 1.6)), "tall": keys(u, (0, 1.0), (0.5, 0.62), (0.72, 0.76), (0.88, 0.68), (1, 0.70))}),
    "toSide": (1.8, 26, False, lambda u: mix(DOZE, FLAT, ease(u))),
    "side": (3.6, 20, True, asleep(FLAT, 0.045)),
    "toBelly": (1.8, 26, False, lambda u: mix(FLAT, PUDDLE, ease(u))),
    "belly": (4.0, 24, True, asleep(PUDDLE, 0.04)),
    "stretch": (1.9, 56, False, draw_out),
    "meow": (1.1, 32, False, call),
    "purr": (2.0, 60, False, dance),
    "fall": (3.1, 84, False, melt),
    "hide": (3.0, 60, True, hide),
    "curl": (0.26, 10, False, lambda u: {**mix({}, dict(tall=0.92, lift=0.03, top=(50, 0)), ease(u)), "tall": keys(u, (0, 1.0), (0.45, 0.7), (1, 0.92))}),
}
TURNS = {"purr": lambda u: -360 * keys(u, (0.08, 0.0), (0.9, 1.0)), "fall": lambda u: -720 * keys(u, (0.02, 0.0), (0.56, 1.0))}

# ---------------------------------------------------------------- body


def body(p):
    d = smin(ell(p, (0, 0, 0.300), (0.440, 0.430, 0.405)), ell(p, (0, 0, 0.170), (0.485, 0.470, 0.200)), 0.16)
    return -smin(-d, p[..., 2] - 0.004, 0.10)  # it stands flat, on a rounded edge


def mesh():
    pos, tris = Solid(body).net(0.026)
    return [(pos, tris, hats(pos[:, 2], [(0.0, "hips"), (0.17, "chest"), (0.40, "head"), (0.64, "tip")]), JELLY, 0)]


if __name__ == "__main__":
    n = SKELETON.names.index
    write(
        ROOT / "models" / "slime.json", SKELETON, mesh(), SKELETON.record(pose, MOVES, TURNS, stride=0.8, round=round(math.tau * 0.36, 3)), ["lidL", "lidR"], pose(shut=1),
        name="slime", title="Slime", author="Cursor Sprite", license="See README.md", head=n("head"),
        rig=dict(root=n("root"), hips=n("hips"), chest=n("chest"), head=n("head"), jaw=n("jaw"), muzzle=n("jaw"), eyes=[n("eyeL"), n("eyeR")], ears=[], tail=[n("tip")], legs={}),
        pivot=0.0, reach=0.56, top=[0, 0, 0.42], mouthpos=[0, -0.42, 0.300],
        ink=sculpt.rgb("#1f5a2c"),
        look=dict(
            face=False, axis=0.0, capMiddle=0.5, mark=sculpt.rgb(JELLY), fur=sculpt.rgb(JELLY),
            jelly=dict(clear=0.45, base=0.36, bubbles=[[0.16, 0.10, 0.36, 0.050], [-0.20, -0.06, 0.24, 0.036], [0.02, -0.20, 0.46, 0.028], [-0.06, 0.22, 0.44, 0.040], [0.24, -0.12, 0.18, 0.022]]),
        ),
    )
