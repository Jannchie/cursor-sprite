  // ----------------------------------------------------------------- breed
  // Cats from other people's model files; the format is described in docs/model-format.md.
  // A file holds data only. What it leaves out - bones, moves - is borrowed from Kimera, or from the
  // penguin or the slime if its `base` says so, and
  // joints it has moved are moved in the borrowed moves as well.

  const FORMAT = 'cursor-sprite/1'
  const MESH = { pos: 6, nor: 6, tex: 4, paint: 6, bone: 4, weight: 4 } // bytes to a vertex
  const SKELETON = ['parents', 'rig', 'head', 'lids', 'bind', 'home', 'closed', 'stream', 'clips']
  const MANNERS = ['step', 'beat', 'bounce', 'lean', 'tail', 'ears', 'tempo']
  const FIDGETS = ['groom', 'stretch', 'meow']
  // What is shown for a move a skeleton of its own has no clip for; the first there is, and `stand` it always has.
  const STAND_INS = {
    sit: ['stand'], settle: ['sit'], sleep: ['sit'], side: ['sleep'], belly: ['side'], lie: ['sleep'], toSide: ['side'], toBelly: ['belly'],
    pawL: ['pawR', 'paws', 'stand'], pawR: ['pawL', 'paws', 'stand'], paws: ['pawL', 'stand'], groom: ['sit'], stretch: ['stand'], meow: ['sit'], purr: ['stand'],
    fall: ['stand'], curl: ['ball', 'stand'], ball: ['stand'], drag: ['walk', 'stand'],
  }
  const NOT_IDLE = ['stand', 'sit', 'settle', 'sleep', 'lie', 'toSide', 'side', 'toBelly', 'belly', 'fall', 'curl', 'ball', 'drag', 'dizzy', 'hide', 'cry', 'cheer', 'wall', 'roof', 'walk', 'run']

  /** The clips of a file, and stand-ins for those it lacks, timed like Kimera's. */
  function castOf(clips) {
    const out = { ...clips }
    for (const n of ['walk', 'run']) if (out[n]) out[n] = { ...out[n], loop: true }
    for (const [name, others] of Object.entries(STAND_INS)) {
      if (out[name]) continue
      const from = others.find((n) => out[n]), { tracks, count, front, turn } = out[from]
      const { seconds, loop, stride, round } = { ...(bases['hachiware-kimera']?.clips[name] || out[from]), ...(name === 'drag' && out[from].stride && { stride: out[from].stride }) }
      out[name] = /^paw/.test(name) && /^paw/.test(from) ? out[from] : { count, tracks, front, turn: /^paw/.test(from) ? turn : undefined, seconds, loop, stride, round }
    }
    return out
  }

  /** The joints a file may move, by name. */
  function jointsOf({ rig, parents }) {
    const out = { hips: rig.hips, chest: rig.chest, head: rig.head, jaw: rig.jaw }
    rig.tail.forEach((b, i) => { out[`tail${i + 1}`] = [b].flat()[0] })
    rig.ears.forEach((b, i) => { out[`ear${'LR'[i]}`] = b; out[`ear${'LR'[i]}2`] = parents.indexOf(b) })
    for (const n in rig.legs) rig.legs[n].forEach((b, i) => { out[n + ['', 'knee', 'foot'][i]] = b })
    for (const n in rig.arms) rig.arms[n].forEach((b, i) => { out[`arm${n}${i ? i + 1 : ''}`] = [b].flat()[0] })
    return Object.fromEntries(Object.entries(out).filter(([, b]) => b >= 0))
  }

  /** Whose bones and moves a file goes by, unless it has its own. */
  const baseOf = (file) => {
    const name = file?.base === undefined || file?.base === 'kimera' ? 'hachiware-kimera' : file.base // the short name is that of 0.1.6
    return LENDERS.includes(name) ? bases[name] : undefined
  }

  /** Everything that is wrong with a model file, in words; an empty list means it will load. */
  function check(file, base = baseOf(file)) {
    const bad = [], say = (t) => { if (bad.length < 20) bad.push(t) }
    const isList = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite)
    if (!isObject(file)) return ['not a JSON object']
    if (file.format !== FORMAT) return [`"format" must be "${FORMAT}", not ${JSON.stringify(file.format)}`]
    if (!/^[a-z0-9][a-z0-9-]{0,31}$/.test(file.name)) say('"name" must be 1-32 lowercase letters, digits or dashes')
    else if (BUILT_IN.includes(file.name)) say(`"name" ${file.name} belongs to a built-in cat`)
    for (const k of ['title', 'author', 'license']) if (typeof file[k] !== 'string' || !file[k].trim()) say(`"${k}" is missing`)

    const own = SKELETON.filter((k) => k in file)
    if (own.length && own.length < SKELETON.length) say(`a skeleton of its own needs all of ${SKELETON.join(', ')}; missing ${SKELETON.filter((k) => !(k in file)).join(', ')}`)
    else if (!own.length && !base) say(file.base ? `"base" must be ${LENDERS.join(' or ')}` : 'it borrows the bones and moves of Kimera: load dist/cursor-sprite.js first')
    if (bad.length) return bad
    const body = own.length ? file : base, bones = Array.isArray(body.parents) ? body.parents.length : 0
    if (own.length) {
      if (!body.parents.every((p, i) => Number.isInteger(p) && p < i && p >= -1)) return ['"parents": every bone must come after its parent']
      if (bones > 80) return [`${bones} bones; 80 at most`]
      const { root, hips, chest, head, jaw, muzzle, eyes, ears, tail, legs, arms } = isObject(file.rig) ? file.rig : {}
      const feet = !legs || !Object.keys(legs).length ? [] : !('FL' in legs) && !('FR' in legs) ? ['HL', 'HR'] : ['HL', 'HR', 'FL', 'FR'] // without forelegs it goes on two, without any it hops
      const all = [root, hips, chest, head, jaw, muzzle, ...[eyes, ears, tail].map((v) => (Array.isArray(v) ? v : [NaN])).flat(2), ...feet.flatMap((n) => (legs?.[n]?.length === 3 ? legs[n] : [NaN])), ...['L', 'R'].flatMap((n) => arms?.[n] ?? []).flat()]
      if (!all.every((b) => Number.isInteger(b) && b >= 0 && b < bones) || eyes.length !== 2 || ![0, 2].includes(ears.length)) return ['"rig" must name root, hips, chest, head, jaw, muzzle, eyes[2], ears[2], tail[] and legs{HL,HR,FL,FR}[3], or legs{HL,HR}[3] and arms{L,R}[] for a biped, or neither for a body that hops']
      const { dash = 'slide', knees = 'back', soft = [], snap = [], solid } = file.rig, isBone = (b) => Number.isInteger(b) && b > 0 && b < bones
      if (!['slide', 'run', 'fours'].includes(dash)) return ['"rig.dash" must be "slide", "run" or "fours"']
      if (dash === 'fours' && !['L', 'R'].every((s) => arms?.[s]?.length === 3 && arms[s].every((j) => [j].flat().length === [arms[s][0]].flat().length))) return ['"rig.dash" fours needs arms of three joints: upper arm, lower arm, hand']
      if (!['front', 'back'].includes(knees)) return ['"rig.knees" must be "front" or "back"']
      if (!Array.isArray(snap) || !snap.every(isBone)) return ['"rig.snap" must be a list of bones']
      const within = (v, lo, hi) => v === undefined || (v >= lo && v <= hi)
      if (!Array.isArray(soft) || soft.length > 24 || !soft.every((c) => isObject(c) && Array.isArray(c.bones) && c.bones.length && c.bones.every((b, i) => isBone(b) && (!i || body.parents[b] === c.bones[i - 1])) && isList(c.tip, 3) && within(c.pace, 4, 40) && within(c.wobble, 0.1, 2) && within(c.air, 0, 1) && within(c.most, 0, 90))) return ['"rig.soft" must be at most 24 { bones: each hanging on the one before, tip: [x, y, z], pace? 4 to 40, wobble? 0.1 to 2, air? 0 to 1, most? 0 to 90 degrees }']
      const isRod = (r) => isObject(r) && isBone(r.bone) && isList(r.from, 3) && isList(r.to, 3) && r.radius > 0 && r.radius < 0.5
      const rods = (v, more) => Array.isArray(v) && v.length <= 12 && v.every((r) => isRod(r) && more(r))
      if (solid !== undefined && !(isObject(solid) && rods(solid.arms, (r) => isBone(r.shoulder) && isList(r.way, 3)) && rods(solid.body, () => true))) return ['"rig.solid" must be { arms: [{ bone, shoulder, from, to, radius, way }], body: [{ bone, from, to, radius }] }, at most 12 of each']
      if (!isObject(file.clips) || !Object.values(file.clips).every(isObject)) return ['"clips" must be an object of clips']
      if (!file.clips.stand) return ['"clips": missing stand']
      for (const [n, c] of Object.entries(file.clips)) {
        const byWay = n === 'drag' ? 'stride' : n === 'ball' ? 'round' : '', gait = n === 'walk' || n === 'run'
        if (!Number.isInteger(c.count) || c.count < 1) return [`"clips": "count" of ${n} must be a whole number from 1`]
        if (gait ? !(c.stride > 0 || c.seconds > 0) : !(c[byWay || 'seconds'] > 0)) return [`"clips": ${n} needs ${gait ? '"stride", the floor units it covers in one round, or "seconds"' : `"${byWay || 'seconds'}"`} above 0`]
      }
      if (file.clips.run && !file.clips.walk) return ['"clips": run needs a walk as well']
      let held = 0
      try { held = shorts(file.stream).length } catch { return ['"stream" is not base64'] }
      for (const [n, c] of Object.entries(file.clips)) if (!c.tracks?.every?.(([b, start, moves]) => b >= 0 && b < bones && start >= 0 && (start + (moves ? c.count : 1)) * 12 <= held)) return [`"clips": ${n} reaches outside "stream"`]
      for (const [n, c] of Object.entries(file.clips)) if (c.front !== undefined && !(isList(c.front, c.count) && c.front.every((v) => v >= 0 && v <= 1))) return [`"clips": "front" of ${n} must be ${c.count} numbers from 0 to 1`]
    }

    const n = file.count
    if (!Number.isInteger(n) || n < 3 || n > 65535) return [...bad, `"count" is ${n}; 3 to 65535 vertices are possible`]
    const data = {}
    for (const [k, size] of Object.entries(MESH)) {
      try { data[k] = bytes(file[k]) } catch { say(`"${k}" is not base64`); continue }
      if (data[k].length !== n * size) say(`"${k}" has ${data[k].length} bytes; ${n} vertices need ${n * size}`)
    }
    try { data.tris = bytes(file.tris) } catch { say('"tris" is not base64') }
    if (bad.length) return bad
    if (!data.tris.length || data.tris.length % 6) return ['"tris" must be three uint16 to a triangle']
    if (new Uint16Array(data.tris.buffer).some((v) => v >= n)) say('"tris" points at a vertex that does not exist')
    if ('mask' in file && !(isList(file.mask, 2) && file.mask.every((v) => Number.isInteger(v) && v > 0) && (file.mask[0] + file.mask[1]) * 6 <= data.tris.length)) say('"mask" must be two numbers of triangles, at the end of "tris"')
    for (let v = 0; v < n && bad.length < 20; v++) {
      const s = data.weight[v * 4] + data.weight[v * 4 + 1] + data.weight[v * 4 + 2] + data.weight[v * 4 + 3]
      if (s !== 255) { say(`"weight" of vertex ${v} adds up to ${s}, not 255`); break }
      if (data.bone.subarray(v * 4, v * 4 + 4).some((b) => b >= bones)) { say(`"bone" of vertex ${v} does not exist; there are ${bones}`); break }
    }
    const lo = [9, 9, 9], hi = [-9, -9, -9]
    new Int16Array(data.pos.buffer).forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v / 8192); hi[i % 3] = Math.max(hi[i % 3], v / 8192) })
    if (lo[2] < -0.06 || lo[2] > 0.06) say(`the paws must stand on z = 0; the lowest point is at ${lo[2].toFixed(3)}`)
    if (hi[2] < 0.3 || hi[2] > 1.9) say(`it is ${hi[2].toFixed(2)} tall; 0.3 to 1.9 fits the picture (Kimera: 1.5)`)
    if (hi[0] > 0.9 || lo[0] < -0.9 || lo[1] < -0.9 || hi[1] > 1.3) say('it reaches out of the picture: keep x within 0.9 and y within -0.9 to 1.3')

    for (const k of ['reach', 'pivot']) if (k in file && !(file[k] > -1 && file[k] < 1.5)) say(`"${k}" must be a number of floor units`)
    if ('tuck' in file && !(file.tuck >= 0 && file.tuck <= 45)) say('"tuck" must be 0 to 45 degrees')
    for (const k of ['line', 'ink', 'lash', 'top', 'mouthpos']) if (k in file && !isList(file[k], 3)) say(`"${k}" must be three numbers`)
    const names = jointsOf(body)
    for (const [k, v] of Object.entries(file.joints || {})) {
      if (!Object.hasOwn(names, k)) say(`"joints": no joint ${k}; there are ${Object.keys(names).join(', ')}`)
      else if (!isList(v, 3)) say(`"joints": ${k} must be three numbers`)
    }
    for (const [k, v] of Object.entries(file.style || {})) {
      if (k === 'moves') { 
        const own = Object.entries(body.clips).filter(([n, c]) => c.seconds && !c.loop && !NOT_IDLE.includes(n) && !/(In|Out)$|^paw/.test(n)).map(([n]) => n), can = [...new Set([...FIDGETS, ...own])]
        if (!Array.isArray(v) || !v.every((m) => can.includes(m))) say(`"style.moves" may hold clips that are played once: ${can.join(', ')}`)
      }
      else if (k === 'puff') { if (typeof v !== 'boolean') say('"style.puff" must be true or false') }
      else if (!MANNERS.includes(k)) say(`"style": no ${k}; there are ${MANNERS.join(', ')}, puff, moves`)
      else if (!(v >= 0.4 && v <= 2)) say(`"style.${k}" must be 0.4 to 2`)
    }
    if ('shade' in file && !(isObject(file.shade) && Object.entries(file.shade).every(([k, v]) => (k === 'tone' ? isList(v, 3) && v.every((x) => x > 0 && x < 1) : k === 'edge' ? v >= -1 && v <= 1 : ['rim', 'soft', 'fur'].includes(k) && v >= 0 && v <= 1)))) say('"shade" may hold tone: three numbers between 0 and 1, edge: -1 to 1, rim, soft and fur: 0 to 1')
    if ('habit' in file && !(Object.hasOwn(body.clips, file.habit) && !body.clips[file.habit].loop && file.style?.moves?.includes(file.habit))) say('"habit" must be one of "style.moves" that the model has a clip for')
    if ('friends' in file) {
      const { model, count } = isObject(file.friends) ? file.friends : {}
      if (!isObject(model) || 'friends' in model) say('"friends" must be { model, count }, the model a whole one without friends of its own')
      else for (const t of check(model)) say(`"friends.model": ${t}`)
      if (!(Number.isInteger(count) && count >= 1 && count <= 4)) say('"friends.count" must be 1 to 4')
    }
    if ('look' in file) look(file.look)
    if ('effects' in file) effects(file.effects)
    return bad

    // Only shapes, short words and numbers: a model never brings code or addresses.
    function effects(all) {
      if (!isObject(all)) return say('"effects" must be an object')
      const usual = ['sleep', 'purr', 'dizzy', 'shock', 'hit', 'dust', 'pat', 'pawSpin']
      const names = [...new Set([...usual, ...Object.keys(STAND_INS), ...Object.keys(body.clips)])].filter((n) => !['stand', 'side', 'belly', 'fall'].includes(n))
      const ranges = { line: [0, 5], count: [1, 8], size: [0.3, 3], pace: [0.2, 4], rise: [-2, 2], drift: [-2, 2], sway: [0, 3] }
      for (const [name, e] of Object.entries(all)) {
        const at = `"effects.${name}"`
        if (!names.includes(name)) { say(`"effects": no ${name}; there are ${names.join(', ')}`); continue }
        if (e === null) continue
        if (!isObject(e)) { say(`${at} must be an object, or null for none`); continue }
        for (const [k, v] of Object.entries(e)) {
          if (k in ranges) { if (!(typeof v === 'number' && v >= ranges[k][0] && v <= ranges[k][1]) || (k === 'count' && !Number.isInteger(v))) say(`${at}: "${k}" must be ${k === 'count' ? 'a whole number from ' : ''}${ranges[k].join(' to ')}`) }
          else if (k === 'colour') { if (!(isList(v, 3) && v.every((c) => c >= 0 && c <= 1)) && !(typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v))) say(`${at}: "colour" must be three numbers from 0 to 1, or "#rrggbb"`) }
          else if (k === 'shape') { if (!['heart', 'star', 'z'].includes(v) && !(Array.isArray(v) && v.length > 1 && v.length <= 64 && v.every((p) => isList(p, 2) && p.every((c) => Math.abs(c) <= 2)))) say(`${at}: "shape" must be "heart", "star", "z", or 2-64 points [x, y] within 2`) }
          else if (k === 'text') { if (typeof v !== 'string' || !v.trim() || [...v].length > 4) say(`${at}: "text" must be 1 to 4 characters`) }
          else say(`${at} has no "${k}"; there are shape, text, colour, ${Object.keys(ranges).join(', ')}`)
        }
      }
    }

    // These numbers end up in the shader, so nothing but numbers may pass.
    function look(l) {
      if (!isObject(l)) return say('"look" must be an object')
      if ('face' in l && typeof l.face !== 'boolean') say('"look.face" must be true or false')
      const need = { axis: 0, capMiddle: 0, mark: 3, fur: 3, ...(l.face === false ? {} : { round: 0, mouth: 0, eye: 2, eyeSize: 2, tongue: 3 }) }
      for (const [k, len] of Object.entries(need)) if (len ? !isList(l[k], len) : !Number.isFinite(l[k])) say(`"look.${k}" must be ${len ? `${len} numbers` : 'a number'}`)
      if ('iris' in l && !isList(l.iris, 3)) say('"look.iris" must be three numbers')
      if ('cap' in l && !(Array.isArray(l.cap) && l.cap.length > 1 && l.cap.length <= 24 && l.cap.every((p, i) => isList(p, 2) && (!i || p[0] > l.cap[i - 1][0])))) say('"look.cap" must be 2-24 [azimuth, degrees], azimuths rising')
      if ('folds' in l && !(Array.isArray(l.folds) && l.folds.length <= 12 && l.folds.every((f) => isList(f, 4)))) say('"look.folds" must be at most 12 [x0, z0, x1, z1]')
      if ('chest' in l && !(Array.isArray(l.chest) && l.chest.length <= 12 && l.chest.every((s) => Array.isArray(s) && Number.isFinite(s[0]) && Number.isFinite(s[1]) && Array.isArray(s[2]) && s[2].length > 1 && s[2].length <= 12 && s[2].every((p) => isList(p, 2))))) say('"look.chest" must be at most 12 [width, width, [[x, z], ...]]')
      if ('nose' in l && !isList(l.nose, 3)) say('"look.nose" must be three numbers')
      if ('sly' in l && !(l.sly >= 0 && l.sly <= 1)) say('"look.sly" must be 0 to 1')
      if ('muzzle' in l && !['grin', 'small', 'none'].includes(l.muzzle)) say('"look.muzzle" must be "grin", "small" or "none"')
      if ('jelly' in l && !(isObject(l.jelly) && l.jelly.clear >= 0 && l.jelly.clear <= 0.8 && Number.isFinite(l.jelly.base) && (!('bubbles' in l.jelly) || (Array.isArray(l.jelly.bubbles) && l.jelly.bubbles.length <= 12 && l.jelly.bubbles.every((b) => isList(b, 4) && b[3] > 0))))) say('"look.jelly" must be { clear: 0 to 0.8, base, bubbles? }, with at most 12 bubbles [x, y, z, radius]')
      if ('toes' in l && typeof l.toes !== 'boolean') say('"look.toes" must be true or false')
      if ('inner' in l && !(isObject(l.inner) && isList(l.inner.colour, 3) && isList(l.inner.at, 2) && isList(l.inner.size, 2) && l.inner.size.every((v) => v > 0) && (!('lean' in l.inner) || Number.isFinite(l.inner.lean)))) say('"look.inner" must be { colour, at: [x, z], size: [x, z], lean? }')
      if ('patches' in l && !(Array.isArray(l.patches) && l.patches.length <= 48 && l.patches.every((p) => isObject(p) && isList(p.colour, 3) && isList(p.at, 3) && isList(p.size, 3) && p.size.every((v) => v > 0) && (!('turn' in p) || isList(p.turn, 3)) && (!('mirror' in p) || typeof p.mirror === 'boolean')))) say('"look.patches" must be at most 48 { colour, at, size, turn?, mirror? }')
    }
  }

  /** The file with what it borrows filled in, ready for the engine. */
  function complete(file, base) {
    const own = 'parents' in file
    const data = { ...(own ? {} : base), style: {}, mask: null, ...file, defaultCoat: file.name, foreign: true }
    if (own) {
      data.rig = { ...data.rig, legs: data.rig.legs || {} }
      if (!data.style.moves) data.style = { ...data.style, moves: FIDGETS.filter((n) => file.clips[n]) }
      data.clips = castOf(file.clips)
    }
    data.ink ??= base.ink
    data.line = file.line || data.ink
    data.lash = file.lash || data.ink
    data.pivot ??= base.pivot
    data.reach ??= base.reach
    if (!('look' in file)) delete data.look
    if (!file.joints) return data
    const [bind, home, closed, stream] = ['bind', 'home', 'closed', 'stream'].map((k) => floats(data[k]))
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

  /** Give a sound file a place among the cats, and an engine, which takes a while to build: the first time it is wanted. */
  function adopt({ friends, ...file }) {
    const base = baseOf(file), { title, author, license } = file
    let made
    const kind = () => (made ??= breed(complete(file, base), null).kind)
    const place = { title, author, license, reach: file.reach ?? base.reach }
    for (const k of ['single', 'createView', 'sample', 'shutness', 'clips', 'size', 'Walker', 'Blend', 'Soft', 'Apart']) Object.defineProperty(place, k, { get: () => kind()[k], enumerable: true })
    CLAN[file.name] = place
    const along = `${file.name}+friend` // no file can have that name, so it is in nobody's way
    delete CLAN[along]
    if (friends) {
      adopt({ ...friends.model, name: along })
      Object.defineProperty(CLAN, along, { value: CLAN[along], configurable: true, enumerable: false }) // it does not come alone, so it is not listed
      place.friends = Array(friends.count).fill(along)
    }
    return { name: file.name, build: kind }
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
    refuse(check(file))
    const { name, build } = adopt(file)
    build() // someone's own cat fails here, not in the middle of a page
    return name
  }
