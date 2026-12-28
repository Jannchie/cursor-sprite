<p align="center">
  <h1 align="center">Cursor Sprite</h1>
  <p align="center">
    English · <a href="README.zh.md">中文</a> · <a href="README.ja.md">日本語</a>
  </p>
  <p align="center">
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="license" /></a>
    <a href="https://harl.jannchie.com/u/jannchie?project=cursor-sprite"><img src="https://harl.jannchie.com/badge/jannchie/tokens.svg?project=cursor-sprite&amp;range=all" alt="Harness Tokens" /></a>
    <a href="https://harl.jannchie.com/u/jannchie?project=cursor-sprite"><img src="https://harl.jannchie.com/badge/jannchie/cost.svg?project=cursor-sprite&amp;range=all" alt="Harness Cost" /></a>
    <a href="https://harl.jannchie.com/u/jannchie?project=cursor-sprite"><img src="https://harl.jannchie.com/badge/jannchie/hours.svg?project=cursor-sprite&amp;range=all" alt="Harness Time" /></a>
  </p>
</p>

A cat that follows the mouse pointer, across a web page or the whole Windows desktop. For the web it is one JavaScript file with no dependencies.

![Sitting, pawing, standing and sleeping](docs/hero.webp)

The cat is a rigged 3D model drawn with ink outlines in WebGL2. Its gait is computed on every frame rather than played from a sprite sheet: each paw is planted on the page and stays there until the next step, so the cat can turn to any heading without its feet sliding.

- Follows the pointer; sits, grooms and falls asleep when the pointer rests
- Paws at the pointer on click and rolls with the mouse wheel
- Clicks, links and text selection keep working; the canvas ignores pointer events
- Stays off on touch-only devices and when reduced motion is requested

## Desktop app

Download the installer from [Releases](https://github.com/Jannchie/cursor-sprite/releases/latest). It requires 64-bit Windows 10 or later. The installer is not code-signed, so SmartScreen may show a warning on first run.

The cat walks over all windows without taking clicks or focus. Click the tray icon to choose among four cats and set the size, the number of cats (up to 12) and launch at startup. Updates come from GitHub Releases. The interface is in Chinese.

## Web page

Copy [`dist/kitty.js`](dist/kitty.js) into the site and start it:

```html
<script src="kitty.js"></script>
<script>
  const cat = StickerCat.start({ size: 200 })
  // cat.stop() removes the cat and its listeners
</script>
```

[Live demo](https://cursor.jannchie.com) of the web version.

| Option | Default | |
|---|---|---|
| `size` | `200` | Size of the cat in CSS pixels |
| `coat` | `shorthair` | The cat: `shorthair` (American Shorthair), or `kimera`. Kimera comes in any colour: `kimera#f0563a` |
| `count` | none | Number of cats, up to 30. They keep their distance and avoid one another on the way; `cat.count` can be changed at any time |
| `coats` | none | Cats for a mixed flock, dealt in turn, such as `['shorthair', 'kimera']` |
| `sleepAfter` | `20000` | Milliseconds of rest before it falls asleep |
| `dizzyAfter` | `2` | Turns of the pointer around the cat that make it dizzy; `0` never does |
| `hideCursor` | `false` | Replace the system pointer with a dot |
| `contextMenu` | `false` | Keep the page's right-click menu. When off, the right button is the cat's other paw; text fields keep their menu, and Shift + right-click always opens it |
| `force` | `false` | Start even on touch devices or with reduced motion |

[`dist/kitty-classic.js`](dist/kitty-classic.js) holds the earlier cats, `black`, `white` and `tuxedo`, with the same API. When both files are loaded, all coats can share a flock.

`cat.play(name)` requests a move: `groom`, `stretch`, `meow`, `purr` or `fall`. `cat.loading(true)` shows a spinner above the cat.

### Your own cat

`StickerCat.load(file)` takes in a model file and returns its name for `coat` or `coats`. [Model format](docs/model-format.md) describes the file and how to make one from a recipe without 3D software; the [make-cat-model](.claude/skills/make-cat-model/SKILL.md) skill lets Claude Code do it from a description. [`dist/crowd.html`](dist/crowd.html) is a page for trying out cats and model files.

## External resources

The interactions and their implementation draw heavily on [Cat cursor](https://www.catcursor.space/) by Bitan, a paid desktop app for Windows, macOS and Linux.

| Resource | Used for | License |
|---|---|---|
| [Cute Little Kitty](https://sketchfab.com/3d-models/4f9683c841424010aaeb36b069025667) by Diskette96 | The earlier cat: `dist/kitty-classic.js`, `dist/sticker-cat.*`, `orig_texture.png`, `uv.json`. The current cat has its own mesh and keeps this model's bone names. [Changes](assets/cute-little-kitty/CREDITS.md) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [Electron](https://www.electronjs.org), [electron-updater](https://www.electron.build), [Koffi](https://koffi.dev), [Vue](https://vuejs.org), [Roku UI](https://www.npmjs.com/package/@roku-ui/vue) | The desktop app | MIT; Roku UI: ISC |
| [Blender](https://www.blender.org) | Building the model and recording its poses; not shipped | GPL |
| [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas) | Drawing the frames of the earlier 2D cat; not shipped | MIT |

`dist/kitty.js` loads no external library, font or image at run time.

## License

The code is released under the [MIT License](LICENSE), with two exceptions:

- **The cat's likeness**: the character design, `assets/mochi/`, `models/`, `docs/hero.webp` and the model data embedded in `dist/kitty.js` are not covered by the MIT License, and no permission to reuse them is granted.
- **Cute Little Kitty**: `assets/cute-little-kitty/`, the model in `dist/kitty-classic.js`, `dist/sticker-cat.*`, `orig_texture.png`, `uv.json` are, or derive from, [Cute Little Kitty](https://sketchfab.com/3d-models/4f9683c841424010aaeb36b069025667) by Diskette96, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [CREDITS](assets/cute-little-kitty/CREDITS.md).
