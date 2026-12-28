# Model format `cursor-sprite/1`

A cat is one JSON file: a complete model, or a short [recipe](#recipes) from which the model is built on loading. It holds data only, no code. `StickerCat.load()` checks the whole file and either takes it in or throws an error that lists what is wrong.

```js
const name = await StickerCat.load('ginger.json') // an address, the text itself, a File or Blob, or the parsed object
StickerCat.start({ coat: name })                  // or among others: { count: 6, coats: [name, 'shorthair', 'kimera'] }
```

`dist/crowd.html` accepts model files by file picker or drag and drop, as does <https://cursor.jannchie.com>. Words or a code fence around the JSON do no harm.

There are two ways to make a cat: write a [recipe](#recipes), which needs no 3D software and which an AI can do from [this prompt](cat-prompt.txt), or export a mesh from any 3D tool in the layout below.

## Space

The cat faces −Y, up is +Z, and the paws stand on z = 0. x runs from side to side.

| | Kimera |
|---|---|
| Height, with ears | 1.5 (0.7 to 1.9 is accepted) |
| Eyes | x ±0.196, z 0.985 |
| Middle of the head | z 0.945 |
| Front paws, hind paws | x ±0.175, x ±0.205 |
| Limits | x within ±0.9, y from −0.9 to 1.3 |

## Required fields

| Field | Content |
|---|---|
| `format` | `"cursor-sprite/1"` |
| `name` | 1–32 lowercase letters, digits or dashes. `shorthair`, `kimera`, `black`, `white` and `tuxedo` are taken |
| `title`, `author`, `license` | Text |
| `count` | Number of vertices, up to 65535 |

The mesh is little-endian binary in base64:

| Field | Per vertex | Scale |
|---|---|---|
| `pos` | 3 × int16 | value × 8192 |
| `nor` | 3 × int16 | value × 32767 |
| `tex` | 2 × int16 | value × 32767. First: 1 on the tail, −1 on the ears, 0 elsewhere; the first two take the `mark` colour. Second: number of the claw (1 to 4) ÷ 4, 0 elsewhere |
| `paint` | 3 × int16 | base colour, value × 4096 |
| `bone` | 4 × uint8 | bone numbers |
| `weight` | 4 × uint8 | must add up to 255 |

`tris` holds three uint16 to a triangle.

## Optional fields

A field that is left out is borrowed from Kimera, so `dist/kitty.js` has to be loaded first.

| Field | Content |
|---|---|
| `joints` | `{ name: [x, y, z] }`: joints that sit elsewhere than in Kimera. The borrowed moves are adapted. Names: `hips`, `chest`, `head`, `jaw`, `tail1`–`tail7`, `earL`, `earL2`, `earR`, `earR2`, and `HL`, `HR`, `FL`, `FR`, each also with `knee` and `foot` |
| `style` | How it moves, see below |
| `look` | The face and markings, see below. Without it the cat has no drawn face |
| `ink`, `line`, `lash` | Colours of the outline, inner lines and lashes, as three numbers from 0 to 1 |
| `reach`, `pivot`, `top`, `mouthpos` | How far a paw reaches, the turning point, the top of the head and the mouth |

A skeleton of its own needs all of `parents`, `rig`, `head`, `lids`, `bind`, `home`, `closed`, `stream` and `clips`, with every clip that Kimera has.

### `style`

Factors from 0.4 to 2, where 1 is Kimera: `step` (length of a step), `beat` (rate of steps), `bounce`, `lean`, `tail`, `ears`, `tempo` (speed of moves). `moves` lists what it does when idle: `groom`, `stretch`, `meow`.

### `look`

Colours are three numbers from 0 to 1 in a model file, and `#rrggbb` in a recipe.

| Field | Content |
|---|---|
| `mark`, `fur`, `tongue` | Colours. Required, as are the next six |
| `eye`, `eyeSize` | `[x, z]` of the eye, and its half width and half height |
| `mouth` | Height of the mouth |
| `axis`, `round`, `capMiddle` | The y of the axis through the head, the radius at which the face is drawn, and the z from which the angles of `cap` are measured. The defaults fit a head like Kimera's |
| `iris` | Colour of the iris, with a round pupil. Without it the eye is a scribble of ink |
| `sly` | 0 to 1: how far the upper lids slant. Default 1 |
| `muzzle` | `grin` (default) or `small`, a nose with a closed mouth |
| `nose` | Colour of the nose of the `small` muzzle; default `tongue` |
| `inner` | Inside of the ears: `{ colour, at: [x, z], size: [x, z], lean }` |
| `toes` | `true` draws lines between the toes |
| `cap` | Edge of the coloured cap on the head: 2–24 of `[azimuth, degrees]`, azimuths rising |
| `folds` | Up to 12 lines in the ears: `[x0, z0, x1, z1]` |
| `chest` | Up to 12 strokes on the chest: `[width, width, [[x, z], …]]` |
| `patches` | Up to 48 markings: `{ colour, at, size, turn, mirror }` |

A patch is an ellipsoid at `at` with half axes `size`, turned by `turn` degrees about x, y and z. Where it cuts the surface, the fur takes its colour. Later patches cover earlier ones. It is repeated on the other side unless `mirror` is `false`.

## Recipes

A recipe says how a cat differs from Kimera. [`models/shorthair.recipe.json`](../models/shorthair.recipe.json) is the one to start from; [`models/ginger.recipe.json`](../models/ginger.recipe.json) is a smaller example.

`StickerCat.load()` takes a recipe as it is and builds the mesh in about a second. To spare a page that second, build the model file beforehand with [uv](https://docs.astral.sh/uv/):

```sh
uv run src/3d/sculpt.py my-cat.recipe.json --out my-cat.json
```

| Field | Content |
|---|---|
| `name`, `title`, `author`, `license` | As in the model file |
| `palette` | `fur`, `mark`, `claws`, `tongue`, `ink` |
| `shape.head` | `width`, `height`, `cheeks` (0 removes the cheek tufts) |
| `shape.body` | `width`, `chest` (0 removes the chest tuft) |
| `shape.legs` | `width`, `claws` (`true` or `false`) |
| `shape.ears` | `points` (from root to tip), `width`, `taper`, `flat` |
| `shape.tail` | `points` (at least 8 of `[y, z]`), `radii` (`[position, radius]`), `tufts` |
| `look` | As above; `null` removes what Kimera has |
| `style` | As above |
