#!/bin/bash
#
# Set the version prefix (YYYY.MM) in version.ini to the current year and month.
# The agent runs this script on a code change. When the month changes, the
# script resets Micro to 1. When the prefix is already correct, it does nothing.
# Only the human increases Micro.
# Usage: ./tools/bump-version.sh
#
# Copyright Marc Ketel
# SPDX-License-Identifier: Apache-2.0
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VERSION_FILE="$SCRIPT_DIR/../version.ini"

CURRENT_PREFIX="$(date +%Y.%m)"

FILE_PREFIX="$(sed -nE "s/.*product_version = ([0-9]{4}\.[0-9]{2})\.[0-9]+.*/\1/p" "$VERSION_FILE" | head -n 1)"

if [ -z "$FILE_PREFIX" ]; then
    echo "[ERROR] Could not read the YYYY.MM prefix from $VERSION_FILE"
    exit 1
fi

if [ "$CURRENT_PREFIX" = "$FILE_PREFIX" ]; then
    echo "The version prefix is already correct ($CURRENT_PREFIX)."
    exit 0
fi

# The month has changed: update product_version and reset Micro to 1.
sed -i -E "s/(product_version = )[0-9]{4}\.[0-9]{2}\.[0-9]+(.*)/\1${CURRENT_PREFIX}.1\2/" "$VERSION_FILE"

echo "Version prefix changed from $FILE_PREFIX to $CURRENT_PREFIX (Micro reset to 1)."
