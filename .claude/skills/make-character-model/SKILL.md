---
name: make-character-model
description: Makes or changes a character model for Cursor Sprite, on four legs, on two or without any, from a description, a photo or a breed name, and checks that it loads. Use when the user wants a new character, their own pet, another coat, breed or marking, a robot, bird, blob or any other build, or a model file to import, or says "做一个角色", "做一只猫", "自制模型", "新毛色", "导入模型".
---

# Make a character model

`docs/model-format.md` lists every field of a model file; read it before making one. Choose the way by the build of the character:

- **Four legs, and near enough to a cat** (dog, fox, bear, rabbit): a recipe, a JSON file with how it differs from the base cat.
- **Anything else** (two legs, none, a body that is no animal's): a script that builds the whole model. Do not force such a character into a recipe.

## With a recipe

1. Look at what is to be made. For a breed or a real cat, look at photos and write down what makes it recognisable: ground colour, where the white is, the kind of markings, ears, tail, eye colour. Do not save photos of others in the repository.
2. Copy `models/shorthair.recipe.json` to `models/<name>.recipe.json`. Change `name`, `title`, `author` and `license`; ask the user for the licence if they have not said.
3. Set `palette` and `shape` first, then the face in `look`, then `patches`.
4. Build and look:

   ```sh
   uv run src/3d/sculpt.py models/<name>.recipe.json --out models/<name>.json
   uv run .claude/skills/make-character-model/preview.py models/<name>.json --out <somewhere temporary>/preview.png
   ```

   The preview prints what is wrong with the file, if anything, and draws the cat from six sides. Open the picture. Chrome has to be installed.
5. Compare it with the notes from step 1 and repeat step 4 until it holds up from every side.
6. Tell the user how to use it: drop the file on `dist/crowd.html`, or `CursorSprite.load(...)` as in `docs/model-format.md`.

## With a script

1. Look at what is to be made and write down its proportions, colours and what makes it recognisable from the front, the side and behind.
2. Start from the nearest example and keep its structure:
   - `models/penguin.py`: two legs, arms, bones and moves of its own.
   - `models/slime.py`: no legs, moves in hops.

   For any other build, such as many legs, a snake, a fish, a bird or a vehicle, take the structure of `models/slime.py` and give it `walk` and `run` clips of its own, see "Clips" in the format. Both need numpy only. `src/3d/figure.py` has what they share: `Skeleton`, `Solid` for bodies melted together from distance functions, poses and timing, and `write`, which makes the file. Read it and the example whole before writing `models/<name>.py`.
3. Build the body first, with the example's moves, and look at it before touching the moves. Only `stand` is required; see "Clips" in the format for the others and what stands in for them. Make those that show the character best, at least `sit`, a click (`paws` or `pawL` and `pawR`) and one or two idle moves with names of their own in `style.moves`. Give it `walk` and `run` clips if the gaits of the engine do not suit it, and `effects` where the usual Zs or hearts do not suit the character.
4. Run it with `uv run models/<name>.py`, then `preview.py` as above. Repeat until it holds up from every side.
5. Look at the moves in `dist/sheet.html`, which plays every clip and lets the character walk at any speed. Check that limbs do not pass through the body and that the feet stay on the floor.

If Blender is installed and the shape is easier to model there, or the user has a model already, run it without a window (`blender -b file.blend -P script.py`) and write mesh, bones and clips in the layout of the format. `src/3d/bake_hachiware_kimera.py` does this for Kimera. A mesh with the bones of the penguin or the slime can borrow their moves with `"base": "penguin"` or `"base": "slime"`. Ask before using a model by someone else, and keep its author and licence in the file.

## What works in a recipe

- The cat is about 200 pixels tall on screen. Few, bold markings read well; thin or regular stripes look like a pattern printed on.
- Order patches from below to above: markings, then white areas over them.
- A marking on the flank or a leg needs its `at` outside the body (x about 0.3), so that it does not reach through to the front.
- A ring is a dark patch with a smaller one in the ground colour over it. Keep the two off centre, or it looks like a target.
- Stripes over the head run front to back: small in x, large in y.
- Keep dark markings clearly lighter or darker than `ink`, which draws the outlines.
- White paws need a ground colour that is distinctly darker than white.
- After changing `shape.ears`, move `look.inner` along.

Do not edit `dist/cursor-sprite.js` or the engine for a new character. A built-in one is a separate change: `STANDARD` in `src/3d/pack.mjs`.
