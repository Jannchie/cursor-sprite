  // ----------------------------------------------------------------- breed
  // Cats from other people's model files; the format is described in docs/model-format.md.
  // A file holds data only. What it leaves out - bones, moves - is borrowed from Kimera, and
  // joints it has moved are moved in the borrowed moves as well.

  const FORMAT = 'cursor-sprite/1'
  const BUILT_IN = ['shorthair', 'kimera', 'mochi', 'black', 'white', 'tuxedo']
  const MESH = { pos: 6, nor: 6, tex: 4, paint: 6, bone: 4, weight: 4 } // bytes to a vertex
  const SKELETON = ['parents', 'rig', 'head', 'lids', 'bind', 'home', 'closed', 'stream', 'clips']
  const MANNERS = ['step', 'beat', 'bounce', 'lean', 'tail', 'ears', 'tempo']
  const FIDGETS = ['groom', 'stretch', 'meow']
  const raw = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

  /** The joints a file may move, by name. */
  function jointsOf({ rig, parents }) {
    const out = { hips: rig.hips, chest: rig.chest, head: rig.head, jaw: rig.jaw }
    rig.tail.forEach((b, i) => { out[`tail${i + 1}`] = b })
    rig.ears.forEach((b, i) => { out[`ear${'LR'[i]}`] = b; out[`ear${'LR'[i]}2`] = parents.indexOf(b) })
    for (const n in rig.legs) rig.legs[n].forEach((b, i) => { out[n + ['', 'knee', 'foot'][i]] = b })
    return out
  }

  /** Everything that is wrong with a model file, in words; an empty list means it will load. */
  function check(file, base) {
    const bad = [], say = (t) => { if (bad.length < 20) bad.push(t) }
    const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v)
    const isList = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite)
    if (!isObject(file)) return ['not a JSON object']
    if (file.format !== FORMAT) return [`"format" must be "${FORMAT}", not ${JSON.stringify(file.format)}`]
    if (!/^[a-z0-9][a-z0-9-]{0,31}$/.test(file.name)) say('"name" must be 1-32 lowercase letters, digits or dashes')
    else if (BUILT_IN.includes(file.name)) say(`"name" ${file.name} belongs to a built-in cat`)
    for (const k of ['title', 'author', 'license']) if (typeof file[k] !== 'string' || !file[k].trim()) say(`"${k}" is missing`)

    const own = SKELETON.filter((k) => k in file)
    if (own.length && own.length < SKELETON.length) say(`a skeleton of its own needs all of ${SKELETON.join(', ')}; missing ${SKELETON.filter((k) => !(k in file)).join(', ')}`)
    else if (!own.length && !base) say('it borrows the bones and moves of Kimera: load dist/kitty.js first')
    if (bad.length) return bad
    const body = own.length ? file : base, bones = Array.isArray(body.parents) ? body.parents.length : 0
    if (own.length) {
      if (!body.parents.every((p, i) => Number.isInteger(p) && p < i && p >= -1)) return ['"parents": every bone must come after its parent']
      if (bones > 80) return [`${bones} bones; 80 at most`]
      const { root, hips, chest, head, jaw, muzzle, eyes, ears, tail, legs } = isObject(file.rig) ? file.rig : {}
      const all = [root, hips, chest, head, jaw, muzzle, ...[eyes, ears, tail].map((v) => (Array.isArray(v) ? v : [NaN])).flat(), ...['HL', 'HR', 'FL', 'FR'].flatMap((n) => (legs?.[n]?.length === 3 ? legs[n] : [NaN]))]
      if (!all.every((b) => Number.isInteger(b) && b >= 0 && b < bones) || eyes.length !== 2 || ears.length !== 2) return ['"rig" must name root, hips, chest, head, jaw, muzzle, eyes[2], ears[2], tail[] and legs{HL,HR,FL,FR}[3]']
      const missing = Object.keys(base?.clips || {}).filter((n) => !file.clips?.[n])
      if (missing.length) return [`"clips": missing ${missing.join(', ')}`]
      let floats = 0
      try { floats = raw(file.stream).length / 2 } catch { return ['"stream" is not base64'] }
      for (const [n, c] of Object.entries(file.clips)) if (!c.tracks?.every?.(([b, start, moves]) => b >= 0 && b < bones && start >= 0 && (start + (moves ? c.count : 1)) * 12 <= floats)) return [`"clips": ${n} reaches outside "stream"`]
    }

    const n = file.count
    if (!Number.isInteger(n) || n < 3 || n > 65535) return [...bad, `"count" is ${n}; 3 to 65535 vertices are possible`]
    const data = {}
    for (const [k, size] of Object.entries(MESH)) {
      try { data[k] = raw(file[k]) } catch { say(`"${k}" is not base64`); continue }
      if (data[k].length !== n * size) say(`"${k}" has ${data[k].length} bytes; ${n} vertices need ${n * size}`)
    }
    try { data.tris = raw(file.tris) } catch { say('"tris" is not base64') }
    if (bad.length) return bad
    if (!data.tris.length || data.tris.length % 6) return ['"tris" must be three uint16 to a triangle']
    if (new Uint16Array(data.tris.buffer).some((v) => v >= n)) say('"tris" points at a vertex that does not exist')
    for (let v = 0; v < n && bad.length < 20; v++) {
      const s = data.weight[v * 4] + data.weight[v * 4 + 1] + data.weight[v * 4 + 2] + data.weight[v * 4 + 3]
      if (s !== 255) { say(`"weight" of vertex ${v} adds up to ${s}, not 255`); break }
      if (data.bone.subarray(v * 4, v * 4 + 4).some((b) => b >= bones)) { say(`"bone" of vertex ${v} does not exist; there are ${bones}`); break }
    }
    const lo = [9, 9, 9], hi = [-9, -9, -9]
    new Int16Array(data.pos.buffer).forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v / 8192); hi[i % 3] = Math.max(hi[i % 3], v / 8192) })
    if (lo[2] < -0.06 || lo[2] > 0.06) say(`the paws must stand on z = 0; the lowest point is at ${lo[2].toFixed(3)}`)
    if (hi[2] < 0.7 || hi[2] > 1.9) say(`it is ${hi[2].toFixed(2)} tall; 0.7 to 1.9 fits the picture (Kimera: 1.5)`)
    if (hi[0] > 0.9 || lo[0] < -0.9 || lo[1] < -0.9 || hi[1] > 1.3) say('it reaches out of the picture: keep x within 0.9 and y within -0.9 to 1.3')

    for (const k of ['reach', 'pivot']) if (k in file && !(file[k] > -1 && file[k] < 1.5)) say(`"${k}" must be a number of floor units`)
    for (const k of ['line', 'ink', 'lash', 'top', 'mouthpos']) if (k in file && !isList(file[k], 3)) say(`"${k}" must be three numbers`)
    const names = jointsOf(body)
    for (const [k, v] of Object.entries(file.joints || {})) {
      if (!Object.hasOwn(names, k)) say(`"joints": no joint ${k}; there are ${Object.keys(names).join(', ')}`)
      else if (!isList(v, 3)) say(`"joints": ${k} must be three numbers`)
    }
    for (const [k, v] of Object.entries(file.style || {})) {
      if (k === 'moves') { if (!Array.isArray(v) || !v.length || !v.every((m) => FIDGETS.includes(m))) say(`"style.moves" may hold ${FIDGETS.join(', ')}`) }
      else if (!MANNERS.includes(k)) say(`"style": no ${k}; there are ${MANNERS.join(', ')}, moves`)
      else if (!(v >= 0.4 && v <= 2)) say(`"style.${k}" must be 0.4 to 2`)
    }
    if ('look' in file) look(file.look)
    return bad

    // These numbers end up in the shader, so nothing but numbers may pass.
    function look(l) {
      if (!isObject(l)) return say('"look" must be an object')
      const need = { axis: 0, round: 0, mouth: 0, capMiddle: 0, eye: 2, eyeSize: 2, mark: 3, fur: 3, tongue: 3 }
      for (const [k, len] of Object.entries(need)) if (len ? !isList(l[k], len) : !Number.isFinite(l[k])) say(`"look.${k}" must be ${len ? `${len} numbers` : 'a number'}`)
      if ('iris' in l && !isList(l.iris, 3)) say('"look.iris" must be three numbers')
      if ('cap' in l && !(Array.isArray(l.cap) && l.cap.length > 1 && l.cap.length <= 24 && l.cap.every((p, i) => isList(p, 2) && (!i || p[0] > l.cap[i - 1][0])))) say('"look.cap" must be 2-24 [azimuth, degrees], azimuths rising')
      if ('folds' in l && !(Array.isArray(l.folds) && l.folds.length <= 12 && l.folds.every((f) => isList(f, 4)))) say('"look.folds" must be at most 12 [x0, z0, x1, z1]')
      if ('chest' in l && !(Array.isArray(l.chest) && l.chest.length <= 12 && l.chest.every((s) => Array.isArray(s) && Number.isFinite(s[0]) && Number.isFinite(s[1]) && Array.isArray(s[2]) && s[2].length > 1 && s[2].length <= 12 && s[2].every((p) => isList(p, 2))))) say('"look.chest" must be at most 12 [width, width, [[x, z], ...]]')
      if ('nose' in l && !isList(l.nose, 3)) say('"look.nose" must be three numbers')
      if ('sly' in l && !(l.sly >= 0 && l.sly <= 1)) say('"look.sly" must be 0 to 1')
      if ('muzzle' in l && !['grin', 'small'].includes(l.muzzle)) say('"look.muzzle" must be "grin" or "small"')
      if ('toes' in l && typeof l.toes !== 'boolean') say('"look.toes" must be true or false')
      if ('inner' in l && !(isObject(l.inner) && isList(l.inner.colour, 3) && isList(l.inner.at, 2) && isList(l.inner.size, 2) && l.inner.size.every((v) => v > 0) && (!('lean' in l.inner) || Number.isFinite(l.inner.lean)))) say('"look.inner" must be { colour, at: [x, z], size: [x, z], lean? }')
      if ('patches' in l && !(Array.isArray(l.patches) && l.patches.length <= 48 && l.patches.every((p) => isObject(p) && isList(p.colour, 3) && isList(p.at, 3) && isList(p.size, 3) && p.size.every((v) => v > 0) && (!('turn' in p) || isList(p.turn, 3)) && (!('mirror' in p) || typeof p.mirror === 'boolean')))) say('"look.patches" must be at most 48 { colour, at, size, turn?, mirror? }')
    }
  }

  /** The file with what it borrows filled in, ready for the engine. */
  function complete(file, base) {
    const own = 'parents' in file
    const data = { ...(own ? {} : base), style: {}, ...file, defaultCoat: file.name, foreign: true }
    data.ink ??= base.ink
    data.line = file.line || data.ink
    data.lash = file.lash || data.ink
    data.pivot ??= base.pivot
    data.reach ??= base.reach
    if (!('look' in file)) delete data.look
    if (!file.joints) return data
    const nums = (s) => Float32Array.from(new Int16Array(raw(s).buffer), (v) => v / 8192)
    const [bind, home, closed, stream] = ['bind', 'home', 'closed', 'stream'].map((k) => nums(data[k]))
    const names = jointsOf(data), moved = data.parents.map(() => [0, 0, 0])
    // Where a joint rests: the way back out of its bind matrix, which is a turn and a shift.
    const at = (b) => [0, 1, 2].map((i) => -[0, 1, 2].reduce((s, r) => s + bind[b * 12 + r * 4 + i] * bind[b * 12 + r * 4 + 3], 0))
    for (const [k, v] of Object.entries(file.joints)) { const was = at(names[k]); moved[names[k]] = v.map((x, i) => x - was[i]) }
    // Whatever hangs on a moved joint and has no place of its own goes along.
    const placed = new Set(Object.keys(file.joints).map((k) => names[k]))
    data.parents.forEach((p, b) => { if (p >= 0 && !placed.has(b)) moved[b] = moved[p] })
    const shift = data.parents.map((p, b) => {
      const d = moved[b].map((v, i) => v - (p < 0 ? 0 : moved[p][i]))
      return p < 0 ? d : [0, 1, 2].map((r) => [0, 1, 2].reduce((s, i) => s + bind[p * 12 + r * 4 + i] * d[i], 0))
    })
    const push = (m, o, d) => { for (let r = 0; r < 3; r++) m[o + r * 4 + 3] += d[r] }
    data.parents.forEach((_, b) => {
      push(bind, b * 12, [0, 1, 2].map((r) => -[0, 1, 2].reduce((s, i) => s + bind[b * 12 + r * 4 + i] * moved[b][i], 0)))
      push(home, b * 12, shift[b])
    })
    data.lids.forEach((b, n) => push(closed, n * 12, shift[b]))
    for (const c of Object.values(data.clips)) for (const [b, start, moves] of c.tracks) for (let i = 0; i < (moves ? c.count : 1); i++) push(stream, (start + i) * 12, shift[b])
    return Object.assign(data, { bind, home, closed, stream })
  }

  /** Give a sound file an engine and a place among the cats. */
  function adopt(file, base) {
    CLAN[file.name] = { ...breed(complete(file, base), null).kind, title: file.title, author: file.author, license: file.license }
    return file.name
  }

  /**
   * Take in a cat from a model file or a recipe: an address, the text itself, a File or Blob, or the
   * parsed object. Returns its name, to be used as `coat` or among `coats`; throws with a list of what
   * is wrong. The text may have words or a code fence around it, as in the answer of a chat assistant.
   */
  async function load(source) {
    let file = source
    const refuse = (bad) => { if (bad.length) throw new Error(`This model cannot be used:\n- ${bad.join('\n- ')}`) }
    if (source instanceof Blob) file = await source.text()
    else if (source instanceof URL || (typeof source === 'string' && !source.includes('{'))) {
      const r = await fetch(source)
      if (!r.ok) throw new Error(`${source}: ${r.status}`)
      file = await r.text()
    }
    if (typeof file === 'string') {
      try { file = JSON.parse(file.slice(file.indexOf('{'), file.lastIndexOf('}') + 1)) } catch (e) { refuse([`not valid JSON: ${e.message}`]) }
    }
    if (sculpt.isRecipe(file)) { refuse(sculpt.wrong(file)); file = sculpt.model(file) }
    const base = window.StickerCat.bases.kimera
    refuse(check(file, base))
    return adopt(file, base)
  }
