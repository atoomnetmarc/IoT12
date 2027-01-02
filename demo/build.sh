#!/bin/sh
# Build the browser demo in demo/dist. Set PIO to use another PlatformIO command.
set -eu

EMULATOR_VERSION=1.7.0
EMULATOR_SHA256=de48ea776db8b91761fbb6391e6da060d19b20170d7da05eba759cfac81702b1
THREE_VERSION=0.188.0
THREE_SHA256=6a831e501974e52888e996ef7f02dd6e4d964e469717f3171249a14049d8b8d9
NVS_GENERATOR_VERSION=0.4.0
NVS_SIZE=0x5000 # From the partition table

cd "$(dirname "$0")"
mkdir -p build
build=$PWD/build

# Firmware, with the settings from nvs.csv
# Keep the home directory of the builder out of the firmware
export PLATFORMIO_BUILD_FLAGS="-ffile-prefix-map=$HOME=~"
PLATFORMIO_BUILD_DIR="$build/pio" "${PIO:-pio}" run -d "../firmware/Main processor" -e demo
[ -d build/venv ] || python3 -m venv build/venv
build/venv/bin/pip install --quiet "esp-idf-nvs-partition-gen==$NVS_GENERATOR_VERSION"
build/venv/bin/python -m esp_idf_nvs_partition_gen generate nvs.csv build/nvs.bin $NVS_SIZE

# Emulator
archive=build/esp-emu-$EMULATOR_VERSION-wasm.tar.gz
[ -f "$archive" ] || curl -fsSL -o "$archive" \
  "https://github.com/espressif/esp-emulator/releases/download/v$EMULATOR_VERSION/$(basename "$archive")"
echo "$EMULATOR_SHA256  $archive" | sha256sum -c -
mkdir -p build/emulator
tar xzf "$archive" -C build/emulator --strip-components=1

# Three.js
three=build/three-$THREE_VERSION.tgz
[ -f "$three" ] || curl -fsSL -o "$three" "https://registry.npmjs.org/three/-/three-$THREE_VERSION.tgz"
echo "$THREE_SHA256  $three" | sha256sum -c -
mkdir -p build/three
tar xzf "$three" -C build/three --strip-components=1

# Site
./assemble.sh
