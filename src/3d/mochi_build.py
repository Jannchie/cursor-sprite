"""Build the original chibi cat model "Mochi" from primitives.

blender -b -P src/3d/mochi_build.py -- --out assets/mochi/mochi.blend

White round cat, big ears and a cap over the head in dusty blue, blue fluffy tail,
mint claws, bead eyes drawn by the shader, a small open smile with a pink tongue.
The mesh is a voxel union of blobs; the bones follow the conventions of bake.py
(model faces -Y, floor z = 0, same bone names, so the clips and the live gait drive it).
A per-vertex int attribute "tag" marks the detail pieces added after the voxel remesh.
"""
import argparse
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

ap = argparse.ArgumentParser()
ap.add_argument("--out", default="assets/mochi/mochi.blend")
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])

bpy.ops.wm.read_factory_settings(use_empty=True)

V = Vector
TAGS = dict(body=0, eyeL=1, eyeR=2, clawFL=3, clawFR=4, clawHL=5, clawHR=6, mouth=10, tongue=11, lidL=20, lidR=21)

# ---------------------------------------------------------------- the body

bm = bmesh.new()
tag_layer = bm.verts.layers.int.new("tag")


def ell(tag, center, radii, rot=None, segs=20, rings=12):
    m = Matrix.Translation(V(center)) @ (rot or Matrix.Identity(4)) @ Matrix.Diagonal((radii[0], radii[1], radii[2], 1.0))
    ret = bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0, matrix=m)
    for v in ret["verts"]:
        v[tag_layer] = tag


def cone(tag, center, r1, r2, depth, rot=None, scale=(1, 1, 1), segs=14):
    m = Matrix.Translation(V(center)) @ (rot or Matrix.Identity(4)) @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0))
    ret = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth, matrix=m)
    for v in ret["verts"]:
        v[tag_layer] = tag


def rot(axis, deg):
    return Matrix.Rotation(math.radians(deg), 4, axis)


HEAD = V((0.0, -0.10, 0.92))
EARS = [(1, 24), (-1, -24)]  # (side, tilt about Y)
TAIL_PTS = [(0.40, 0.44, 0.075), (0.50, 0.53, 0.095), (0.60, 0.62, 0.112), (0.70, 0.70, 0.125),
            (0.80, 0.74, 0.130), (0.89, 0.73, 0.125), (0.97, 0.68, 0.110), (1.03, 0.60, 0.080)]
TAIL_JOINTS = [(0.42, 0.45), (0.50, 0.53), (0.60, 0.62), (0.70, 0.70), (0.80, 0.74), (0.89, 0.73), (0.97, 0.68)]

# torso: a plump egg from chest to rump
ell(0, (0, 0.12, 0.44), (0.215, 0.30, 0.225))
ell(0, (0, -0.07, 0.47), (0.19, 0.17, 0.185))
ell(0, (0, 0.29, 0.42), (0.195, 0.175, 0.185))
ell(0, (0, -0.03, 0.585), (0.155, 0.135, 0.115))  # neck
# head, a big round ball with fluffy cheeks and a little muzzle
ell(0, HEAD, (0.37, 0.35, 0.33), segs=28, rings=18)
for s in (1, -1):
    ell(0, (s * 0.315, -0.17, 0.78), (0.105, 0.10, 0.095), rot(rot("Z", 0) if False else "Y", s * -18))
# ears: big soft triangles, squashed front to back, leaning out
for s, tilt in EARS:
    cone(0, (s * 0.215, -0.04, 1.30), 0.215, 0.022, 0.50, rot=rot("Y", tilt), scale=(1.0, 0.62, 1.0))
    ell(0, (s * 0.215, -0.04, 1.08), (0.195, 0.085, 0.11))  # ear root, softens the join
# forelegs
for s in (1, -1):
    ell(0, (s * 0.12, -0.10, 0.44), (0.10, 0.105, 0.10))  # shoulder
    ell(0, (s * 0.128, -0.115, 0.34), (0.078, 0.080, 0.135))  # upper
    ell(0, (s * 0.13, -0.12, 0.17), (0.074, 0.076, 0.115))  # lower
    ell(0, (s * 0.132, -0.155, 0.062), (0.088, 0.105, 0.062))  # paw
# hind legs: round haunches, short shins, paws pointing forward
for s in (1, -1):
    ell(0, (s * 0.155, 0.29, 0.36), (0.115, 0.15, 0.155))
    ell(0, (s * 0.155, 0.31, 0.19), (0.076, 0.082, 0.115))
    ell(0, (s * 0.155, 0.25, 0.062), (0.088, 0.108, 0.062))
# tail: thick and fluffy, curling up behind
for y, z, r in TAIL_PTS:
    ell(0, (0, y, z), (r, r, r * 1.05), segs=16, rings=10)

mesh0 = bpy.data.meshes.new("BodyMesh")
bm.to_mesh(mesh0)
bm.free()
body = bpy.data.objects.new("Body", mesh0)
bpy.context.scene.collection.objects.link(body)

# voxel union, smoothed and thinned
mods = body.modifiers
rem = mods.new("Remesh", "REMESH")
rem.mode = "VOXEL"
rem.voxel_size = 0.0125
rem.adaptivity = 0.0
sm = mods.new("Smooth", "SMOOTH")
sm.factor = 0.65
sm.iterations = 10
dec = mods.new("Decimate", "DECIMATE")
dec.ratio = 0.36
dg = bpy.context.evaluated_depsgraph_get()
clean = bpy.data.meshes.new_from_object(body.evaluated_get(dg))
print("DONE body verts", len(clean.vertices), "polys", len(clean.polygons))
bpy.data.objects.remove(body)
bpy.data.meshes.remove(mesh0)

# ---------------------------------------------------------------- details

mesh = clean
bm = bmesh.new()
bm.from_mesh(mesh)
tag_layer = bm.verts.layers.int.get("tag") or bm.verts.layers.int.new("tag")
for v in bm.verts:
    v[tag_layer] = 0

# eyes: bead spheres that poke a little out of the face
bm.verts.ensure_lookup_table()
EYE_X, EYE_Z = 0.150, 0.845
EYE_R = 0.100
EYE_CENTER_Y = -0.392
for s, tag, lidtag in ((1, TAGS["eyeL"], TAGS["lidL"]), (-1, TAGS["eyeR"], TAGS["lidR"])):
    # the eyeball, and a lid shell a hair larger that sits over it when the eyes are shut
    for r, tg, ys in ((EYE_R, tag, 0.52), (EYE_R + 0.009, lidtag, 0.52)):
        m = Matrix.Translation(V((s * EYE_X, EYE_CENTER_Y, EYE_Z))) @ Matrix.Diagonal((r, r * ys, r, 1.0))
        ret = bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=14, radius=1.0, matrix=m)
        for v in ret["verts"]:
            v[tag_layer] = tg

# mouth: a small dark open smile with a pink tongue
def blob(tag, center, radii):
    m = Matrix.Translation(V(center)) @ Matrix.Diagonal((radii[0], radii[1], radii[2], 1.0))
    ret = bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=1.0, matrix=m)
    for v in ret["verts"]:
        v[tag_layer] = tag


blob(TAGS["mouth"], (0, -0.381, 0.722), (0.052, 0.018, 0.034))
blob(TAGS["tongue"], (0, -0.392, 0.712), (0.034, 0.016, 0.023))

# claws: mint cones on every paw, three to a paw
CLAW_R, CLAW_L = 0.022, 0.095
for s, tag in ((1, TAGS["clawFL"]), (-1, TAGS["clawFR"])):
    for k in (-1, 0, 1):
        cx = s * 0.132 + k * 0.048
        m = Matrix.Translation(V((cx, -0.268, 0.058 - abs(k) * 0.004))) @ rot("Z", k * 20 * s) @ rot("X", 112)
        ret = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=True, segments=10, radius1=CLAW_R, radius2=0.004, depth=CLAW_L, matrix=m)
        for v in ret["verts"]:
            v[tag_layer] = tag
for s, tag in ((1, TAGS["clawHL"]), (-1, TAGS["clawHR"])):
    for k in (-1, 0, 1):
        cx = s * 0.155 + k * 0.048
        m = Matrix.Translation(V((cx, 0.148, 0.056 - abs(k) * 0.004))) @ rot("Z", k * 20 * s) @ rot("X", 112)
        ret = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=True, segments=10, radius1=CLAW_R, radius2=0.004, depth=CLAW_L, matrix=m)
        for v in ret["verts"]:
            v[tag_layer] = tag

bm.to_mesh(mesh)
bm.free()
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
    "Bone.003.L": ((0, -0.04, 1.20), (0.21, -0.035, 1.12), "Bone.002", False),
    "Bone.004.L": ((0.21, -0.035, 1.12), (0.26, -0.03, 1.30), "Bone.003.L", True),
    "Bone.005.L": ((0.26, -0.03, 1.30), (0.31, -0.02, 1.48), "Bone.004.L", True),
    "Bone.003.R": ((0, -0.04, 1.20), (-0.21, -0.035, 1.12), "Bone.002", False),
    "Bone.004.R": ((-0.21, -0.035, 1.12), (-0.26, -0.03, 1.30), "Bone.003.R", True),
    "Bone.005.R": ((-0.26, -0.03, 1.30), (-0.31, -0.02, 1.48), "Bone.004.R", True),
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
    BONES[f"Bone.010.{s}.004"] = ((0, -0.04, 0.52), (sx * 0.125, -0.11, 0.46), "Bone.004", False)
    BONES[f"Bone.011.{s}.001"] = ((sx * 0.125, -0.11, 0.46), (sx * 0.13, -0.12, 0.26), f"Bone.010.{s}.004", True)
    BONES[f"Bone.013.{s}.001"] = ((sx * 0.13, -0.12, 0.26), (sx * 0.13, -0.13, 0.075), f"Bone.011.{s}.001", True)
    BONES[f"Bone.012.{s}.001"] = ((sx * 0.13, -0.13, 0.075), (sx * 0.13, -0.15, 0.05), f"Bone.013.{s}.001", True)
    BONES[f"Bone.014.{s}"] = ((sx * 0.13, -0.18, 0.060), (sx * 0.13, -0.28, 0.050), f"Bone.012.{s}.001", True)
    # hind leg
    BONES[f"Bone.022.{s}"] = ((0, 0.28, 0.45), (sx * 0.155, 0.28, 0.38), "Bone", False)
    BONES[f"Bone.023.{s}"] = ((sx * 0.155, 0.28, 0.38), (sx * 0.155, 0.37, 0.19), "Bone", True)
    BONES[f"Bone.024.{s}"] = ((sx * 0.155, 0.37, 0.19), (sx * 0.155, 0.30, 0.075), f"Bone.023.{s}", True)
    BONES[f"Bone.025.{s}"] = ((sx * 0.155, 0.30, 0.075), (sx * 0.155, 0.28, 0.05), f"Bone.024.{s}", True)
    BONES[f"Bone.026.{s}"] = ((sx * 0.155, 0.22, 0.05), (sx * 0.155, 0.13, 0.045), f"Bone.025.{s}", True)
# tail
BONES["Bone.022.R.001"] = ((0, 0.28, 0.46), (0, 0.40, 0.44), "Bone", False)
prev = "Bone.022.R.001"
for i, (y, z) in enumerate(TAIL_JOINTS):
    name = f"Bone.{30 + i:03d}"
    BONES[name] = ((0, TAIL_JOINTS[i - 1][0] if i else 0.42, TAIL_JOINTS[i - 1][1] if i else 0.45), (0, y, z), prev, True)
    prev = name

arm = bpy.data.armatures.new("Rig")
rig = bpy.data.objects.new("Kitty_Bones", arm)
bpy.context.scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="EDIT")
order = sorted(BONES, key=lambda n: 0 if BONES[n][2] is None else 1 + 0)  # make sure parents exist first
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

# automatic weights for the smooth body
bpy.ops.object.select_all(action="DESELECT")
mesh_obj.select_set(True)
rig.select_set(True)
bpy.context.view_layer.objects.active = rig
try:
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    print("DONE auto weights")
except Exception as e:
    print("ERROR auto weights", e)
    raise

me = mesh_obj.data
tags = me.attributes["tag"].data

def only_group(vi, name):
    v = me.vertices[vi]
    for g in list(v.groups):
        mesh_obj.vertex_groups[g.group].remove([vi])
    if name not in mesh_obj.vertex_groups:
        mesh_obj.vertex_groups.new(name=name)
    mesh_obj.vertex_groups[name].add([vi], 1.0, "REPLACE")

FIX = {TAGS["eyeL"]: "Bone.004.L.001", TAGS["eyeR"]: "Bone.004.R.001",
       TAGS["lidL"]: "Bone.004.L.011", TAGS["lidR"]: "Bone.004.R.011",
       TAGS["clawFL"]: "Bone.014.L", TAGS["clawFR"]: "Bone.014.R",
       TAGS["clawHL"]: "Bone.026.L", TAGS["clawHR"]: "Bone.026.R",
       TAGS["mouth"]: "Bone.002", TAGS["tongue"]: "Bone.002"}
for vi, v in enumerate(me.vertices):
    t = tags[vi].value
    if t in FIX:
        only_group(vi, FIX[t])
# the ears belong to their own bones
for vi, v in enumerate(me.vertices):
    if tags[vi].value != 0:
        continue
    x, y, z = v.co
    if z > 1.10 and abs(x) > 0.05:
        side = "L" if x > 0 else "R"
        # blend from the head at the root of the ear to the ear tip
        k = min(1.0, max(0.0, (z - 1.08) / 0.12))
        if k > 0:
            for g in mesh_obj.vertex_groups:
                if g.name != f"Bone.004.{side}" and g.name != f"Bone.005.{side}":
                    try:
                        g.remove([vi])
                    except RuntimeError:
                        pass
            tip = min(1.0, max(0.0, (z - 1.20) / 0.22))
            mesh_obj.vertex_groups[f"Bone.005.{side}"].add([vi], 0.75 * tip, "REPLACE")
            mesh_obj.vertex_groups[f"Bone.004.{side}"].add([vi], 1.0 - 0.75 * tip, "REPLACE")

# make sure the mesh is parented to the rig (it is, by ARMATURE_AUTO) and save
os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(args.out))
print("DONE saved", args.out, "verts", len(me.vertices))
