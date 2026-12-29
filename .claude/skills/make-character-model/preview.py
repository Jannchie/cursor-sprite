"""Check a model file and draw the cat from six sides.

uv run .claude/skills/make-character-model/preview.py models/my-cat.json --out preview.png
"""
# /// script
# requires-python = ">=3.10"
# dependencies = ["playwright"]
# ///
import argparse
import json
import pathlib
import sys

from playwright.sync_api import sync_playwright

DRAW = """async (file) => {
  try {
    const name = CursorSprite.bases[file.name] || CursorSprite.clan[file.name] ? file.name + '-preview' : file.name
    const kind = CursorSprite.clan[await CursorSprite.load({ ...file, name })]
    const view = kind.createView(200, 1.5, name), pose = new Float32Array(CursorSprite.size)
    for (const [clip, heading] of [['stand', 0.7], ['stand', 1.57], ['stand', -2.2], ['sit', 2.3], ['sleep', 0.7], ['stand', 0]]) {
      kind.sample(pose, clip, 0.5)
      view.draw(pose, heading, {}, { shut: kind.shutness(pose) })
      const c = document.createElement('canvas')
      c.width = view.canvas.width
      c.height = view.canvas.height
      c.style.width = '490px'
      c.getContext('2d').drawImage(view.canvas, 0, 0)
      document.body.append(c)
    }
  } catch (e) { return String(e.message || e) }
}"""

args = argparse.ArgumentParser(description=__doc__)
args.add_argument("model", type=pathlib.Path)
args.add_argument("--out", type=pathlib.Path, default=pathlib.Path("preview.png"))
args = args.parse_args()
kitty = pathlib.Path(__file__).resolve().parents[3] / "dist" / "cursor-sprite.js"

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome")
    page = browser.new_page(viewport={"width": 1500, "height": 1000})
    page.set_content('<body style="margin:0;background:#a9c9bd">')
    page.add_script_tag(path=str(kitty))
    wrong = page.evaluate(DRAW, json.loads(args.model.read_text(encoding="utf8")))
    if not wrong:
        page.screenshot(path=str(args.out))
    browser.close()
if wrong:
    sys.exit(wrong)
print(f"{args.model} loads; see {args.out}")
