# Model format `cursor-sprite/1`

A character is one JSON file: a complete model, or a short [recipe](#recipes) from which the model is built on loading. It holds data only, no code. `CursorSprite.load()` checks the whole file and either takes it in or throws an error that lists what is wrong.

```js
const name = await CursorSprite.load('ginger.json') // an address, the text itself, a File or Blob, or the parsed object
CursorSprite.start({ coat: name })                  // or among others: { count: 6, coats: [name, 'shorthair', 'hachiware-kimera'] }
```

`dist/crowd.html` accepts model files by file picker or drag and drop, as does <https://cursor.jannchie.com>. Words or a code fence around the JSON do no harm.

There are two ways to make one. A [recipe](#recipes) makes characters on four legs, needs no 3D software and can be written in any AI chat from [this prompt](character-prompt.txt). A complete model in the layout below can have any build. It comes from a script, as those of the [penguin](../models/penguin.py) and the [slime](../models/slime.py) do, or from a 3D tool such as Blender. An AI that can run programs can do either; the [make-character-model](../.claude/skills/make-character-model/SKILL.md) skill tells it how.

## Space

The cat faces −Y, up is +Z, and the paws stand on z = 0. x runs from side to side.

| | Hachiware Kimera |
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
| `name` | 1–32 lowercase letters, digits or dashes. `shorthair`, `hachiware-kimera`, `penguin`, `slime`, `black`, `white` and `tuxedo` are taken |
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

`tris` holds three uint16 to a triangle. With `"mask": [n, m]`, the last `m` triangles are drawn only where the `n` before them can be seen, in their order and whatever their depth: a pattern that moves inside an eye without leaving it.

## Optional fields

A field that is left out is borrowed from Hachiware Kimera, so `dist/cursor-sprite.js` has to be loaded first.

| Field | Content |
|---|---|
| `base` | Whose bones and moves to borrow: `hachiware-kimera` (default), `penguin` for a [biped](#two-legs), or `slime` for a [body without legs](#no-legs) |
| `joints` | `{ name: [x, y, z] }`: joints that sit elsewhere than in Hachiware Kimera. The borrowed moves are adapted. Names: `hips`, `chest`, `head`, `jaw`, `tail1`–`tail7`, `earL`, `earL2`, `earR`, `earR2`, and `HL`, `HR`, `FL`, `FR`, each also with `knee` and `foot` |
| `style` | How it moves, see below |
| `habit` | One of `style.moves` that it makes while the pointer rests even with the `fidgets` option off. Those that come along as `friends` only make it together with the one they follow |
| `friends` | `{ model, count }`: a whole model file and how many of them, 1 to 4, come along when the `friends` option is on. They follow it, never play with the pointer themselves, and join in when it makes a move of `style.moves` that they have a clip for |
| `effects` | What appears around it, such as the Zs when it sleeps, see [below](#effects) |
| `look` | The face and markings, see below. Without it the cat has no drawn face |
| `ink`, `line`, `lash` | Colours of the outline, inner lines and lashes, as three numbers from 0 to 1 |
| `tuck` | Degrees, 0 to 45, by which each joint of the tail after the first bends further in when it rolls up. For a tail that sticks out of the ball |
| `reach`, `pivot`, `top`, `mouthpos` | How far a paw reaches, the turning point, the top of the head and the mouth |

A skeleton of its own needs all of `parents`, `rig`, `head`, `lids`, `bind`, `home`, `closed`, `stream` and `clips`. Of the [clips](#clips) only `stand` is required.

### Clips

A model with a skeleton of its own needs `stand`; everything else is optional. For a clip that is missing, the nearest one the model has is shown.

| Clip | Played | Without it |
|---|---|---|
| `stand`, `sit` | as a loop | `sit`: `stand` |
| `walk`, `run` | as a loop, in place of the gait the engine works out | the engine moves the legs, or the body hops |
| `pawL`, `pawR` | once, in turn, on a click of the left button | the other one, `paws`, then `stand` |
| `paws` | once, on a click of the middle button | `pawL`, then `stand` |
| `pawSpin` | once, on a click of the right button | `pawR` with a full turn |
| `drag` | by the way it is dragged | `walk`, then `stand` |
| `curl`, `ball` | once, then by the way it rolls | `stand` |
| `settle`, `lie`, `toSide`, `toBelly` | once, on the way to `sit`, `sleep`, `side` and `belly` | the clip they lead to |
| `sleep`, `side`, `belly` | as loops, deeper and deeper asleep | `sit` |
| `fall` | once, when it is dizzy | `stand` |
| `groom`, `stretch`, `meow`, `purr` | once, when idle or asked for | left out when idle |
| `dizzy`, `hide`, `cry`, `cheer`, `wall`, `roof` | see [below](#loose-parts-shading-and-ways-in-and-out) | see there |
| any other name | once, when idle, if `style.moves` lists it | |

Each clip has `count`, the number of samples, and `tracks`. It also has `seconds`, and `"loop": true` if it is a loop; `drag` has `stride` instead, and `ball` has `round`, the floor units covered in one round.

**A gait of its own.** With a `walk` clip the engine leaves the limbs alone: it moves the model over the floor, leans it into turns and plays the clip. That allows any number of legs, crawling, rolling or flying. `rig.legs` may then be left out. `walk` and `run` have either `stride`, the floor units covered in one round, which keeps the feet from slipping, or `seconds`, which suits wings. `run` takes over at speed and needs a `walk` as well. A model that flies stands on the floor in its mesh and is lifted by its clips. There are no footprints. In a script based on `src/3d/figure.py`, pass the strides to `Skeleton.record` as `strides={"walk": 0.4}`.

**Blows.** The blow falls at 0.42 of a clip whose name begins with `paw`, and at 0.52 of `paws`; what strikes has to be `reach` ahead of `pivot` then. No two clicks in a row look the same: the engine changes the path of the foreleg or arm on its way there. For ways of its own, such as those of a tail, a model may bring `pawL2` to `pawL4`, and the same for the others; one is picked for each click.

**Idle moves.** `style.moves` may list any clip that is played once, under any name and as many as wanted. `cat.play(name)` plays them as well.

Versions up to 0.1.5 of the desktop app refuse models that make use of this. They ignore `effects` in a model file and refuse a recipe that has them.

### Two legs

A model with `"base": "penguin"` walks upright on two legs, sways from side to side, and slides on its belly when it has to hurry. `models/penguin.py` builds the penguin and is the example to follow. Every bone stands level with the model when at rest, except for those of the legs.

| Bone | Number | Place | Bone | Number | Place |
|---|---|---|---|---|---|
| hips | 1 | 0, 0, 0.30 | tail | 12 | 0, 0.29, 0.19 |
| chest | 2 | 0, 0, 0.50 | upper arm, left and right | 13, 14 | ±0.315, 0, 0.665 |
| head | 3 | 0, 0, 0.74 | lower arm | 15, 16 | ±0.405, 0.01, 0.50 |
| upper beak | 4 | 0, −0.27, 0.80 | upper leg | 17, 20 | ±0.145, 0.01, 0.255 |
| lower beak | 5 | 0, −0.26, 0.785 | lower leg | 18, 21 | ±0.145, 0.03, 0.155 |
| tuft, left and right | 10, 11 | ±0.02, 0, 1.19 | foot | 19, 22 | ±0.145, 0.01, 0.055 |

Its `joints` are `hips`, `chest`, `head`, `jaw`, `tail1`, `earL` and `earR` (the tuft), `armL`, `armL2`, `armR`, `armR2`, and `HL` and `HR`, each also with `knee` and `foot`. Its middle is on y = 0, so `look.axis` is 0.

A skeleton of its own is a biped if `rig.legs` holds only `HL` and `HR`; `rig.arms` then lists the bones of the arms as `{ L: [], R: [] }`. `rig.dash` says how it hurries: `"slide"` on its belly (default), `"run"` upright, or `"fours"`, bent down and on its hands as well, for which each arm needs three joints, the last in the palm; and `rig.knees: "front"` bends its knees forwards. In `rig.tail` and `rig.arms`, an entry may be a list of bones that move as one, for several tails or arms side by side. The clips keep the names they have for a cat: in `pawL`, `pawR` and `paws` it strikes the spot 0.5 in front of it in whatever way suits it. When it is dragged along or carries a file, the engine puts the ends of its arms on the pointer, whatever `drag` has them do. `rig.snap` lists bones that do not blend from one move into the next but jump, for lids and other parts of a face made of mesh, which would show halfway through it.

### Loose parts, shading, and ways in and out

All three are optional.

- `rig.soft` lists what hangs loose, such as ears, tails or the ends of a scarf: `{ "bones": [], "tip": [x, y, z], "pace": 13, "wobble": 0.35, "air": 0.3, "most": 45 }`, at most 24 of them. Each bone hangs on the one before it; `tip` is where the last one ends, standing. `pace` is how fast it swings, `wobble` how soon it settles (1: without swinging past), `air` how far it is left behind at speed, and `most` how many degrees it bends.
- `rig.solid` keeps thick or numerous arms from passing through each other and the body: `{ "arms": [], "body": [] }`, at most 12 of each. Every entry is a rod with round ends, `{ "bone": 0, "from": [x, y, z], "to": [x, y, z], "radius": 0.08 }`, measured standing. An arm also names its `shoulder`, the bone it is turned at, and `way`, the direction it moves off in when it is deep inside another.
- `shade` adds light from the upper left to the flat colours: `{ "tone": [r, g, b], "edge": 0.12, "rim": 0.35, "soft": 0, "fur": 0 }`. `tone` tints the shaded side, `edge` is where that begins (-1 to 1), `rim` the brightness along the edge, `soft` goes from two flat tones to a gradual change, and `fur` is the depth of the fur, on models without a `look`, where the first number of `tex` is above 0.
- A model with a skeleton of its own may have clips named after another one with `In` or `Out` at the end. `dragIn` is played once before `drag`, and `sitOut` after `sit` while the legs are already walking off.
- `hide` is a loop for while a password is typed: the model has its back to the field, often facing the viewer, covers its eyes and keeps still. Without it, `sit` is shown.
- `cry` is played once when the model is woken. Without it, the model jumps up with its fur on end.
- `dizzy` is played once when the pointer is shaken near the model. Without it, the model reels about.
- `cheer` is a loop shown now and then in place of `stand` while the model runs; it goes round once with every two steps.
- `wall` and `roof` are loops for while the pointer is at a side or at the top of the window: leaning on a wall 0.42 before it, and reaching up to what is above it.
- A clip may have `front`, a number from 0 to 1 for each of its samples: how far the model has turned to the viewer by then, whichever way it stood. At 1 it also takes its eyes off the pointer and looks at the viewer.

`dist/sheet.html` plays every clip of a model, and lets it walk at any speed.

### No legs

A model with `"base": "slime"` moves in hops. The whole body is stretched and squashed about the floor and keeps its volume; `models/slime.py` builds the slime and is the example to follow. Every bone stands level with the model when at rest.

| Bone | Number | Place | Bone | Number | Place |
|---|---|---|---|---|---|
| hips | 1 | 0, 0, 0.04 | head | 3 | 0, 0, 0.27 |
| chest | 2 | 0, 0, 0.16 | top | 4 | 0, 0, 0.44 |

The `joints` are `hips`, `chest`, `head`, `jaw` (without skin) and `tail1` (the top, which lags behind).

A skeleton of its own hops if `rig.legs` is `{}`; `rig.ears` may then be empty.

### `style`

Factors from 0.4 to 2, where 1 is Hachiware Kimera: `step` (length of a step), `beat` (rate of steps), `bounce`, `lean`, `tail`, `ears`, `tempo` (speed of moves). `moves` lists what it does when idle: `groom`, `stretch`, `meow`, or [clips of its own](#clips). It picks one at random, never the same twice running; one listed twice comes up twice as often. An empty list keeps it sitting. `puff: false` keeps its outline smooth when it is startled, for a character without fur.

### `effects`

Replaces what the engine draws around the character, by name. What is not named stays as usual.

```json
"effects": {
  "sleep": { "text": "01", "colour": "#2f8f5b" },
  "meow": { "text": "♪" },
  "dust": null,
  "sing": { "shape": [[0.2, -1], [-0.6, 0.15], [0, 0.15], [-0.2, 1], [0.6, -0.2], [0, -0.2]], "count": 4 }
}
```

| Name | Usually | Accepts |
|---|---|---|
| `sleep` | Zs | `null`, or any field below |
| `purr` | hearts and lines of shaking | the same |
| the name of any other clip but `stand` | nothing | the same |
| `dizzy` | stars round the head | `null`, `shape`, `text`, `line`, `colour`, `size` |
| `shock` | an exclamation mark when it is woken | the same |
| `hit`, `dust`, `pat` | lines when it runs into something, dust from its feet, lines where it strikes | `null`, `colour` |

`null` draws nothing.

| Field | Content |
|---|---|
| `shape` | `"heart"`, `"star"`, `"z"`, or 2 to 64 points `[x, y]` from -2 to 2, y downwards. It is filled, or drawn as a line if `line` gives a width, up to 5 |
| `text` | Up to 4 characters in place of a shape |
| `colour` | `#rrggbb`, or three numbers from 0 to 1 |
| `count`, `size`, `pace` | How many there are at a time (1 to 8), how large (0.3 to 3) and how fast (0.2 to 4) |
| `rise`, `drift`, `sway` | How far they go up (-2 to 2, negative for down), away from the head (-2 to 2) and from side to side (0 to 3) |

The ring at a click and the spinner while the page loads are signals to the user and stay as they are.

### `look`

Colours are three numbers from 0 to 1 in a model file, and `#rrggbb` in a recipe.

| Field | Content |
|---|---|
| `mark`, `fur`, `tongue` | Colours. Required, as are the next six |
| `face` | `false` for a body without a face, which then needs only `mark`, `fur`, `axis` and `capMiddle` |
| `jelly` | A clear body: `{ clear, base, bubbles }`. `clear`, 0 to 0.8, is how much of the page shows through its middle; `base` is the radius it stands on, seen through the body; `bubbles` holds up to 12 of `[x, y, z, radius]` |
| `eye`, `eyeSize` | `[x, z]` of the eye, and its half width and half height |
| `mouth` | Height of the mouth |
| `axis`, `round`, `capMiddle` | The y of the axis through the head, the radius at which the face is drawn, and the z from which the angles of `cap` are measured. The defaults fit a head like Hachiware Kimera's |
| `iris` | Colour of the iris, with a round pupil. Without it the eye is a scribble of ink |
| `sly` | 0 to 1: how far the upper lids slant. Default 1 |
| `muzzle` | `grin` (default), `small`, a nose with a closed mouth, or `none` for a beak or mouth made of mesh |
| `nose` | Colour of the nose of the `small` muzzle; default `tongue` |
| `inner` | Inside of the ears: `{ colour, at: [x, z], size: [x, z], lean }` |
| `toes` | `true` draws lines between the toes |
| `cap` | Edge of the coloured cap on the head: 2–24 of `[azimuth, degrees]`, azimuths rising |
| `folds` | Up to 12 lines in the ears: `[x0, z0, x1, z1]` |
| `chest` | Up to 12 strokes on the chest: `[width, width, [[x, z], …]]` |
| `patches` | Up to 48 markings: `{ colour, at, size, turn, mirror }` |

A patch is an ellipsoid at `at` with half axes `size`, turned by `turn` degrees about x, y and z. Where it cuts the surface, the fur takes its colour. Later patches cover earlier ones. It is repeated on the other side unless `mirror` is `false`.

## Recipes

A recipe says how a cat differs from Hachiware Kimera. [`models/shorthair.recipe.json`](../models/shorthair.recipe.json) is the one to start from; [`models/ginger.recipe.json`](../models/ginger.recipe.json) is a smaller example.

`CursorSprite.load()` takes a recipe as it is and builds the mesh in about a second. To spare a page that second, build the model file beforehand with [uv](https://docs.astral.sh/uv/):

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
| `look` | As above; `null` removes what Hachiware Kimera has |
| `style`, `effects` | As above |
