#!/bin/sh
# Make www/assets/iot12.glb from the FreeCAD assembly. Needs FreeCAD, Blender and NumPy.
set -eu

cd "$(dirname "$0")"
build=../build/model
rm -rf $build
mkdir -p $build/full $build/small

"${FREECAD:-freecadcmd}" -c "exec(open('mesh.py').read())"
"${BLENDER:-blender}" --background --python-exit-code 1 --python decimate.py
"${PYTHON:-python3}" pack.py $build/small ../www/assets/iot12.glb
