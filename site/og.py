"""Draw the pictures for link previews: characters after the pointer.

site/public/og/<language>.png, 1200 x 630, are for the website. docs/social-preview.png, 1280 x 640, is for the repository;
GitHub takes it only by hand, under Settings > General > Social preview.

uv run site/og.py

Needs Chrome, and the engine in dist. Run it again when the characters in it have changed.
"""
# /// script
# requires-python = ">=3.10"
# dependencies = ["playwright", "pillow"]
# ///
import io
import pathlib

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
LINES = {
    "en": "3D pets that chase your pointer",
    "zh": "追着鼠标跑的 3D 宠物",
    "ja": "マウスを追いかける 3D ペット",
    "ko": "마우스를 쫓아다니는 3D 펫",
}
# coat, clip, how far through it, heading in radians (0 is to the right, a quarter turn faces the viewer), size, and where the middle of its feet stands
CAST = [
    ("black", "sit", 0.5, 0.85, 330, 395, 440),
    ("penguin", "stand", 0.3, 0.75, 370, 640, 452),
    ("slime", "stand", 0.25, 0.9, 400, 118, 470),
    ("hachiware-kimera", "meow", 0.4, 0.8, 480, 268, 648),
    ("ginger", "pawR", 0.3, 0.75, 440, 520, 640),
    ("shorthair", "pawL", 0.36, 0.62, 560, 800, 634),
]
PAGE = """<!doctype html><meta charset="utf-8"><style>
body { margin: 0; width: 1200px; height: 630px; overflow: hidden; position: relative; background: #ececec radial-gradient(#cfcfcf 1.6px, transparent 2.2px) 0 0 / 48px 34px; font-family: 'HarmonyOS Sans SC', 'HarmonyOS Sans', 'Yu Gothic UI', 'Malgun Gothic', system-ui, sans-serif; color: #1b1b1b }
:lang(ja) { font-family: 'HarmonyOS Sans', 'Yu Gothic UI', 'Hiragino Sans', sans-serif } :lang(ko) { font-family: 'HarmonyOS Sans', 'Malgun Gothic', sans-serif } :lang(ko) p { font-weight: 700 }
svg, canvas, p { position: absolute } canvas, .arrow { filter: drop-shadow(0 2px 3px rgb(0 0 0 / 22%)) }
.name { left: 0; top: 0; width: 1200px; height: 220px; overflow: visible; font: 700 132px 'HarmonyOS Sans SC', 'HarmonyOS Sans', sans-serif; letter-spacing: -4px; fill: #1b1b1b; stroke: #fff; stroke-width: 20px; stroke-linejoin: round; paint-order: stroke; filter: drop-shadow(0 2px 2px rgb(0 0 0 / 22%)) }
p { left: 60px; top: 172px; margin: 0; font-size: 36px; font-weight: 500; line-height: 1.3 }
.arrow { left: 1000px; top: 300px; width: 144px; height: 210px; overflow: visible }
</style><svg class="name"><text x="54" y="138">Cursor Sprite</text></svg><p></p>
<svg class="arrow" viewBox="0 0 13 19"><path d="M0 0v16.5l3.9-3.7 2.6 6 2.7-1.2-2.6-5.9h5.3z" fill="#1b1b1b" stroke="#fff" stroke-width="1.5" stroke-linejoin="round" paint-order="stroke"/></svg>"""
DRAW = """async (cast) => {
  await CursorSprite.ready
  for (const [coat, clip, at, heading, size, x, y] of cast) {
    const kind = CursorSprite.clan[coat], view = kind.createView(CursorSprite.unitOf(size), 2, coat), pose = new Float32Array(kind.size)
    kind.sample(pose, clip, at)
    view.draw(pose, heading, {}, { shut: kind.shutness(pose) })
    const { width: w, height: h } = view.canvas, own = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = own.getContext('2d')
    g.drawImage(view.canvas, 0, 0)
    const { data } = g.getImageData(0, 0, w, h)
    let l = w, r = 0, b = 0
    for (let i = 3, n = 0; i < data.length; i += 4, n++) if (data[i] > 8) { l = Math.min(l, n % w); r = Math.max(r, n % w); b = Math.max(b, (n / w) | 0) }
    own.style.cssText = `width:${w / 2}px;height:${h / 2}px;left:${x - (l + r) / 4}px;top:${y - b / 2}px`
    document.body.append(own)
    view.dispose()
  }
}"""

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome")
    page = browser.new_page(viewport=dict(width=1200, height=630), device_scale_factor=2)
    page.set_content(PAGE)
    for name in ("cursor-sprite", "cursor-sprite-classic"):
        page.add_script_tag(path=ROOT / "dist" / f"{name}.js")
    page.evaluate("async (text) => { await CursorSprite.load(text) }", (ROOT / "models" / "ginger.json").read_text(encoding="utf8"))
    page.evaluate(DRAW, CAST)
    out = ROOT / "site" / "public" / "og"
    out.mkdir(exist_ok=True)

    def shoot(file, lang, line, size=(1200, 630)):
        page.evaluate("([lang, line]) => { document.documentElement.lang = lang; document.querySelector('p').textContent = line }", [lang, line])
        shot = Image.open(io.BytesIO(page.screenshot())).convert("RGB").resize(size, Image.LANCZOS)
        shot.quantize(256, dither=Image.Dither.NONE).save(file, optimize=True)
        print(file, file.stat().st_size // 1024, "KB")

    for lang, line in LINES.items():
        shoot(out / f"{lang}.png", lang, line)
    page.set_viewport_size(dict(width=1280, height=640))
    page.add_style_tag(content="body { width: 1280px; height: 640px } body > :not(style) { translate: 40px 10px }")
    shoot(ROOT / "docs" / "social-preview.png", "en", LINES["en"], (1280, 640))
    browser.close()
