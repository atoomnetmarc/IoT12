# Runs in Blender: reduces the number of triangles of the small parts.

import pathlib

import bpy

BUILD = pathlib.Path("../build/model")
RATIO = {
    "gx12": 0.35, "pcb": 0.3, "chip": 0.22, "black": 0.4, "smd": 0.35, "capacitor": 0.3, "varistor": 0.25,
    "speaker": 0.4, "metal": 0.4, "jst": 0.6, "psu": 0.7, "smdcap": 0.4, "led": 0.5, "tft": 0.8,
}
SAME_POINT = 0.003  # mm

for source in sorted((BUILD / "full").glob("*.stl")):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.wm.stl_import(filepath=str(source))
    part = bpy.context.selected_objects[0]
    bpy.context.view_layer.objects.active = part
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=SAME_POINT)
    bpy.ops.object.mode_set(mode="OBJECT")
    if source.stem in RATIO:
        modifier = part.modifiers.new("decimate", "DECIMATE")
        modifier.ratio = RATIO[source.stem]
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    bpy.ops.wm.stl_export(filepath=str(BUILD / "small" / source.name), export_selected_objects=True)
