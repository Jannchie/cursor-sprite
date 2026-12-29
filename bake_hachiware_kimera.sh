#!/usr/bin/env bash
# Build the Hachiware Kimera blend (if missing), bake it into build/hachiware-kimera, then pack it into dist/cursor-sprite.js.
B="${BLENDER:-/c/Program Files (x86)/Steam/steamapps/common/Blender/blender.exe}"
if [ "$1" = "--model" ] || [ ! -f assets/hachiware-kimera/hachiware-kimera.blend ]; then
  "$B" -b -P src/3d/hachiware_kimera_build.py -- --out assets/hachiware-kimera/hachiware-kimera.blend | grep -E '^DONE|Error|Traceback'
fi
"$B" -b -P src/3d/bake_hachiware_kimera.py -- --out build/hachiware-kimera | grep -E '^DONE|Error|Traceback' && node src/3d/pack.mjs build/hachiware-kimera hachiware-kimera
