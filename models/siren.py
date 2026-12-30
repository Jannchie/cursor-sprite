"""Build models/siren.json: a round white head with a black cap, two paws, and a red fish's tail.

uv run models/siren.py

Needs numpy only. Its two followers come from models/mermaid.py, which is to be run first. It stands upright on the far half of its tail, sits, raises both paws to sing, scoots along on its
belly when it is slow and swims through the air when it is fast, without using its paws, and strikes with its tail.
All of its moves are clips.
The face is made of meshes laid on the head. It was measured on a drawing from the front, in pixels:
m to either side of the nose and n down the picture, as the camera sees it.
"""
# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy"]
# ///
import functools
import json
import math
import pathlib
import sys

import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src" / "3d"))
import figure  # noqa: E402
import sculpt  # noqa: E402
from figure import Parts, Skeleton, Solid, cut, ease, finer, frame, keys, smooth, swell, turn, twitch, wave, with_bone, write  # noqa: E402
from sculpt import SIGHT, UP, A, cast, curve, ell, hats, radius, rod, smin, unit  # noqa: E402

WHITE, BLACK, RED, PINK, INNER, INK = "#f6f5f4", "#1d1312", "#b04954", "#d7868b", "#b24950", "#4f3c34"
PIXEL, EYES, LEVEL = 0.00118, 402, 0.628  # size of a pixel; n of the middle of the eyes, and how far up the picture that is
PEN = 0.0062

# ---------------------------------------------------------------- bones

SPINE = [(0, -0.10, 0.80), (0, -0.07, 0.60), (0, 0.00, 0.40), (0, 0.16, 0.285), (0, 0.32, 0.27), (0, 0.455, 0.30), (0, 0.555, 0.385), (0, 0.60, 0.49), (0, 0.608, 0.59)]
FLUKE = A(*SPINE[-1]) + A(0, 0.015, 0.21)  # its middle, past the end of the tail
SHOULDER, WRIST = A(0.230, -0.10, 0.43), A(0.262, -0.16, 0.165)
HOLE = 0.155  # So far from the middle of an arm the skin goes with the body alone, and is still white: the tail begins below that.
SPREAD = turn(0, -75)  # An arm hangs down where a pose turns it by 0; in the mesh it is spread, so that skin runs from the body onto it.
spread = lambda p: SHOULDER + (p - SHOULDER) @ SPREAD.T
hanging = lambda p: SHOULDER + (p - SHOULDER) @ SPREAD
LINE = curve(SPINE, 129)
ALONG = np.linspace(0, len(SPINE) - 1, len(LINE))
on_line = lambda s: np.stack([np.interp(s, ALONG, LINE[:, i]) for i in range(3)], axis=-1)
TAIL = [f"tail{i}" for i in range(10)]  # two to each joint that a pose names, so that it bends in a curve
TAIL_AT = [4 + 0.5 * i for i in range(8)] + [7.6, 8.0]
BONES = [
    ("root", None, (0, 0, 0)), ("hips", "root", SPINE[3]), ("chest", "hips", SPINE[2]), ("head", "chest", SPINE[1]), ("jaw", "head", (0, -0.42, 0.70)),
    ("eyeL", "head", (0.19, -0.33, 0.84)), ("eyeR", "head", (-0.19, -0.33, 0.84)), ("lidL", "head", (0.19, -0.33, 0.90)), ("lidR", "head", (-0.19, -0.33, 0.90)),
    # The parts of its expressions. No two on one side have the same place: that is how the engine finds the twin of a bone.
    *((n + side, "head", (s * 0.19, -0.33, at)) for n, at in (("doze", 0.91), ("half", 0.92), ("whisk", 0.93), ("swirl", 0.94), ("tear", 0.95)) for side, s in (("L", 1), ("R", -1))), ("drop", "head", (0, -0.33, 0.80)),
    *((n + side, p + side, (s * x, y, z)) for n, p, x, y, z in (("red", "eye", 0.19, -0.33, 0.84), ("spin", "swirl", 0.2124, -0.2680, 0.9500)) for side, s in (("L", 1), ("R", -1))),
    ("earL", "head", (0.22, 0.0, 1.05)), ("earR", "head", (-0.22, 0.0, 1.05)),
    *((n, p, at) for n, p, at in zip(TAIL, ["hips", *TAIL], [tuple(on_line(s)) for s in TAIL_AT])),
    *((n + side, p + side if p == "arm" else p, (s * at[0], *at[1:])) for side, s in (("L", 1), ("R", -1)) for n, p, at in (("arm", "chest", SHOULDER), ("hand", "arm", spread(WRIST)))),
]
SKELETON = Skeleton(BONES)


def place(p):
    """How far along the spine a point is, in joints; between two bends it takes a bit of both."""
    d = np.linalg.norm(p[:, None] - LINE[None], axis=-1)
    d[np.ix_((p[:, 1] < 0.385) & (p[:, 2] > 0.38), ALONG > 4.5)] = 9  # the back does not go with the tail that curls up behind it
    w = np.exp(-(d - d.min(axis=1, keepdims=True)) / 0.02)
    return (w * ALONG).sum(axis=1) / w.sum(axis=1)


HOLD = hats(ALONG, [(1.0, "head"), (1.95, "chest"), (3.0, "hips"), *((s + 0.25, b) for s, b in zip(TAIL_AT, TAIL))])
_bell = np.exp(-0.5 * (np.arange(-24, 25) / 8.0) ** 2)  # rounds off where one bone takes over from another
HOLD = {b: np.convolve(np.pad(w, 24, mode="edge"), _bell / _bell.sum(), mode="valid") for b, w in HOLD.items()}


def by_arm(p):
    """How far along the nearer arm a point is, from the shoulder, and how far from its middle."""
    q = np.column_stack([np.abs(p[:, 0]), p[:, 1:]]) - SHOULDER
    way = unit(spread(WRIST) - SHOULDER)
    along = q @ way
    return along, np.linalg.norm(q - along[:, None] * way, axis=1)


def of_arm(p):
    """How much of a point goes with an arm, and how much of that with the hand."""
    along, wide = by_arm(p)
    return smooth((along + 0.03) / 0.20) * smooth((HOLE - 0.005 - wide) / 0.06), smooth((along - 0.15) / 0.11)


def of_body(p):
    up = smooth((p[:, 2] - 1.03) / 0.10) * smooth((np.abs(p[:, 0]) - 0.08) / 0.10) * (p[:, 1] < 0.4)  # an ear
    s, left = place(p), p[:, 0] > 0
    arm, hand = of_arm(p)
    held = {b: np.interp(s, ALONG, w) * (1 - up) * (1 - arm) for b, w in HOLD.items()}
    for side, here in (("L", left), ("R", ~left)):
        held.update({"ear" + side: up * here, "arm" + side: arm * (1 - hand) * here, "hand" + side: arm * hand * here})
    return held


# ---------------------------------------------------------------- shape


def spot(m, n, y):
    """The point at depth y that shows at m, n."""
    v = (EYES - n) * PIXEL + LEVEL
    return A(m * PIXEL, y, (v - UP[1] * y) / UP[2])


def skull(p):
    return smin(ell(p, (0, -0.10, 0.815), (0.405, 0.365, 0.335)), ell(p, (0, -0.09, 0.70), (0.375, 0.335, 0.235)), 0.10)


THICK = curve([(3, 0.255), (4, 0.240), (5, 0.205), (6, 0.165), (7, 0.118), (8, 0.078)], 31)  # of the tail, along the spine


def body(p):
    d = smin(ell(p, (0, 0.00, 0.385), (0.328, 0.268, 0.235)), ell(p, (0, 0.18, 0.285), (0.312, 0.300, 0.280)), 0.08)
    d = smin(d, sculpt.chain(p, list(on_line(THICK[:, 0])), list(THICK[:, 1])), 0.05)
    for s in (1, -1):  # the fluke: two leaves, thinner than they are broad
        t = math.radians(27)
        q = p - (FLUKE + A(s * 0.112, 0, -0.055))
        q = np.stack([s * q[..., 0] * math.cos(t) - q[..., 2] * math.sin(t), q[..., 1], s * q[..., 0] * math.sin(t) + q[..., 2] * math.cos(t)], axis=-1)
        broad = 0.104 - 0.10 * np.clip(q[..., 2], -0.14, 0.14)  # and narrower at the tip
        d = smin(d, 0.8 * ell(np.stack([q[..., 0] * 0.104 / broad, q[..., 1], q[..., 2]], axis=-1), (0, 0, 0), (0.104, 0.048, 0.138)), 0.045)
    d = smin(d, ell(p, (0, -0.08, 0.53), (0.275, 0.255, 0.24)), 0.08)  # no more than a hint of a neck
    d = smin(d, ell(p, (0, -0.17, 0.50), (0.23, 0.20, 0.23)), 0.08)  # but not in front, where no line shows under the chin
    d = smin(smin(d, skull(p), 0.09), np.minimum(ear(p), ear(p * A(-1, 1, 1))), 0.035)
    return smin(d, np.minimum(paw(hanging(p)), paw(hanging(p * A(-1, 1, 1)))), 0.07)


def paw(p):
    """The left one, hanging from the shoulder with its toes down."""
    a, b = A(*SHOULDER), A(*WRIST)
    d = rod(p, a, b, 0.088, 0.086)
    for k in (-1, 0, 1):
        t = math.radians(k * 48)
        d = smin(d, ell(p, b + A(0.062 * math.sin(t) * 1.05, -0.012, -0.068 * math.cos(t)), (0.036, 0.050, 0.036)), 0.012)
    return d


EAR_AT, LEAN = spot(205, 195, -0.03), (A(0, math.sin(0.26), math.cos(0.26)), A(0, math.cos(0.26), -math.sin(0.26)))
EAR = [(290, 176, 53), (230, 126, 52), (144, 99, 52), (205, 178, 74)]  # of the drawing: middle and radius
IN_EAR = [(258, 165), (252, 153), (240, 144), (228, 144), (226, 131), (215, 121), (202, 121), (193, 126), (187, 115), (172, 109), (157, 116), (151, 133), (152, 151), (164, 166), (188, 183), (215, 199), (238, 196), (254, 182)]


def in_ear(m, n):
    """From the drawing to the plane of the ear: sideways and up."""
    return (m - 205) * PIXEL, (195 - n) * PIXEL / (UP @ LEAN[0])


def ear(p):
    q = p - EAR_AT
    q = np.stack([q[..., 0], q @ LEAN[0], q @ LEAN[1]], axis=-1)
    d = 9.0
    for m, n, r in EAR:
        x, h = in_ear(m, n)
        d = smin(d, ell(q, (x, h, 0), (r * PIXEL, r * PIXEL, 0.062)), 0.008)
    return -smin(-d, q[..., 2] + 0.045, 0.012)  # flat in front, where it is red


# Where the colours meet; each part is below 0 on one side.


CAP = curve([(-36, 420), (0, 430), (36, 420), (60, 393), (69, 352), (77, 310), (98, 264), (135, 240), (185, 232), (235, 238), (275, 254), (315, 290), (350, 334), (400, 410)], 241)  # its edge, from the peak outwards


def cap(p):
    at = np.stack([np.abs(p[:, 0]) / PIXEL, EYES - (p @ UP - LEVEL) / PIXEL], axis=1)
    off = np.linalg.norm(at[:, None] - CAP[None], axis=-1).min(axis=1)
    front = np.where(at[:, 1] < np.interp(at[:, 0], *CAP.T), -off, off) * PIXEL
    # Behind, it ends in a round edge at the nape.
    nape = 0.4 * ((np.abs(p[:, 0] / 0.395) ** 2.7 + np.abs(np.minimum(p[:, 2] - 1.10, 0) / 0.345) ** 2.7) ** (1 / 2.7) - 1)
    return np.where(place(p) < 2.2, front + (nape - front) * smooth((p[:, 1] + 0.10) / 0.34), 1.0)


BELLY = A(0, -0.55, -0.835)  # which way it faces where the tail begins


def waist(p):
    """How far above the tail a point is, along the spine; the tail begins further up on the belly, and lower at the sides, where the line passes clear under the arms."""
    belly = smooth(0.5 + 0.5 * (p - A(0, 0.10, 0.33)) @ BELLY / 0.3)
    along, wide = by_arm(p)
    side = smooth(np.abs(p[:, 0]) / 0.34)
    return 2.40 - 0.55 * belly + 0.32 * side - place(p) + 2 * smooth((along - 0.10) / 0.05) * smooth((0.125 - wide) / 0.02)


def band(p):
    return waist(p) + 0.31


# ---------------------------------------------------------------- meshes


def seen(m, n, lift=0.0, field=None):
    """The place that shows at a point of the drawing, lifted towards the camera."""
    m, n = np.broadcast_arrays(np.asarray(m, dtype=float), n)
    return cast(field or body, (m * PIXEL)[..., None] * A(1, 0, 0) + ((EYES - n) * PIXEL + LEVEL)[..., None] * UP - 1.2 * SIGHT, SIGHT) - lift * SIGHT


# Half of the face: the edge of an eye, what is in it, and the strokes round it.
EYE = [(80, 412), (95, 381), (125, 355), (165, 349), (203, 357), (231, 387), (239, 421), (227, 448), (193, 459), (145, 460), (105, 450), (86, 434)]
RING, PUPIL, MIDST = (150, 407, 48, 60), (148, 414, 25, 37), (160, 407)
EDGE = curve(EYE + EYE[:1], 121)


def eye(p):
    """How far outside of an eye a point is."""
    at = np.stack([np.abs(p[:, 0]) / PIXEL, EYES - (p @ UP - LEVEL) / PIXEL], axis=1)
    a, b, q = EDGE[None, :-1], EDGE[None, 1:], at[:, None]
    off = far(at, np.stack([EDGE[:-1], EDGE[1:]], axis=1))
    level = (a[..., 1] > q[..., 1]) != (b[..., 1] > q[..., 1])
    side = q[..., 0] < a[..., 0] + (q[..., 1] - a[..., 1]) * (b - a)[..., 0] / np.where(level, (b - a)[..., 1], 1)
    inside = (level & side).sum(axis=1) % 2 == 1
    return np.where(p[:, 1] > -0.1, 1.0, np.where(inside, -off, off) * PIXEL)


# The strokes are not alike on both sides of the drawing, where the head leans a little to one side.
STROKES = {
    1: [[(100, 312), (111, 318), (122, 325)], [(122, 492), (147, 483), (177, 493)], [(117, 518), (142, 521), (170, 538)]],
    -1: [[(-110, 310), (-122, 317), (-135, 322)], [(-143, 487), (-175, 473), (-200, 479)], [(-150, 510), (-175, 512), (-198, 524)]],
}
MOUTH = [(0, 470), (3, 487), (15, 495), (30, 492), (40, 480)]
# Sad, traced from the drawing: the rim of each eye, the black of it and its pupil (middle, half axes), then brow and whiskers, the mouth and the tear.
SAD_EYE = {
    1: [(77, 442), (77, 419), (87, 404), (100, 392), (116, 383), (135, 378), (158, 376), (180, 379), (198, 386), (213, 397), (226, 409), (235, 426), (235, 448), (222, 459), (203, 465), (182, 468), (152, 469), (128, 468), (106, 464), (89, 456)],
    -1: [(77, 441), (78, 421), (88, 407), (103, 396), (120, 388), (139, 381), (163, 380), (184, 384), (202, 389), (217, 399), (228, 412), (237, 428), (235, 448), (220, 458), (200, 464), (176, 466), (152, 465), (128, 464), (108, 460), (89, 454)],
}
SAD_STROKES = {
    1: [[(80, 349), (85, 354), (90, 358)], [(172, 491), (184, 488), (196, 492), (208, 496), (223, 507)], [(176, 513), (184, 517), (193, 523), (202, 532), (211, 547)]],
    -1: [[(88, 353), (95, 357), (101, 359)], [(184, 487), (199, 487), (220, 491), (233, 498), (246, 510)], [(182, 514), (195, 518), (211, 525), (221, 535), (230, 545)]],
}
SAD_CAP = [(0, 449), (24, 447), (46, 439), (62, 425), (72, 404), (74, 380), (73, 352), (74, 330)]
SAD_IRIS, SAD_PUPIL = (143, 427, 52, 95), (140, 427, 16.5, 26)
SAD_MOUTH = [(-23, 488), (-16, 493), (-9, 492), (-3, 487), (0, 476), (3, 487), (9, 493), (17, 494), (25, 489)]
TEAR = [(-158, 480), (-157, 492), (-154, 500), (-146, 504), (-138, 501), (-134, 493), (-132, 481)]
COIL = (180, 405, 50)  # the eye when it is dizzy: a disc on its outer side, with a spiral that turns
WAVY = (84, 200, 416, 4.5, 3)  # an eye asleep: from where to where, how low, and how high and how many its waves are
LIP = [(-12, 517), (0, 519), (12, 517)]


def face(parts):
    way = np.linspace(0, math.tau, 41)

    for side, s in (("L", 1), ("R", -1)):
        gaze = lambda p, side=side: {"eye" + side: np.full(len(p), 0.25), "head": np.full(len(p), 0.75)}

        def disc(m, n, r, lift, colour, weights, area, rings=4):
            t = np.linspace(0, 1, rings)[:, None]
            parts.sheet(seen(s * (m + t * r * np.cos(way)), n + t * r * np.sin(way), lift(t) if callable(lift) else lift), colour, weights, area)

        oval = lambda rx, ry: 1 / np.hypot(np.cos(way) / rx, np.sin(way) / ry)
        disc(*RING[:2], np.minimum(oval(*RING[2:]), radius(EDGE, RING[:2], way) - 2), 0.004, BLACK, gaze, 1)
        disc(*PUPIL[:2], oval(*PUPIL[2:]), 0.007, "#ffffff", gaze, 1)
        # Inside the head while the eye is open; its bone brings it forward.
        lid = with_bone("lid" + side)
        shell = lambda up, weights: disc(*MIDST, radius(EDGE, MIDST, way) + 17, lambda t: (up + 0.023 - LID - 0.0165 * t ** 4)[..., None], WHITE, weights, 0, 7)
        shell(0, lid)
        parts.sheet(np.stack([seen(s * (m := np.linspace(92, 230, 13)), 425 + 16 * (1 - ((m - 161) / 69) ** 2) + k * 5.5, 0.027 - LID) for k in (-1, 0, 1)]), INK, lid)
        # Asleep, another comes before it, with a wavy line.
        doze = with_bone("doze" + side)
        shell(0.007, doze)
        m = np.linspace(*WAVY[:2], 49)
        parts.sheet(np.stack([seen(s * m, WAVY[2] - WAVY[3] * np.sin((m - m[0]) / (m[-1] - m[0]) * math.tau * WAVY[4]) + k * 6.5, 0.035 - LID) for k in (-1, 0, 1)]), INK, doze)
        # Red eyes, with a smaller pupil: they lie on the black ring and go where that goes. A quarter of their bone's way is what they move.
        rim = np.minimum(oval(*RING[2:]), radius(EDGE, RING[:2], way) - 2) - 7
        glare = lambda p, side=side: {"red" + side: np.full(len(p), 0.25), "head": np.full(len(p), 0.75)}
        disc(*RING[:2], rim, 0.0085 - LID, RED, glare, 1)
        disc(*PUPIL[:2], oval(18, 30), 0.0105 - LID, BLACK, glare, 1)
        disc(*PUPIL[:2], oval(12, 24), 0.0125 - LID, "#ffffff", glare, 1)

        def ribbon(m, n, wide, lift, weights):
            at = np.stack([m, n], axis=1).astype(float)
            d = unit(np.gradient(at, axis=0))
            parts.sheet(np.stack([seen(s * (m - k * wide * d[:, 1]), n + k * wide * d[:, 0], lift - LID) for k in (-1, 0, 1)]), INK, weights)

        def stroke(line, lift, weights):
            """A line of the pen, round at both ends."""
            wide = PEN / PIXEL * 0.95
            path = curve(line, 201)
            path = np.concatenate([path[:1] + 0.7 * wide * unit(path[:1] - path[4:5]), path, path[-1:] + 0.7 * wide * unit(path[-1:] - path[-5:-4])])  # as measured, the middle of the line stops short of its ends
            run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
            end = wide * (1 - np.cos(np.linspace(0, math.pi / 2, 6)))
            at = np.concatenate([end, np.linspace(end[-1], run[-1] - end[-1], 19)[1:-1], run[-1] - end[::-1]])
            thick = np.sqrt(np.clip(1 - np.clip(1 - np.minimum(at, run[-1] - at) / wide, 0, 1) ** 2, 1e-4, 1))
            ribbon(np.interp(at, run, path[:, 0]), np.interp(at, run, path[:, 1]), wide * thick, lift, weights)

        # Sad: another eye altogether, flat below and cut off above, over the usual one.
        half = with_bone("half" + side)
        rim = curve(SAD_EYE[s] + SAD_EYE[s][:1], 121)
        edge = lambda at: radius(rim, at[:2], way)
        disc(*MIDST, radius(EDGE, MIDST, way) + 11, 0.009 - LID, WHITE, half, 0, 6)
        disc(*SAD_IRIS[:2], edge(SAD_IRIS), 0.011 - LID, INK, half, 1, 6)
        disc(*SAD_IRIS[:2], edge(SAD_IRIS) - 7.5, 0.013 - LID, "#ffffff", half, 1, 6)
        disc(*SAD_IRIS[:2], np.minimum(oval(*SAD_IRIS[2:]), edge(SAD_IRIS) - 4), 0.015 - LID, BLACK, half, 1, 6)
        disc(*SAD_PUPIL[:2], oval(*SAD_PUPIL[2:]), 0.017 - LID, "#ffffff", half, 1)
        for line in [*SAD_STROKES[s], *([SAD_MOUTH] if s > 0 else [])]:
            stroke(line, 0.012, half)
        m, n = curve(SAD_CAP, 41).T  # the point of the cap is broader
        t = np.linspace(0, 1, 7)[:, None]
        parts.sheet(seen(s * m * t, 330 + (n - 330) * 1.0 * np.ones_like(t), 0.010 - LID), BLACK, half)
        # Dizzy.
        swirl = with_bone("swirl" + side)
        inside = lambda lift, colour, less, x=None: disc(*(x or MIDST), radius(EDGE, x or MIDST, way) - less, lift - LID, colour, swirl, 1)
        inside(0.009, "#ffffff", 2)
        rim = np.minimum(oval(COIL[2] + 9, COIL[2] + 9), radius(EDGE, COIL[:2], way) - 2)
        disc(*COIL[:2], rim, 0.011 - LID, INK, swirl, 1)
        disc(*COIL[:2], rim - 6, 0.0135 - LID, "#ffffff", swirl, 1)
        a = np.linspace(0.4, 1.8 * math.tau, 90)
        far_out = a / a[-1] * (COIL[2] - 9)
        ribbon(COIL[0] + far_out * np.cos(a), COIL[1] + far_out * np.sin(a), 2.4, 0.016, with_bone("spin" + side))
        # A drop that hangs from the eye, open where it does.
        a = np.linspace(-0.15, math.pi + 0.15, 17)
        x, y, wide, deep = 205, 462, 13, 25
        m, n = x + wide * np.cos(a), y + deep * np.maximum(np.sin(a), -0.2)
        parts.sheet(np.stack([seen(s * (x + (m - x) * k), y - 4 + (n - y + 4) * k, 0.010 - LID) for k in (0, 0.5, 1)]), "#ffffff", with_bone("tear" + side))
        ribbon(m, n, 4.5, 0.014, with_bone("tear" + side))
        if s < 0:
            stroke([(-m, n) for m, n in TEAR], 0.014, with_bone("drop"))
        for line in [*STROKES[s], [(s * m, n) for m, n in MOUTH]]:
            m, n = curve(line, 13).T
            upright = 0 if m[0] == 0 else math.radians(1.2)
            parts.stroke(seen(m + upright * (n - EYES), n - upright * m), body, with_bone("whisk" + side))
    parts.stroke(seen(*np.array(LIP, dtype=float).T), body, of_body)


LID = 0.085  # how far the lids come forward


# Where each row of scales ends, how many would go round, how much further up they lie on the belly, and from where to where round it they are drawn.
ROWS = [(3.50, 11, 1.32, 56, 180), (4.36, 11, 1.52, 56, 180), (5.22, 8, 0, 44, 128), (6.02, 6, 0, 50, 118)]


def around(p):
    """The angle round the spine from its back, 0 to 180 degrees on either side."""
    s = place(p)
    d = unit(on_line(s + 0.2) - on_line(s - 0.2))
    q = p - on_line(s)
    up = np.cross(A(1, 0, 0), d)
    return np.degrees(np.arctan2(np.abs(q[:, 0]), (q * up).sum(axis=1)))


def far(p, lines):
    """How far it is from each point to the nearest of many short lines."""
    a, b = lines[:, 0], lines[:, 1] - lines[:, 0]
    out = np.empty(len(p))
    for i in range(0, len(p), 2000):
        q = p[i:i + 2000, None] - a
        t = np.clip((q * b).sum(axis=-1) / (b ** 2).sum(axis=-1), 0, 1)
        out[i:i + 2000] = np.linalg.norm(q - t[..., None] * b, axis=-1).min(axis=1)
    return out


def edge(pos, tris, field):
    """The short lines along which a mesh was cut where that field is 0."""
    pairs, count = np.unique(np.sort(np.concatenate([tris[:, [0, 1]], tris[:, [1, 2]], tris[:, [2, 0]]]), axis=1), axis=0, return_counts=True)
    pairs = pairs[count == 1]
    lines = pos[pairs[(np.abs(field(pos)[pairs]) < 0.02).all(axis=1)]]
    return lines[np.linalg.norm(lines[:, 1] - lines[:, 0], axis=1) > 1e-7]


def scales(row):
    """How far along the spine a point is past the edge of a row of scales."""
    end, count, belly, *_ = ROWS[row]

    def f(p):
        s = place(p)
        d = unit(on_line(s + 0.2) - on_line(s - 0.2))
        q = p - on_line(s)
        turned = np.arctan2((q * np.cross(d, A(1, 0, 0))).sum(axis=1), q[:, 0]) / math.tau * count + 0.25 * count + 0.5 * (row % 2)
        part = 2 * (turned % 1) - 1
        return s - (end - belly * smooth(q @ BELLY / 0.28) + (0.26 if row < 2 else 0.36) * np.sqrt(np.maximum(0, 1.04 - part ** 2)))
    return f


def mesh():
    parts = Parts(INK, PEN)
    # The whites of the eyes are cut out of the head, as anything laid on it would show from behind.
    pos, tris = Solid(body).net(0.0165)
    pos, tris = finer(pos, tris, body, np.min([np.abs(scales(row)(pos)) for row in range(len(ROWS))], axis=0) < 0.16)
    black, rest = cut(pos, tris, cap)
    white, rest = cut(*rest, lambda p: -waist(p))
    eyes, white = cut(*white, eye)
    pink, red = cut(*rest, lambda p: -band(p))
    pieces = [(black, BLACK, 0), (white, WHITE, 0), (eyes, "#ffffff", 1), (pink, PINK, 0)]
    for row, (*_, start, end) in enumerate(ROWS):  # their lines are cut out of the skin on both sides of the edge, and bend with it
        done, red = cut(*red, scales(row))
        lines = edge(*done, scales(row))
        a = around(lines.mean(axis=1))
        lines = lines[(a > start) & (a < end + 1)]
        off = lambda p: far(p, lines) - PEN
        for side in (0, 1):
            line, rest = cut(*(red if side else done), off)
            pieces += [(line, INK, 0)] + ([] if side else [(rest, RED, 0)])
        red = rest
    pieces.append((red, RED, 0))
    for (p, t), colour, area in pieces:
        parts.append((p, t, of_body(p), colour, area))
    face(parts)
    for side, s in (("L", 1), ("R", -1)):
        flip = A(s, 1, 1)
        # The inside of the ear, out from its middle.
        way = np.linspace(0, math.tau, 73)
        ray, hub = np.stack([np.cos(way), np.sin(way)], axis=1), A(202, 151)
        rim = np.stack([np.interp(np.linspace(0, len(IN_EAR), 145), range(len(IN_EAR) + 1), np.array(IN_EAR + IN_EAR[:1])[:, i]) for i in (0, 1)], axis=1)
        x, n = (hub[i] + np.linspace(0, 1, 5)[:, None] * radius(rim, hub, way) * ray[:, i] for i in (0, 1))
        parts.sheet(seen(x, n, 0.005, ear) * flip, INNER, with_bone("ear" + side))
        for k in (-1, 1):
            z = np.linspace(0.190, 0.130, 7)
            start = np.stack([WRIST[0] + 0.010 + k * (0.020 + 0.05 * (0.190 - z)), np.full(7, -0.5), z], axis=1)
            parts.stroke(spread(cast(paw, start, A(0, 1, 0))) * flip, body, with_bone("hand" + side), width=PEN * 0.9)
        for k in (-1, 1):  # and on both sides of the fluke
            for way in (1, -1):
                t = np.linspace(0, 1, 7)[:, None]
                start = FLUKE + A(s * (0.135 + k * 0.021), -way * 0.2, -0.005 - k * 0.010) + t * A(s * 0.016, 0, 0.036)
                parts.stroke(cast(body, start, A(0, way, 0)), body, of_body, width=PEN * 0.9)
    return parts


# ---------------------------------------------------------------- poses

GROUND = {}  # points of the mesh by the bone they hang on, to find the lowest


# What of a paw must stay out of what: its middle and the toes; the head, the chest and the belly.
BALLS = [(WRIST, 0.088), (WRIST + 0.065 * unit(WRIST - SHOULDER), 0.045)]
SOLIDS = [("head", skull), ("chest", lambda p: smin(ell(p, (0, 0.00, 0.385), (0.328, 0.268, 0.235)), ell(p, (0, -0.17, 0.50), (0.23, 0.20, 0.23)), 0.08)), ("hips", lambda p: ell(p, (0, 0.18, 0.285), (0.312, 0.300, 0.280)))]


ELBOW, PAW = A(0.325, -0.235, -0.125), A(0.130, -0.335, -0.14)  # where a folded arm begins and where its wrist is, from the middle of the neck


def folded(W, side, s, k):
    """Move an arm by the share k to where it lies folded before the chin, the back of the paw up."""
    def basis(along, up):
        z = -unit(along)
        x = unit(np.cross(z, up))
        return np.stack([x, np.cross(z, x), z], axis=1)
    flip = A(s, 1, 1)
    way, hangs = (PAW - ELBOW) * flip, (WRIST - SHOULDER) * flip
    long = np.linalg.norm(way) / np.linalg.norm(hangs)
    r = basis(way, A(0, 0, 1)) @ np.diag([1, 1, long]) @ basis(hangs, A(0, -1, 0)).T @ turn(0, -s * 75).T
    neck = W["head"][:3, 3]
    old = W["arm" + side].copy()
    new = frame(r, neck + ELBOW * flip)
    reach = np.linalg.inv(old) @ W["hand" + side]
    W["arm" + side] = old + (new - old) * k
    hand = frame(basis(way, A(0, 0, 1)) @ basis(hangs, A(0, -1, 0)).T @ turn(0, -s * 75).T, (new @ reach)[:3, 3])
    W["hand" + side] = W["hand" + side] + (hand - W["hand" + side]) * k


def middle(s):
    """The middle of a dizzy eye, as the bone of its spiral sees it, and which way the face looks there."""
    at = lambda m, n: seen(s * m, float(n))
    d = unit(np.cross(at(COIL[0] + 20, COIL[1]) - at(COIL[0] - 20, COIL[1]), at(COIL[0], COIL[1] + 20) - at(COIL[0], COIL[1] - 20)))
    return at(*COIL[:2]) + LID * SIGHT - SKELETON.home["spin" + ("L" if s > 0 else "R")][:3, 3], d if d[1] < 0 else -d


CENTRE = {"L": middle(1), "R": middle(-1)}


def pose(tip=0.0, lean=0.0, twist=0.0, about=0.42, lift=0.0, back=0.0, aside=0.0, hips=(0, 0, 0), chest=(0, 0, 0), head=(0, 0, 0),
         left=(0, 0, 0), right=(0, 0, 0), curl=(0, 0, 0, 0, 0), sweep=(0, 0, 0, 0, 0), coil=(0, 0, 0, 0, 0), breath=0.0, sink=0.0, puff=0.0, cock=0.0, long=1.0, fin=1.0, shut=0.0, doze=0.0, half=0.0, swirl=0.0, spin=0.0, red=0.0, drop=0.0, fold=0.0, down=0.0, clear=0.0):
    """
    World matrices of every bone. The whole is twisted, leant and tipped forward about a point `about` high, and moved.
    `left` and `right` are the paws: (forward, out, toes up). `cock` turns the paws outwards at the wrist, `long` stretches the arms, and `fin` is the size of the fluke. `curl` bends the joints of the tail up, `sweep` turns them to its left about the upright, and `coil`
    bends them to its left whichever way they point.
    `half` puts on the eyes, whiskers and mouth of its grief, `red` colours the eyes, `swirl` puts dizzy ones over them, turned by `spin`, and `drop` is a tear below one eye.
    `doze` puts the wavy eyes of its sleep over the shut ones, and `fold` lays its arms on the floor before the chin, whatever `left` and `right` say.
    `clear` keeps the paws out of the body.
    `down` lets it down or lifts it, by that share, until its lowest point is on the floor; `lift` comes on top.
    """
    W = {}
    c, r = A(0, 0.10, about), turn(tip, lean) @ turn(yaw=twist)
    W["root"] = frame(r, c - r @ c + A(aside, back, 0))
    local = {"hips": turn(*hips), "chest": turn(*chest) @ np.diag([1 + breath, 1 + breath, 1 + 0.4 * breath]), "head": turn(*head)}
    for side, s, (forward, out, toes) in (("L", 1, left), ("R", -1, right)):
        home = turn(0, -s * 75).T
        local["arm" + side] = turn(-forward, -s * out) @ np.diag([1, 1, long]) @ home
        local["hand" + side] = home.T @ np.diag([1, 1, 1 / long]) @ turn(-toes, -s * cock) @ home
    for i, n in enumerate(TAIL):
        d = unit(on_line(TAIL_AT[i] + 0.2) - on_line(TAIL_AT[i] - 0.2))
        up, k = np.cross(A(1, 0, 0), d), math.radians(-coil[i // 2] / 2)
        about = A([0, -up[2], up[1]], [up[2], 0, -up[0]], [-up[1], up[0], 0])
        local[n] = turn(curl[i // 2] / 2, 0, -sweep[i // 2] / 2) @ (np.eye(3) + math.sin(k) * about + (1 - math.cos(k)) * about @ about)
    local["tail8"] = local["tail8"] @ np.diag([fin, fin, fin])
    SKELETON.hang(W, local)
    if sink or puff:  # the head goes down between the shoulders, and the chest comes forward under it
        W["head"] = frame(np.eye(3), -sink * W["chest"][:3, 2]) @ W["head"]
        W["chest"] = frame(np.eye(3), -puff * W["root"][:3, 1]) @ W["chest"]
        on_head = ["head"]
        for n in [n for n, p, _ in BONES if p in on_head and not on_head.append(n)]:
            del W[n]
        SKELETON.hang(W, local)
    if clear:
        for side, s in (("L", 1), ("R", -1)):
            SKELETON.clear(W, "arm" + side, "hand" + side, [(spread(at) * A(s, 1, 1), r) for at, r in BALLS], SOLIDS, clear)
    if fold:
        for side, s in (("L", 1), ("R", -1)):
            folded(W, side, s, fold)
    for side in "LR":
        for lid, k in (("lid", shut - 0.15 * doze), ("doze", doze), ("half", half), ("whisk", -half), ("swirl", swirl), ("tear", swirl), ("spin", swirl), ("red", 4 * red)):  # the plain line stays behind the wavy one
            W[lid + side] = W[lid + side] @ frame(np.eye(3), -k * LID * SIGHT)
    W["drop"] = W["drop"] @ frame(np.eye(3), -drop * LID * SIGHT)
    for side, s in (("L", 1), ("R", -1)):  # about the middle of the disc, square to the face there
        c, out = CENTRE[side]
        k = math.radians(s * spin)
        x = A([0, -out[2], out[1]], [out[2], 0, -out[0]], [-out[1], out[0], 0])
        r = np.eye(3) + math.sin(k) * x + (1 - math.cos(k)) * x @ x
        W["spin" + side] = W["spin" + side] @ frame(r, c - r @ c)
    if GROUND:
        SKELETON.ground(W, GROUND, lift, down)
    return W


DEFAULT = dict(tip=0, lean=0, twist=0, about=0.42, lift=0, back=0, aside=0, hips=(0, 0, 0), chest=(0, 0, 0), head=(0, 0, 0), left=(0, 0, 0), right=(0, 0, 0),
               curl=(0, 0, 0, 0, 0), sweep=(0, 0, 0, 0, 0), coil=(0, 0, 0, 0, 0), breath=0, sink=0, puff=0, cock=0, long=1, fin=1, shut=0, doze=0, half=0, swirl=0, spin=0, red=0, drop=0, fold=0, down=1.0, clear=0.0)
mix = functools.partial(figure.mix, rest=DEFAULT)
plus = lambda a, *b: tuple(sum(v) for v in zip(a, *b))
ripple = lambda u, size, n=1, late=0.13: tuple(size * (0.5 + 0.17 * i) * wave(u, n, -late * i) for i in range(5))  # runs down the tail

STAND = dict(hips=(-52, 0, 0), chest=(30, 0, 0), head=(18, 0, 0), sink=0.03, puff=0.04, left=(-20, 14, 0), right=(-20, 14, 0), curl=(2, 8, 16, 18, 14), long=0.92, down=1.0)  # upright, on the far half of its tail
LOW = dict(hips=(-2, 0, 0), chest=(8, 0, 0), head=(-6, 0, 0), sink=0.02, left=(-38, 20, 0), right=(-38, 20, 0), down=1.0)  # on its belly, the paws along its sides
stood = lambda part, *by: plus(STAND[part], by)  # as it stands, turned a little further
RAISED = dict(hips=(-41.7, -11.9, -36.3), chest=(4.2, -13.9, 28.2), head=(37.2, 2.9, -2.2), sink=0.053, puff=0.12, long=1.1, left=(-44.9, 119.5, -32.0), right=(-38.3, 119.8, -33.5), cock=7.0, curl=(-10.9, 0.4, -28.5, -29.3, -15.1), sweep=(30.5, -20.7, -29.0, -22.6, -24.3), fin=0.66, down=1.0)  # as in the drawing
UPRIGHT = {**RAISED, "left": (-34, 13, 0), "right": (-34, 13, 0), "cock": 0, "long": 0.74}  # the arms hang by its sides
ASLEEP = dict(hips=(16, 0, -50), chest=(30, 0, 50), head=(-36, 12, 0), sink=0.19, long=1.1, left=(46, -30, 20), right=(46, -30, 20), curl=(-26, -28, -24, -20, -8), coil=(50, 24, 24, 50, 44), shut=1.0, doze=1.0, fold=1.0, down=1.0)  # its chin on its paws, the tail round to one side
ROUND = dict(hips=(0, 0, 0), chest=(8, 0, 0), head=(12, 0, 0), left=(50, 6, 0), right=(50, 6, 0), curl=(18, 22, 22, 18, 10), shut=1.0, down=1.0)
SWIM = dict(tip=20, hips=(4, 0, 0), chest=(4, 0, 0), head=(-26, 0, 0), left=(-62, 34, 0), right=(-62, 34, 0), curl=(-14, -22, -28, -28, -20), lift=0.16, down=0.0)

# ---------------------------------------------------------------- moves


def opened(u, a, b):
    """0 but for a while from a to b, when the paws are held open; they beat a little."""
    return keys(u, (a, 0.0), (a + 0.07, 1.08), (a + 0.11, 1.0), (b - 0.09, 1.0), (b, 0.0)) if a < u < b else 0.0


def stand(u):
    s = swell(3 * u)
    k = opened(u, 0.40, 0.72)
    paw = mix(STAND["left"], (-10, 88 + 7 * wave(u, 9), 0), k)
    return {**STAND, "breath": 0.012 * s, "head": stood("head", -0.8 * s, 0, 0), "left": paw, "right": paw, "sweep": ripple(u, 5, 3), "curl": stood("curl", 0, 0, 2 * s, 3 * s, 4 * s)}


def sit(u):
    """The arms hang, and are held open every now and then."""
    s = swell(3 * u)
    k = opened(u, 0.36, 0.80)
    beat = 5 * wave(u, 9)
    side = lambda n: mix(plus(UPRIGHT[n], (0, 2 * s, 0)), plus(RAISED[n], (0, beat, 0)), k)
    return {**UPRIGHT, "breath": 0.014 * s, "left": side("left"), "right": side("right"), "cock": RAISED["cock"] * k, "long": mix(UPRIGHT["long"], RAISED["long"], k),
            "sweep": plus(UPRIGHT["sweep"], ripple(u, 3, 3)), "curl": plus(UPRIGHT["curl"], (0, 0, 0, 3 * s, 6 * s))}


# The dance: what each step looks like, and when it is reached, in seconds. Both paws go up to its left while it leans the
# other way; they open, clap three times, dip, go up again, spread, and come to rest on its belly as it sways.
_step = lambda lean, left, right, **more: {**DEFAULT, **UPRIGHT, "long": 1.05, "lean": lean, "left": left, "right": right, **more}
STEPS = {
    "across": _step(3, (40, 20, 0), (60, -26, 0), hips=(-42, 3, 6), head=(26, 2, 0), sweep=(-10, -10, -10, -8, -6)),
    "up": _step(-6, (30, 116, 0), (72, -30, 0), hips=(-42, -5, 10), head=(26, -2, -4), sweep=(-24, -20, -16, -12, -8), long=1.25),
    "beat": _step(-9, (30, 98, 0), (62, -24, 0), hips=(-42, -6, 10), head=(30, -3, -4), sweep=(-30, -24, -18, -14, -10), long=1.25),
    "back": _step(-4, (56, -4, 0), (62, 4, 0), hips=(-40, -3, -4), head=(28, -3, 0), sweep=(-20, -16, -12, -8, -6), long=1.15),
    "flung": _step(2, (-10, 38, 0), (-16, 54, 0), head=(20, 2, -4), sweep=(-6, -6, -6, -4, -2), shut=1.0),
    "open": _step(0, (56, 22, 0), (56, 22, 0), hips=(-42, -2, 0), head=(26, -1, 0), sweep=(-16, -12, -10, -8, -6), long=1.15),
    "clap": _step(-5, (70, -31, 0), (70, -31, 0), hips=(-42, -4, -8), head=(28, -3, 4), sweep=(-26, -22, -16, -12, -8), long=1.3),
    "apart": _step(-8, (74, -8, 0), (74, -8, 0), hips=(-42, -5, -8), head=(25, -4, 4), sweep=(-32, -26, -20, -14, -10), long=1.3),
    "dip": _step(4, (50, -8, 0), (56, -28, 0), hips=(-34, 5, 8), chest=(14, 3, 0), head=(34, 3, 0), sweep=(-14, -12, -10, -8, -6), long=1.1),
    "spread": _step(4, (6, 104, 0), (6, 104, 0), hips=(-44, 3, 0), head=(20, 3, 0), sweep=(26, 22, 18, 14, 10), shut=1.0),
    "hips": _step(8, (36, 34, 0), (36, 34, 0), hips=(-42, 5, 0), head=(26, 3, 0), sweep=(34, 28, 20, 14, 10), shut=1.0),
    "sway": _step(-5, (60, -8, 0), (60, -8, 0), hips=(-42, -4, 0), head=(28, -2, 0), sweep=(-20, -16, -12, -8, -6), shut=1.0, long=1.15),
    "hold": _step(7, (64, -32, 0), (64, -32, 0), hips=(-42, 5, 0), head=(28, 3, 0), sweep=(30, 24, 18, 12, 8), shut=1.0, long=1.2),
}
SCORE = [(0.30, "across"), (0.52, "up"), (0.72, "beat"), (0.92, "up"), (1.12, "beat"), (1.42, "back"), (1.62, "flung"), (1.76, "flung"), (1.92, "open"),
         (2.06, "clap"), (2.20, "apart"), (2.34, "clap"), (2.48, "apart"), (2.62, "clap"), (2.76, "apart"), (2.90, "clap"),
         (3.16, "dip"), (3.40, "up"), (3.58, "beat"), (3.84, "spread"), (3.98, "spread"), (4.30, "hips"), (4.66, "sway"), (5.02, "hold"), (5.38, "sway"), (5.74, "hold")]
DANCE = 6.2  # seconds


def danced(u, steps, still):
    """Goes through the steps in time, from standing still and back to it, a little lower half way between two."""
    at = [(0, "", still), *((t, n, steps[n]) for t, n in SCORE), (DANCE, "", still)]
    i = next(i for i in range(1, len(at)) if u * DANCE <= at[i][0] + 1e-9)
    (a, m, x), (b, n, y) = at[i - 1], at[i]
    k = (u * DANCE - a) / (b - a)
    out = {**figure.mix(x, y, ease(k)), "clear": keys(u, (0, 0.0), (0.05, 1.0), (0.93, 1.0), (1, 0.0))}
    return out if m == n else {**out, "lift": 0.022 * math.sin(math.pi * k)}


FRONTED = lambda u: keys(u, (0, 0.0), (0.07, 1.0), (0.95, 1.0), (1, 0.0))  # it turns to the viewer for that


def dance(u):
    return danced(u, STEPS, {**DEFAULT, **sit(0)})


def scoot(u):
    """Like a seal: the chest rises and comes down ahead, and the tail follows in a wave. The paws stay against the body."""
    s, c = wave(u, 1), wave(u, 1, 0.25)
    return {**LOW, "left": (-52, 30, 0), "right": (-52, 30, 0), "lift": 0.035 * max(0, s), "hips": (-2 - 7 * s, 0, 3 * c), "chest": (8 + 6 * s, 0, -3 * c), "head": (-6 + 2 * s, 0, 0), "curl": ripple(u + 0.35, 20), "sweep": ripple(u + 0.2, 8)}


def swim(u, deep=1.0):
    """A wave runs from the chest to the fluke; the paws lie back against the body."""
    s = wave(u)
    return {**SWIM, "lift": 0.16 + 0.05 * deep * wave(u, 1, 0.3), "tip": 20 + 6 * deep * wave(u, 1, 0.1), "hips": (4 - 9 * deep * s, 0, 0), "chest": (4 + 5 * deep * s, 0, 0),
            "head": (-26 - 4 * deep * s, 0, 0), "curl": plus(SWIM["curl"], ripple(u + 0.4, 34 * deep, late=0.12))}


SPOT = A(0, 0.05 - 0.5, 0.05)  # where the engine wants a blow to fall: `reach` ahead of `pivot`


@functools.cache
def struck(side, spin=130, coil=14):
    """Half turned round, looking back over its shoulder, with the fluke flat on SPOT: how far the tail bends down and the body moves aside is solved for."""
    def at(droop, **more):
        out = {**STAND, "hips": (-40, 0, 0), "chest": (24, 0, -side * 22), "head": (10, 0, -side * 40), "left": (-10, 60, 0), "right": (-10, 60, 0),
               "twist": side * spin, "curl": tuple(-droop * v for v in (0.8, 1, 1, 0.8, 0.5)), "coil": tuple(-side * coil * v for v in (0.7, 1, 1.2, 1.2, 0.8)), **more}
        W = pose(**out)["tail8"]
        return out, W[:3, :3] @ (FLUKE - SKELETON.home["tail8"][:3, 3]) + W[:3, 3]
    low, high = 0.0, 24.0
    for _ in range(20):
        mid = (low + high) / 2
        low, high = (mid, high) if at(mid)[1][2] > SPOT[2] else (low, mid)
    off = SPOT - at(low)[1]
    return at(low, aside=off[0], back=off[1])[0]


def slap(u, side, spin=130, coil=14, high=1.0):
    """Whips round and brings the tail down on the spot at 0.42 of the clip; `high` is how far the tail is flung up before."""
    hit = 0.42
    round = keys(u, (0, 0.0), (0.3 * hit, -0.12), (hit, 1.0), (hit + 0.1, 1.0), (1, 0.0))
    up = high * keys(u, (0, 0.0), (0.62 * hit, 1.0), (hit, 0.0))  # the tail, over the floor; it is drawn back low, or that would look like another blow
    out = mix(STAND, struck(side, spin, coil), round)
    out["curl"] = plus(out["curl"], (up * 14, up * 20, up * 24, up * 24, up * 18))
    return out


@functools.cache
def pressed():
    """Leaning far forward with both paws on the floor at SPOT, one on either side of it."""
    out = {**STAND, "hips": (0, 0, 0), "chest": (30, 0, 0), "head": (-26, 0, 0), "left": (50, 2, 24), "right": (50, 2, 24), "long": 1.1, "curl": (-4, 0, 6, 10, 10)}
    W = pose(**out)["handL"]
    paw = GROUND["handL"] @ W[:3, :3].T + W[:3, 3]
    return {**out, "back": SPOT[1] - paw[:, 1].min() - 0.06}


def slam(u):
    """Leaps with both paws thrown up, and brings them down together at 0.52 of the clip."""
    hit = 0.52
    k = keys(u, (0, 0.0), (0.6 * hit, 0.0), (hit, 1.0), (hit + 0.2, 1.0), (1, 0.0))
    up = keys(u, (0, 0.0), (0.2 * hit, -0.12), (0.62 * hit, 1.0), (hit, 0.0), (1, 0.0))
    raised = {**STAND, "tip": -8, "hips": (-46, 0, 0), "chest": (14, 0, 0), "head": (10, 0, 0), "left": (-6, 146, 0), "right": (-6, 146, 0), "curl": (-6, -8, -10, -8, 0), "lift": 0.2}
    out = mix(mix(STAND, pressed(), k), raised, up)
    flick = keys(u, (hit, 0.0), (hit + 0.08, 1.0), (hit + 0.22, 0.0), (1, 0.0)) if u > hit else 0  # the tail goes up as the paws come down
    out["curl"] = plus(out["curl"], tuple(flick * v for v in (4, 8, 16, 22, 20)))
    return out


def sing(u):
    """Upright, both paws out, swaying to its own song."""
    k = keys(u, (0, 0.0), (0.16, 1.0), (0.88, 1.0), (1, 0.0))
    sway = keys(u, (0.24, 0.0), (0.34, 1.0), (0.78, 1.0), (0.88, 0.0))
    s = sway * wave(u, 2)
    up = lambda s: plus(RAISED["left"], (0, 12 * s, 0))
    return mix(sit(0), {**RAISED, "head": plus(RAISED["head"], (-4 * abs(s), 8 * s, 0)), "hips": plus(RAISED["hips"], (0, 4 * s, 0)), "left": up(s), "right": up(-s), "shut": sway, "sweep": plus(RAISED["sweep"], ripple(u, 8 * sway, 2))}, k)


def preen(u):
    """Strokes its cheek with one paw."""
    k = keys(u, (0, 0.0), (0.18, 1.0), (0.84, 1.0), (1, 0.0))
    rub = wave(u, 5)
    return mix(sit(0), {**UPRIGHT, "head": (36 + 3 * rub, 11, 10), "left": (70 + 6 * rub, 58 + 14 * rub, 20), "right": (10, 40, 0), "shut": 1.0}, k)


def reach(u):
    """Rises as high as its tail will bear it, paws up; then a shiver down to the fluke."""
    k = keys(u, (0, 0.0), (0.12, -0.15), (0.40, 1.0), (0.60, 1.0), (0.76, 0.0))
    s = keys(u, (0.7, 0.0), (0.78, 1.0), (0.88, 1.0), (1, 0.0)) * wave(u, 13) if u > 0.7 else 0
    out = mix(sit(u), {**UPRIGHT, "sink": -0.05, "head": (14, 0, 0), "left": (-6, 150, 0), "right": (-6, 150, 0), "shut": 1.0}, k)
    return {**out, "head": plus(out.get("head", (0, 0, 0)), (0, 0, 10 * s)), "sweep": plus(out["sweep"], (0, 0, 8 * s, 12 * s, 16 * s))}


def flap(u):
    """Beats the floor with its fluke."""
    k = keys(u, (0, 0.0), (0.15, 1.0), (0.88, 1.0), (1, 0.0))
    s = abs(wave(u, 2))
    return {**STAND, "curl": stood("curl", 0, k * (8 * s - 4), k * (32 * s - 14), k * (44 * s - 20), k * (40 * s - 16)), "head": stood("head", -4 * k * s, 0, 16 * k), "hips": stood("hips", 3 * k * s, 0, 0)}


def pirouette(u):
    """Swims up and once round on the spot."""
    k = keys(u, (0, 0.0), (0.16, 1.0), (0.82, 1.0), (1, 0.0))
    s = wave(u, 4)
    return mix(sit(0), {**UPRIGHT, "lift": 0.15 + 0.03 * s, "head": (22, 0, 0), "left": (-4, 104 + 12 * s, 0), "right": (-4, 104 + 12 * s, 0), "curl": (12, 0, -8, -10, -4), "sweep": ripple(u, 16, 4), "shut": 1.0}, k)


def rolled(k):
    """Asleep on its belly, k = 0, its side, 1, or its back, 2."""
    side = {**ASLEEP, "fold": 0.0, "lean": 82, "hips": (16, 0, 0), "chest": (10, 0, 0), "head": (10, 0, 0), "left": (56, 16, -10), "right": (70, 8, -10), "curl": (-14, -12, -12, -10, -8), "coil": (0, 0, 0, 0, 0)}
    back = {**ASLEEP, "fold": 0.0, "lean": 176, "hips": (-6, 0, 0), "chest": (0, 0, 0), "head": (12, 0, 0), "left": (16, 34, -10), "right": (16, 34, -10), "curl": (-20, -20, -18, -14, -10), "coil": (0, 0, 0, 0, 0)}
    return mix(ASLEEP, side, k) if k <= 1 else mix(side, back, k - 1)


def changed(u, name, start, end, wide=0.036):
    """Other eyes from `start` to `end`. They change behind the lids, in a blink."""
    blink = max(0.0, 1 - min(abs(u - start), abs(u - end)) / wide)
    return {name: float(start <= u <= end), "shut": min(1.0, 2.4 * blink)}


def topple(u):
    """Reels, goes over on its back, lies there with its paws waving, and rolls up again."""
    reel = keys(u, (0, 0.0), (0.1, 1.0), (0.5, 1.0), (0.58, 0.0))
    down = keys(u, (0.5, 0.0), (0.62, 1.0), (0.86, 1.0), (1, 0.0))
    s, c = wave(u, 4.5), wave(u, 4.5, 0.25)
    daze = dict(changed(u, "swirl", 0.06, 0.93), spin=360 * 5 * u, doze=0.0)
    up = {**STAND, "lean": 8 * reel * s, "tip": 5 * reel * c, "head": stood("head", 8 * reel * c, -12 * reel * s, 0), "sweep": ripple(u, 18 * reel, 4)}
    return {**mix(up, {**rolled(2), "head": (45, 0, 0), "shut": 0.0, "doze": 0.0, "left": (34 + 14 * wave(u, 6), 44, -26), "right": (34 - 14 * wave(u, 6), 44, -26), "curl": plus((-20, -20, -18, -14, -10), ripple(u, 14, 5))}, down), **daze}


def reel(u):
    """Dizzy, but it stays up."""
    k = keys(u, (0, 0.0), (0.1, 1.0), (0.8, 1.0), (1, 0.0))
    s, c = wave(u, 4), wave(u, 4, 0.25)
    return {**mix(STAND, {**UPRIGHT, "lean": 9 * s, "tip": 5 * c, "head": plus(UPRIGHT["head"], (7 * c, -10 * s, 0)), "left": (-20, 50 + 16 * s, 0), "right": (-20, 50 - 16 * s, 0), "sweep": plus(UPRIGHT["sweep"], ripple(u, 14, 4))}, k),
            **changed(u, "swirl", 0.06, 0.92), "spin": 360 * 4 * u}


def grieve(u):
    """Sad: the lids and the whiskers hang, a tear wells up, and the shoulders go down with a long breath."""
    k = keys(u, (0, 0.0), (0.12, 1.0), (0.88, 1.0), (1, 0.0))
    s = keys(u, (0.12, 0.0), (0.34, 1.0), (0.55, -0.6), (0.72, 0.0))
    return {**mix(sit(0), {**UPRIGHT, "breath": 0.03 * s, "head": plus(UPRIGHT["head"], (1 + 3 * s, 0, 0)), "left": (-34, 9 + 4 * s, 0), "right": (-34, 9 + 4 * s, 0)}, k),
            **changed(u, "half", 0.06, 0.94), "drop": keys(u, (0.16, 0.0), (0.19, 1.0), (0.90, 1.0), (0.92, 0.0))}


def crave(u):
    """Its eyes go red and one paw goes to its mouth."""
    k = keys(u, (0, 0.0), (0.14, 1.0), (0.86, 1.0), (1, 0.0))
    s = wave(u, 5)
    return {**mix(sit(0), {**UPRIGHT, "lean": 2 * s, "head": plus(UPRIGHT["head"], (2 * abs(s), 5, 3 * s)), "right": (128 + 4 * s, -26, 20), "left": (30, 24 + 5 * s, 0), "clear": 1.0, "long": 1.08}, k),
            **changed(u, "red", 0.08, 0.93)}


def hide(u):
    """Lies low with its head between its paws; now and then a shiver."""
    s = (twitch(u, 0.3) + twitch(u, 0.82)) * wave(u, 24)
    paw = (96, 30, 24)
    return {**ASLEEP, "fold": 0.0, "doze": 0.0, "hips": (16, 0, 0), "coil": (0, 0, 0, 0, 0), "head": (24 + 2 * swell(u), 0, 4 * s), "chest": (18, 0, 0), "left": paw, "right": paw, "breath": 0.02 * swell(u), "curl": (0, 4, 8, 10, 8), "sweep": (0, 0, 4 * s, 8 * s, 10 * s)}


lying = lambda k, deep: lambda u: {**rolled(k), "breath": deep * swell(u)}

MOVES = {  # seconds, samples, whether it goes round, and the pose at 0..1
    "drag": (None, 24, True, lambda u: {**swim(u, 0.8), "back": 0.10}),
    "ball": (None, 36, True, lambda u: {**ROUND, "tip": 360 * u, "about": 0.52}),
    "stand": (7.5, 60, True, stand),
    "walk": (None, 28, True, scoot),
    "run": (None, 24, True, swim),
    "sit": (9.0, 72, True, sit),
    "sleep": (3.2, 16, True, lying(0, 0.022)),
    "pawL": (0.62, 32, False, lambda u: slap(u, -1)),  # to the side from which its face is seen; the engine swaps the sides when it faces left
    "pawR": (0.62, 32, False, lambda u: slap(u, -1, 112, 22, 1.5)),  # from higher up, and not as far round
    "pawL2": (0.64, 32, False, lambda u: slap(u, -1, 150, 4, 0.1)),  # low, all along the floor
    "pawR2": (0.62, 32, False, lambda u: slap(u, -1, 98, 29, 0.5)),  # with the tail curled in
    "paws": (0.68, 40, False, slam),
    "pawSpin": (0.68, 36, False, lambda u: slap(u, 1, 122, 16, 1.9)),  # the right button: always round the other way, with the tail flung up highest
    "pawSpin2": (0.68, 36, False, lambda u: slap(u, 1, 138, 9, 1.6)),  # further round
    "settle": (0.5, 16, False, lambda u: mix(STAND, UPRIGHT, keys(u, (0, 0.0), (0.6, 1.1), (1, 1.0)))),
    "groom": (2.2, 60, False, preen),
    "lie": (0.9, 24, False, lambda u: {**mix(UPRIGHT, ASLEEP, keys(u, (0, 0.0), (0.7, 1.05), (1, 1.0))), **dict.fromkeys(("shut", "doze"), ease((u - 0.5) / 0.16))}),
    "toSide": (1.6, 36, False, lambda u: rolled(ease(u))),
    "side": (3.6, 16, True, lying(1, 0.022)),
    "toBelly": (1.6, 36, False, lambda u: rolled(1 + ease(u))),
    "belly": (4.0, 24, True, lying(2, 0.024)),
    "stretch": (2.0, 60, False, reach),
    "meow": (2.2, 60, False, sing),
    "purr": (2.0, 60, False, pirouette),
    "dance": (DANCE, 132, False, dance),
    "flap": (1.6, 48, False, flap),
    "fall": (3.1, 84, False, topple),
    "dizzy": (2.8, 72, False, reel),
    "sad": (3.6, 64, False, grieve),
    "crave": (3.0, 60, False, crave),
    "hide": (3.0, 48, True, hide),
    "curl": (0.28, 12, False, lambda u: mix(STAND, ROUND, ease(u))),
}
TURNS = {"purr": lambda u: -360 * keys(u, (0.08, 0.0), (0.9, 1.0)), "fall": lambda u: -720 * keys(u, (0.02, 0.0), (0.56, 1.0))}


def friends():
    """The two little ones that come along if asked to, made by models/mermaid.py."""
    file = ROOT / "models" / "mermaid.json"
    return dict(friends=dict(model=json.loads(file.read_text(encoding="utf8")), count=2)) if file.exists() else {}


if __name__ == "__main__":
    n = SKELETON.names.index
    parts = mesh()
    GROUND.update(SKELETON.touch(parts))
    clips = SKELETON.record(pose, MOVES, TURNS, stride=2.8, round=2.9, strides={"walk": 1.1, "run": 4.6}, fronts={"dance": FRONTED, "sad": lambda u: 0.85 * FRONTED(u)})
    write(
        ROOT / "models" / "siren.json", SKELETON, parts, clips, ["lidL", "lidR"], pose(shut=1),
        name="siren", title="Siren", author="Cursor Sprite", license="Unofficial fan model for personal use; the character belongs to its creator", head=n("head"),
        rig=dict(root=n("root"), hips=n("hips"), chest=n("chest"), head=n("head"), jaw=n("jaw"), muzzle=n("jaw"), eyes=[n("eyeL"), n("eyeR")], ears=[n("earL"), n("earR")],
                 tail=[n(b) for b in TAIL[::2]], legs={}, arms={s: [n("arm" + s), n("hand" + s)] for s in "LR"}),
        pivot=0.05, reach=0.05 - SPOT[1], top=[0, -0.05, 0.50], mouthpos=[0, -0.46, 0.68],
        ink=sculpt.rgb(INK), line=sculpt.rgb(INK), lash=sculpt.rgb(INK),
        style=dict(tempo=0.95, puff=False, moves=["dance", "meow", "sad", "groom", "crave", "stretch", "flap"]), effects=dict(meow=dict(text="♪", colour=INNER, count=3), dance=dict(text="♪", colour="#e07a9a", count=4)), habit="dance",
        **friends(), look=dict(face=False, axis=-0.1, capMiddle=0.9, mark=sculpt.rgb(BLACK), fur=sculpt.rgb(WHITE)),
    )
