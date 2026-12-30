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

3D characters that follow the mouse pointer, across a web page or the whole Windows desktop. For the web it is one JavaScript file with no dependencies.

**Any character can be made and imported**: describe one to an AI, or show it a photo, and it answers with a model file to import. Cats, a penguin and a slime are built in. [How to make one](#make-and-import-any-character)

![A cat following the pointer, jumping, pawing, rolling, dizzy, asleep, and a flock of cats](docs/demo.gif)

Each character is a rigged 3D model drawn with ink outlines in WebGL2. The gait is computed on every frame rather than played from a sprite sheet: each foot is planted on the page and stays there until the next step, so a character can turn to any heading without its feet sliding.

- Follows the pointer; sits, grooms and falls asleep when the pointer rests
- Paws at the pointer on click and rolls with the mouse wheel
- Clicks, links and text selection keep working; the canvas ignores pointer events
- Stays off on touch-only devices and when reduced motion is requested

## Make and import any character

The built-in characters are only a start. There are two ways to make another:

- **An AI chat**: for characters on four legs. One prompt is enough.
- **An AI that can run programs**, such as Claude Code: for any build: two legs, six, none, or wings. It writes a modelling script or drives Blender, and makes the mesh, the bones and the moves. Only a standing pose is required; the gait and the idle moves may be the character's own. The built-in penguin and slime come from such scripts.

### With an AI chat

Describe the character at the end of this prompt, or add a photo of one:

```text
Read https://cursor.jannchie.com/character-prompt.txt and follow it. The character I want: a chubby orange cat with folded ears
```

For an AI without web access, copy the [whole prompt](docs/character-prompt.txt) instead. The AI answers with a `.json` file.

### With Claude Code

Clone this repository, start Claude Code in it and describe the character. The [make-character-model](.claude/skills/make-character-model/SKILL.md) skill tells it how to build the model and check it from every side:

```text
Make a character: a small robot on two legs, with a round head and an antenna
```

### Importing it

Import the `.json` file, made either way, in the settings of the Windows app (0.1.3 or later) or on [the demo page](https://cursor.jannchie.com), or load it in code:

```js
const name = await CursorSprite.load('my-cat.json') // an address, a File or the text itself
CursorSprite.start({ coat: name })
```

[Model format](docs/model-format.md) describes everything in the `.json` file, for exporting a model of your own from 3D software as well.

### Examples

Models to import as they are. [The demo page](https://cursor.jannchie.com/?lang=en#examples) also puts them on the page with one click.

| Preview | Character | Build | Source | File |
|---|---|---|---|---|
| <img src="docs/examples/anoko.webp" height="110" alt="Anoko"> | Anoko | Four legs | Unofficial fan model, personal use only | [anoko.json](https://cursor.jannchie.com/models/anoko.json) |
| <img src="docs/examples/ginger.webp" height="110" alt="Ginger"> | Ginger | Four legs | Made for this project, personal use only | [ginger.json](https://cursor.jannchie.com/models/ginger.json) |
| <img src="docs/examples/faputa.webp" height="110" alt="Faputa"> | Faputa | Two legs and four arms; runs on all of them | Changed from [a model by DimitriyArts](https://sketchfab.com/3d-models/acadaa63eaa241ff81952352e3dca34b), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [faputa.json](https://cursor.jannchie.com/models/faputa.json) |
| <img src="docs/examples/maa.webp" height="110" alt="Maaa-san"> | Maaa-san | No legs; glides upright | Changed from [a model by Hasksoft](https://sketchfab.com/3d-models/maa-san-made-in-abyss-dd28e4eb4d6a4941beeb847e05d71664), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [maa.json](https://cursor.jannchie.com/models/maa.json) |
| <img src="docs/examples/bunbot.webp" height="110" alt="Bunbot"> | Bunbot | Two legs | Unofficial fan model, personal use only | [bunbot.json](https://cursor.jannchie.com/models/bunbot.json) |
| <img src="docs/examples/siren.webp" height="110" alt="Siren"> | Siren | No legs; dances when idle, and can bring two small mermaids | Unofficial fan model, personal use only | [siren.json](https://cursor.jannchie.com/models/siren.json) |

## Desktop app

Download the installer from [Releases](https://github.com/Jannchie/cursor-sprite/releases/latest). It requires 64-bit Windows 10 or later. The installer is not code-signed, so SmartScreen may show a warning on first run.

The characters walk over all windows without taking clicks or focus. Click the tray icon to choose who is out, up to 12 and any of them more than once, and to set the size and launch at startup. Updates come from GitHub Releases. The [examples](#examples) are included from 0.2.1 on. The interface is in English, Chinese, Japanese and Korean.

## Web page

Copy [`dist/cursor-sprite.js`](dist/cursor-sprite.js) into the site and start it:

```html
<script src="cursor-sprite.js"></script>
<script>
  const cat = CursorSprite.start({ size: 200 })
  // cat.stop() removes the character and its listeners
</script>
```

[Live demo](https://cursor.jannchie.com) of the web version.

| Option | Default | |
|---|---|---|
| `size` | `200` | Size of the character in CSS pixels |
| `coat` | `shorthair` | The character: `shorthair` (American Shorthair), `hachiware-kimera`, `penguin`, which goes on two legs and slides on its belly when in a hurry, or `slime`, which has no legs and hops. Hachiware Kimera comes in any colour: `hachiware-kimera#f0563a` |
| `count` | none | Number of characters, up to 30. They keep their distance and avoid one another on the way; `cat.count` can be changed at any time |
| `coats` | none | Characters for a mixed flock, dealt in turn, such as `['shorthair', 'hachiware-kimera']`. Set `cat.cast` to a list to say one by one who is there |
| `fidgets` | `true` | Let it make a move of its own now and then while the pointer rests |
| `sleepAfter` | `20000` | Milliseconds of rest before it falls asleep |
| `dizzyAfter` | `2` | Turns of the pointer around the character that make it dizzy; `0` never does |
| `footprints` | `false` | Leave footprints that fade after a few seconds |
| `shy` | `true` | While the focus is in a password field, turn its back on the field and cover its eyes. Only the kind of field is checked; what is typed is never read. Fields inside an iframe of another origin are not seen |
| `hideCursor` | `false` | Replace the system pointer with a dot |
| `contextMenu` | `false` | Keep the page's right-click menu. When off, the right button has a blow of its own; text fields keep their menu, and Shift + right-click always opens it |
| `friends` | `false` | Bring along those that belong to a character, such as the two mermaids of the siren. They follow it and dance with it, and are not counted; `cat.friends` can be changed at any time in a flock |
| `force` | `false` | Start even on touch devices or with reduced motion |

[`dist/cursor-sprite-classic.js`](dist/cursor-sprite-classic.js) holds the earlier cats, `black`, `white` and `tuxedo`, with the same API. When both files are loaded, all coats can share a flock.

The left, middle and right buttons each have a blow of their own, with changing trajectories, and the wheel rolls the character up. `cat.play(name)` requests a move and `cat.moves` lists them: `left`, `middle`, `right`, `roll`, `dizzy`, `sleep`, `purr`, `fall`, and those of the character, such as `groom` or `dance`. `cat.loading(true)` shows a spinner above the character. `cat.lookAway(true)` turns it away for anything else that is private, until `cat.lookAway(false)`.

## External resources

The interactions and their implementation draw heavily on [Cat cursor](https://www.catcursor.space/) by Bitan, a paid desktop app for Windows, macOS and Linux.

| Resource | Used for | License |
|---|---|---|
| [Cute Little Kitty](https://sketchfab.com/3d-models/4f9683c841424010aaeb36b069025667) by Diskette96 | The earlier cat: `dist/cursor-sprite-classic.js`, `dist/sticker-cat.*`, `orig_texture.png`, `uv.json`. The current cat has its own mesh and keeps this model's bone names. [Changes](assets/cute-little-kitty/CREDITS.md) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [Electron](https://www.electronjs.org), [electron-updater](https://www.electron.build), [Koffi](https://koffi.dev), [Vue](https://vuejs.org), [Roku UI](https://www.npmjs.com/package/@roku-ui/vue) | The desktop app | MIT; Roku UI: ISC |
| [Blender](https://www.blender.org) | Building the model and recording its poses; not shipped | GPL |
| [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas) | Drawing the frames of the earlier 2D cat; not shipped | MIT |

`dist/cursor-sprite.js` loads no external library, font or image at run time.

## License

The code is released under the [MIT License](LICENSE), with three exceptions:

- **The characters' likeness**: the character designs, `assets/hachiware-kimera/`, `models/` except the two files below, `docs/demo.gif` and the model data embedded in `dist/cursor-sprite.js` are not covered by the MIT License, and no permission to reuse them is granted, except that the files under [Examples](#examples) may be downloaded and imported for personal use.
- **Cute Little Kitty**: `assets/cute-little-kitty/`, the model in `dist/cursor-sprite-classic.js`, `dist/sticker-cat.*`, `orig_texture.png`, `uv.json` are, or derive from, [Cute Little Kitty](https://sketchfab.com/3d-models/4f9683c841424010aaeb36b069025667) by Diskette96, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [CREDITS](assets/cute-little-kitty/CREDITS.md).
- **Faputa and Maaa-san**: `models/faputa.json` is changed from [a model by DimitriyArts](https://sketchfab.com/3d-models/acadaa63eaa241ff81952352e3dca34b) and `models/maa.json` from [a model by Hasksoft](https://sketchfab.com/3d-models/maa-san-made-in-abyss-dd28e4eb4d6a4941beeb847e05d71664), both under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): meshes and colours adjusted, bones and moves added. The characters belong to the creators of Made in Abyss.
