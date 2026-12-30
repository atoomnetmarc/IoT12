# Packs STL files into one binary glTF file with a mesh per file.
#
# Usage: pack.py <folder with STL files> <output.glb>

import json
import pathlib
import struct
import sys

import numpy as np

STEP = 0.005  # mm, the positions are 16-bit multiples of this
CREASE = np.cos(np.radians(32))  # A sharper edge stays sharp
STL_TRIANGLE = np.dtype([("normal", "<3f4"), ("corners", "<9f4"), ("attribute", "<u2")])
SHORT, BYTE, UINT16, UINT32 = 5122, 5120, 5123, 5125
VERTICES, INDICES = 34962, 34963


def read_triangles(path):
    """Gives the points in steps and three point numbers per triangle."""
    raw = path.read_bytes()
    count = struct.unpack_from("<I", raw, 80)[0]
    corners = np.frombuffer(raw, STL_TRIANGLE, count, 84)["corners"].reshape(-1, 3)
    points, numbers = np.unique(np.round(corners.astype(float) / STEP).astype(np.int64), axis=0, return_inverse=True)
    return points, numbers.reshape(-1, 3)


def smooth_normals(points, triangles):
    """Drops empty triangles and gives a normal per corner, smooth except over a crease."""
    a, b, c = (points[triangles[:, i]] * STEP for i in range(3))
    weighted = np.cross(b - a, c - a)
    area = np.linalg.norm(weighted, axis=1)
    solid = area > 1e-9
    triangles, weighted = triangles[solid], weighted[solid]
    unit = weighted / area[solid][:, None]

    corners = triangles.reshape(-1)
    order = np.argsort(corners, kind="stable")
    starts = np.searchsorted(corners[order], np.arange(len(points) + 1))
    normals = np.empty((len(corners), 3))
    for start, end in zip(starts, starts[1:]):
        around = order[start:end]
        faces = around // 3
        normals[around] = ((unit[faces] @ unit[faces].T) > CREASE) @ weighted[faces]
    return triangles, normals / np.maximum(np.linalg.norm(normals, axis=1), 1e-12)[:, None]


class Glb:
    def __init__(self):
        self.data = bytearray()
        self.json = {
            "asset": {"version": "2.0"},
            "extensionsUsed": ["KHR_mesh_quantization"],
            "extensionsRequired": ["KHR_mesh_quantization"],
            "scene": 0,
            "scenes": [{"nodes": []}],
            "nodes": [], "meshes": [], "accessors": [], "bufferViews": [],
        }

    def add_array(self, array, target, component, kind, **more):
        """Adds an array and returns its accessor number."""
        self.data += bytes(-len(self.data) % 4)
        view = {"buffer": 0, "byteOffset": len(self.data), "byteLength": array.nbytes, "target": target}
        if array.ndim == 2:
            view["byteStride"] = array.strides[0]
        self.data += array.tobytes()
        self.json["bufferViews"].append(view)
        accessor = {"bufferView": len(self.json["bufferViews"]) - 1, "componentType": component, "count": len(array), "type": kind}
        self.json["accessors"].append(accessor | more)
        return len(self.json["accessors"]) - 1

    def add_mesh(self, name, vertices, indices):
        """Adds vertices with three position values and three normal values."""
        padded = np.pad(vertices[:, :3], ((0, 0), (0, 1))).astype("<i2")
        normals = np.pad(vertices[:, 3:], ((0, 0), (0, 1))).astype("i1")
        bounds = {"min": vertices[:, :3].min(0).tolist(), "max": vertices[:, :3].max(0).tolist()}
        wide = len(vertices) > 65535
        primitive = {
            "attributes": {
                "POSITION": self.add_array(padded, VERTICES, SHORT, "VEC3", **bounds),
                "NORMAL": self.add_array(normals, VERTICES, BYTE, "VEC3", normalized=True),
            },
            "indices": self.add_array(indices.astype("<u4" if wide else "<u2"), INDICES, UINT32 if wide else UINT16, "SCALAR"),
        }
        number = len(self.json["meshes"])
        self.json["meshes"].append({"name": name, "primitives": [primitive]})
        self.json["nodes"].append({"name": name, "mesh": number, "scale": [STEP] * 3})
        self.json["scenes"][0]["nodes"].append(number)

    def write(self, path):
        self.data += bytes(-len(self.data) % 4)
        self.json["buffers"] = [{"byteLength": len(self.data)}]
        text = json.dumps(self.json, separators=(",", ":")).encode()
        text += b" " * (-len(text) % 4)
        header = struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(self.data))
        chunk = lambda kind, data: struct.pack("<I4s", len(data), kind) + data
        path.write_bytes(header + chunk(b"JSON", text) + chunk(b"BIN\0", self.data))


source, output = map(pathlib.Path, sys.argv[1:])
glb = Glb()
total = 0
for path in sorted(source.glob("*.stl")):
    points, triangles = read_triangles(path)
    triangles, normals = smooth_normals(points, triangles)
    corners = np.hstack([points[triangles.reshape(-1)], np.round(normals * 127).astype(int)])
    vertices, indices = np.unique(corners, axis=0, return_inverse=True)
    glb.add_mesh(path.stem, vertices, indices.reshape(-1))
    total += len(triangles)
glb.write(output)
print(f"{total} triangles, {output.stat().st_size} bytes")
