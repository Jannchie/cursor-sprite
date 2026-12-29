#!/usr/bin/env bash
# Build the Mochi blend (if missing), bake it into build/mochi, then pack it into dist/cursor-sprite.js.
B="${BLENDER:-/c/Program Files (x86)/Steam/steamapps/common/Blender/blender.exe}"
if [ "$1" = "--model" ] || [ ! -f assets/mochi/mochi.blend ]; then
  "$B" -b -P src/3d/mochi_build.py -- --out assets/mochi/mochi.blend | grep -E '^DONE|Error|Traceback'
fi
"$B" -b -P src/3d/bake_mochi.py -- --out build/mochi | grep -E '^DONE|Error|Traceback' && node src/3d/pack.mjs build/mochi mochi
