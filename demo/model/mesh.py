# Runs in FreeCAD: writes one STL file per material, in the coordinates of the assembly.

import FreeCAD
import Mesh
import MeshPart

ASSEMBLY = "../../3d/Case.FCStd"
OUTPUT = "../build/model/full/"
ANGULAR_DEFLECTION = 0.45
DEFLECTION = 0.15  # mm
FINE_DEFLECTION = {"case": 0.08, "lid": 0.12, "gx12": 0.06, "socket": 0.1, "switch": 0.06, "speaker": 0.08, "tft": 0.1}
SKIPPED = [14, 184, 185, 186]

# The number of a part is its position in the assembly tree. Check these numbers when the assembly changes.
MATERIAL_BY_NUMBER = [
    (range(168, 171), "lid"), (range(171, 184), "case"), (range(187, 188), "clamp"), (range(188, 195), "bracket"),
    (range(0, 1), "socket"), (range(1, 2), "gx12"), (range(2, 3), "speaker"), (range(3, 4), "switch"),
    (range(161, 162), "tft"), (range(164, 168), "screw"), (range(154, 155), "pcb"),
]
MATERIAL_BY_NAME = [
    ("JST", "jst"), ("IDC", "black"), ("PinHeader", "black"), ("PinSocket", "black"), ("CP_Elec", "capacitor"),
    ("LED_", "led"), ("Relay", "relay"), ("RV_Disc", "varistor"),
]
OTHER_BY_NUMBER = [
    (range(143, 144), "black"), (range(150, 151), "black"), (range(4, 11), "black"), (range(12, 25), "psu"),
]


def find(table, matches):
    return next((material for key, material in table if matches(key)), None)


def material_of(number, label, path):
    return (
        find(MATERIAL_BY_NUMBER, lambda numbers: number in numbers)
        or ("pcb" if label.endswith("PCB") or "PCB0" in label else None)
        or find(MATERIAL_BY_NAME, lambda name: name in path)
        or find(OTHER_BY_NUMBER, lambda numbers: number in numbers)
        or ("smd" if "R_" in path else "smdcap" if "C_" in path else None)
        or ("metal" if number in (131, 132) else "chip")
    )


def parts(item, placement, path):
    """Gives each solid part below an item with its placement and its path in the tree."""
    kind = item.TypeId
    if kind in ("App::Part", "App::DocumentObjectGroup"):
        inner = placement.multiply(item.Placement) if kind == "App::Part" else placement
        for child in item.Group:
            yield from parts(child, inner, path + [item.Label])
        return
    if kind == "Sketcher::SketchObject" or (kind.startswith("PartDesign::") and kind != "PartDesign::Body"):
        return
    shape = getattr(item, "Shape", None)
    if shape and not shape.isNull() and shape.Faces:
        yield item, placement, "/".join(path)


document = FreeCAD.openDocument(ASSEMBLY)
roots = [item for item in document.Objects if not item.InList]
found = [part for root in roots for part in parts(root, FreeCAD.Placement(), [])]

meshes = {}
for number, (item, placement, path) in enumerate(found):
    if number in SKIPPED or not item.Visibility:
        continue
    material = material_of(number, item.Label, path)
    shape = item.Shape.copy()
    shape.Placement = placement.multiply(shape.Placement)
    mesh = MeshPart.meshFromShape(
        Shape=shape,
        LinearDeflection=FINE_DEFLECTION.get(material, DEFLECTION),
        AngularDeflection=ANGULAR_DEFLECTION,
    )
    meshes.setdefault(material, Mesh.Mesh()).addMesh(mesh)

for material, mesh in meshes.items():
    mesh.write(f"{OUTPUT}{material}.stl")
