#!/bin/sh
# Put the site in demo/dist from the results of build.sh.
set -eu

cd "$(dirname "$0")"
emulator=build/emulator/www
firmware=build/pio/demo

rm -rf dist
cp -r www dist
mkdir -p dist/emulator dist/three/addons
cp -r "$emulator/pkg" "$emulator/vendor" "$emulator/cosim.js" dist/emulator/
rm -f dist/emulator/pkg/.gitignore
cp build/three/build/three.core.js build/three/build/three.module.js build/three/LICENSE dist/three/
for addon in controls/OrbitControls environments/RoomEnvironment geometries/RoundedBoxGeometry \
  loaders/GLTFLoader renderers/CSS3DRenderer utils/BufferGeometryUtils utils/SkeletonUtils; do
  mkdir -p "dist/three/addons/$(dirname $addon)"
  cp "build/three/examples/jsm/$addon.js" "dist/three/addons/$addon.js"
done

# Flash image: the offsets come from the partition table
image=dist/firmware.bin
head -c 65536 /dev/zero | tr '\0' '\377' > $image
put() { dd if="$1" of=$image bs=4096 seek=$(($2 / 4096)) conv=notrunc status=none; }
put $firmware/bootloader.bin 0x1000
put $firmware/partitions.bin 0x8000
put build/nvs.bin 0x9000
put $firmware/firmware.bin 0x10000
sed -n 's/^product_version *= *//p' ../firmware/version.ini | tr -d '\n' > dist/version.txt
