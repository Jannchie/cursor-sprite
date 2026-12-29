"""Build the original chibi cat model "Hachiware Kimera" from a signed distance field.

blender -b -P src/3d/hachiware_kimera_build.py -- --out assets/hachiware-kimera/hachiware-kimera.blend

White round cat: wide head with cheek tufts, leaf-shaped
ears, chubby limbs, fat mint claws and a short flame of a tail. Every part is a distance
function; parts melt together by their own amount, so joins are soft where the drawing has
no line and the tufts stay sharp. Skin weights come from the same distances.
The face, the cap and the ear folds are not modelled: the shader inks them (see FACE in bake_hachiware_kimera.py).
The bones follow the conventions of bake.py (model faces -Y, floor z = 0, same bone names).

Vertex attributes: "area" how much a vertex belongs to the tail (up to 1) or to an ear (down to -1); "claw" 0 = skin, 1..3 = which claw.
"""
import argparse
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

ap = argparse.ArgumentParser()
ap.add_argument("--out", default="assets/hachiware-kimera/hachiware-kimera.blend")
ap.add_argument("--voxel", type=float, default=0.019)
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])

bpy.ops.wm.read_factory_settings(use_empty=True)
V = Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sculpt import LEG_X, Body  # noqa: E402

EYE_X, EYE_Z = 0.185, 0.985
body = Body()
TAIL_JOINTS = body.tail_joints
verts, faces, groups, rigid, area, claw_of = body.mesh(args.voxel)

mesh = bpy.data.meshes.new("Kitty_Poly")
mesh.from_pydata(verts, [], faces)
mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
mesh.attributes.new("area", "FLOAT", "POINT").data.foreach_set("value", area)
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
