#!/usr/bin/env bash
# Bake the Blender model into build/kitty, then pack it into dist/cursor-sprite-classic.js.
B="${BLENDER:-/c/Program Files (x86)/Steam/steamapps/common/Blender/blender.exe}"
"$B" -b -P src/3d/bake.py -- --out build/kitty "$@" | grep -E '^DONE|Error|Traceback' && node src/3d/pack.mjs build/kitty kitty dist/cursor-sprite-classic.js
