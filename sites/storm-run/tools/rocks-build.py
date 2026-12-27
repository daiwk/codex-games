"""Prepare the Poly Haven scans with Blender 5 and cwebp.

Unpack the 1K glTF versions into DIR, including the textures/ subdirectory.
Name the glTF files like their asset IDs, with or without the _1k suffix.
blender -b --factory-startup --disable-autoexec -P tools/rocks-build.py -- DIR
"""
import pathlib
import subprocess
import sys

import bmesh
import bpy
from mathutils.kdtree import KDTree

root = pathlib.Path(sys.argv[sys.argv.index("--") + 1])
dest = pathlib.Path(__file__).resolve().parent.parent / "assets"
scans = {
    "rock_face_01": ("strata", 3400, 620, 1024),
    "rock_face_02": ("crag", 3400, 620, 1024),
    "boulder_01": ("block", 930, 170, 1024),
    "rock_09": ("shale", 112, 48, 512),
}


def bury_edges(mesh):
    # Both cliff scans have an open perimeter. Fold a thin rim of the scan
    # down into the hillside, retaining the photographed surface in front.
    bm = bmesh.new()
    bm.from_mesh(mesh)
    rim = [v.co.copy() for v in bm.verts if v.is_boundary]
    assert 0 < len(rim) < len(bm.verts) * .55
    tree = KDTree(len(rim))
    for i, co in enumerate(rim):
        tree.insert(co, i)
    tree.balance()
    height = max(v.co.z for v in bm.verts)
    for v in bm.verts:
        dist = tree.find(v.co)[2] / height
        fade = max(0., 1. - dist / .083) ** 2
        v.co.z -= fade * min(height * .68, max(0., v.co.z + height * .04))
        v.co.y += fade * height * .08
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()


bpy.ops.wm.read_factory_settings(use_empty=True)
for source, (label, near, far, resolution) in scans.items():
    gltf = next(root.glob(f"{source}*.gltf"))
    bpy.ops.import_scene.gltf(filepath=str(gltf), merge_vertices=True)
    scan = bpy.context.selected_objects[0]
    if label == "block":
        # The glTF has duplicated vertices along thousands of split normals.
        bm = bmesh.new()
        bm.from_mesh(scan.data)
        bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=.0001)
        bm.to_mesh(scan.data)
        bm.free()
        scan.data.update()
    for suffix, target in [("Near", near), ("Far", far)]:
        obj = scan.copy()
        obj.name = label + suffix
        obj.data = scan.data.copy()
        obj.data.materials.clear()
        bpy.context.collection.objects.link(obj)
        bpy.context.view_layer.objects.active = obj
        mod = obj.modifiers.new("Reduce", "DECIMATE")
        mod.ratio = min(1., target / len(obj.data.polygons))
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)
        assert len(obj.data.polygons) <= target + 5, (label, len(obj.data.polygons))
        if source.startswith("rock_face"):
            bury_edges(obj.data)
        for p in obj.data.polygons:
            p.use_smooth = True
        print(obj.name, len(obj.data.polygons), list(obj.dimensions))
    bpy.data.objects.remove(scan, do_unlink=True)
    for channel, quality in [("diff", 86), ("nor_gl", 83), ("arm", 75)]:
        size = resolution if channel != "arm" else resolution // 2
        src = root / "textures" / f"{source}_{channel}_1k.jpg"
        out = dest / f"rocks-{label}-{channel}.webp"
        subprocess.run(["cwebp", "-quiet", "-resize", str(size), str(size),
                        "-q", str(quality), str(src), "-o", str(out)], check=True)

bpy.ops.export_scene.gltf(filepath=str(dest / "rocks-outcrop.glb"),
                          export_format="GLB", export_materials="NONE",
                          export_texcoords=True, export_normals=True,
                          export_animations=False)
