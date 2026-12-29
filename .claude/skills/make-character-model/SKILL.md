---
name: make-character-model
description: Makes or changes a character model on four legs for Cursor Sprite from a description, a photo or a breed name, and checks that it loads. Use when the user wants a new character, their own pet, another coat, breed or marking, or a model file to import, or says "做一个角色", "做一只猫", "自制模型", "新毛色", "导入模型".
---

# Make a character model

A character on four legs is built from a recipe: a JSON file with how it differs from the base cat. `docs/model-format.md` lists every field; read it before writing one.

## Steps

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

## What works

- The cat is about 200 pixels tall on screen. Few, bold markings read well; thin or regular stripes look like a pattern printed on.
- Order patches from below to above: markings, then white areas over them.
- A marking on the flank or a leg needs its `at` outside the body (x about 0.3), so that it does not reach through to the front.
- A ring is a dark patch with a smaller one in the ground colour over it. Keep the two off centre, or it looks like a target.
- Stripes over the head run front to back: small in x, large in y.
- Keep dark markings clearly lighter or darker than `ink`, which draws the outlines.
- White paws need a ground colour that is distinctly darker than white.
- After changing `shape.ears`, move `look.inner` along.

Do not edit `dist/cursor-sprite.js` or the engine for a new character. A built-in one is a separate change: `STANDARD` in `src/3d/pack.mjs`.
