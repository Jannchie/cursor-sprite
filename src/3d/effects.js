  // ---------------------------------------------------------------- effects

  const [INK, PAPER, CORAL, GOLD] = ['#1d1b26', '#fffdf6', '#f0654f', '#f3b63f']
  const FINE = 65.3 // effect units per floor unit

  /** Stroke or fill a path with the same paper edge the cat has. */
  function cut(g, path, color, width) {
    g.lineJoin = g.lineCap = 'round'
    g.strokeStyle = PAPER
    g.lineWidth = (width || 0) + 3.4
    g.stroke(path)
    if (width) { g.strokeStyle = color; g.lineWidth = width; g.stroke(path) } else { g.fillStyle = color; g.fill(path) }
  }
  function shape(x, y, r, points) {
    const p = new Path2D()
    points.forEach(([a, b], i) => p[i ? 'lineTo' : 'moveTo'](x + a * r, y + b * r))
    return p
  }
  const HEART = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * TAU
    return [Math.sin(a) ** 3, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16]
  }).concat([[0, -0.31]])
  const STAR = Array.from({ length: 11 }, (_, i) => {
    const a = (i / 10) * TAU - TAU / 4, r = i % 2 ? 0.45 : 1
    return [Math.cos(a) * r, Math.sin(a) * r]
  })

  const ZED = [[0, 0], [1, 0], [0, 1.1], [1, 1.1]]
  const SHAPES = { heart: HEART, star: STAR, z: ZED }
  const FONT = '"HarmonyOS Sans SC","Microsoft YaHei",system-ui,sans-serif'
  // What a model has instead of the usual effects, by name; null for nothing at all. See docs/model-format.md.
  const OWN = new Map(Object.entries(DATA.effects || {}).map(([name, e]) => [name, e && {
    ...e,
    ...(Array.isArray(e.colour) && { colour: `rgb(${e.colour.map((v) => Math.round(v * 255))})` }),
    ...(e.shape && { shape: SHAPES[e.shape] || e.shape, line: e.line ?? (e.shape === 'z' ? 1.5 : 0) }),
  }]))
  const omits = (name) => OWN.get(name) === null

  /** One thing that floats, circles or pops up: a shape, or a few letters, about `r` large. */
  function glyph(g, x, y, r, { shape: points, text, line, colour = INK }) {
    if (!text) return cut(g, shape(x, y, r, points), colour, line)
    g.font = `700 ${(r * 2.6).toFixed(1)}px ${FONT}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineJoin = 'round'
    g.strokeStyle = PAPER
    g.lineWidth = 3.4
    g.strokeText(text, x, y)
    g.fillStyle = colour
    g.fillText(text, x, y)
  }

  const FILE = { page: [[-1, -1.25], [0.35, -1.25], [1, -0.6], [1, 1.25], [-1, 1.25], [-1, -1.25]], fold: [[0.35, -1.25], [0.35, -0.6], [1, -0.6]] }

  /** Things with a place and a life of their own: { kind, x, y, age, life }, in effect units from the cat's floor point. */
  function bits(g, list) {
    for (const b of list) {
      const u = b.age / b.life
      g.globalAlpha = clamp((1 - u) * 1.6, 0, 1)
      const own = OWN.get(b.kind)
      if (own === null) continue
      if (b.kind === 'hit') {
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * TAU + 0.3, r = 5 + u * 9, p = new Path2D()
          p.moveTo(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r * 0.8)
          p.lineTo(b.x + Math.cos(a) * (r + 5 * (1 - u)), b.y + Math.sin(a) * (r + 5 * (1 - u)) * 0.8)
          cut(g, p, i % 2 ? own?.colour || GOLD : INK, 1.7)
        }
      } else if (b.kind === 'shock') {
        const s = Math.min(1, b.age / 0.07), y = b.y - 13 * s
        if (own?.shape || own?.text) { glyph(g, b.x, y - 3, 6 * s * (own.size ?? 1) + 0.01, { colour: CORAL, ...own }); continue }
        const p = new Path2D(), d = new Path2D(), red = own?.colour || CORAL
        p.moveTo(b.x, y - 9 * s)
        p.lineTo(b.x, y - 1)
        d.arc(b.x, y + 4, 1.1, 0, TAU)
        cut(g, p, red, 3.2)
        cut(g, d, red, 1.4)
      }
    }
    g.globalAlpha = 1
  }

  /**
   * What lies flat on the floor and so belongs under the cat, `u` of the way through. (0, 0) is the
   * spot, `power` 0 to 1. Everything goes by shrinking or opening up, so the lines stay crisp.
   *   tap         the pointer clicked here
   *   pat, pats   one paw or two came down here
   *   leap, land  dust kicked backwards with a few lines of speed; two small puffs to the sides
   *   puff        a little dust from skidding paws
   */
  function ground(g, kind, heading, power, u) {
    const landing = kind === 'land', own = kind === 'tap' ? undefined : OWN.get(/^pat/.test(kind) ? 'pat' : 'dust')
    if (own === null) return
    const c = Math.cos(heading), s = Math.sin(heading), out = 1 - (1 - u) ** 2.4
    if (kind === 'tap') { // a ring of paper opening from the point that was clicked, thinner and thinner
      const r = 4 + 13 * out, inner = r * Math.min(1, 0.15 + 0.95 * u), p = new Path2D()
      if (r - inner < 0.4) return
      p.ellipse(0, 0, r, r * SIN, 0, 0, TAU)
      p.moveTo(inner, 0)
      p.ellipse(0, 0, inner, inner * SIN, 0, 0, TAU)
      g.fillStyle = PAPER
      g.fill(p, 'evenodd')
      g.strokeStyle = INK
      g.lineWidth = 1.5
      g.stroke(p)
      return
    }
    if (kind === 'pat' || kind === 'pats') { // a paw, or both, brought down flat
      const r = 9 + u * 9
      for (const off of kind === 'pats' ? [-1.5, -0.9, -0.3, 0.3, 0.9, 1.5] : [-0.8, 0, 0.8]) {
        const p = new Path2D(), x = Math.cos(heading + off), y = Math.sin(heading + off) * SIN
        p.moveTo(x * r, y * r)
        p.lineTo(x * (r + 5 * (1 - u)), y * (r + 5 * (1 - u)))
        cut(g, p, own?.colour || INK, 1.6)
      }
      return
    }
    const at = (ahead, aside) => [ahead * c - aside * s, (ahead * s + aside * c) * SIN]
    if (kind === 'leap') {
      const n = power > 0.5 ? 3 : 2
      for (let i = 0; i < n; i++) {
        const aside = (i - (n - 1) / 2) * 21, from = -2 - 20 * out - (i % 2) * 9, long = (i % 2 ? 1 : 0.7) * (20 + 18 * power) * Math.sin(Math.PI * Math.min(1, u * 1.25 + 0.2))
        if (long * smooth(0.3, 0.75, Math.abs(c)) < 3) continue // seen end on they would only be rain
        const p = new Path2D(), lift = 9 + (i % 2) * 5
        const [ax, ay] = at(from, aside), [bx, by] = at(from - long, aside)
        p.moveTo(ax, ay - lift)
        p.lineTo(bx, by - lift)
        cut(g, p, own?.colour || INK, 1.7)
      }
    }
    const puffs = kind === 'puff' ? [[0, 0, 0.6]] : landing ? [[4, -1, 0.62], [4, 1, 0.62]] : [[-10, -1, 0.95], [-14, 1, 1], [-26, 0.1, 0.75]].slice(0, power > 0.3 ? 3 : 2)
    for (const [back, aside, size] of puffs) {
      const [x, y] = at(back * out, aside * (7 + (landing ? 15 : 13) * out))
      const r = size * (5.4 + 2.6 * power) * Math.min(1, 0.55 + u * 2.5) * (1 - smooth(0.45, 1, u))
      if (r < 0.6) continue
      const p = new Path2D() // a small cloud: two rounds and one outline
      p.ellipse(x, y - r * 0.7, r, r * 0.82, 0, 0, TAU)
      p.ellipse(x + r * 0.85, y - r * 0.45, r * 0.62, r * 0.52, 0, 0, TAU)
      g.strokeStyle = INK
      g.lineWidth = 2.6
      g.stroke(p)
      g.fillStyle = own?.colour || PAPER
      g.fill(p)
    }
  }

  /** The hind paw as the model has it: half its length and width, how far its middle is ahead of the ankle, and its claws. */
  function measurePaw() {
    const foot = !LEGS.length ? RIG.root : RIG.legs.HL[2], own = new Set([foot])
    DATA.parents.forEach((p, b) => { if (own.has(p)) own.add(b) }) // and all that hangs on it
    const lo = [9, 9], hi = [-9, -9], horn = [], tex = LOOK && shorts(DATA.tex)
    for (let v = 0; v < DATA.count; v++) {
      let held = 0
      for (let i = v * 4; i < v * 4 + 4; i++) if (own.has(BONE[i])) held += WEIGHT[i]
      if (held < 128 || POS[v * 3 + 2] > 0.1) continue
      for (const k of [0, 1]) { lo[k] = Math.min(lo[k], POS[v * 3 + k]); hi[k] = Math.max(hi[k], POS[v * 3 + k]) }
      if (tex?.[v * 2 + 1] > 4000) horn.push([POS[v * 3], POS[v * 3 + 1]])
    }
    if (lo[0] > hi[0]) return null // nothing there: it leaves no prints
    // A claw is a point with nothing beside it that reaches further. The numbers on them will not do: those
    // only tell neighbouring areas apart, and a claw may be made of several.
    const tips = []
    for (const [x, y] of horn.sort((a, b) => a[1] - b[1])) {
      if (!horn.some(([u, w]) => w < y - 1e-4 && Math.abs(u - x) < 0.035) && !tips.some((t) => Math.abs(t - x) < 0.035)) tips.push(x)
    }
    return { long: (hi[1] - lo[1]) / 2, wide: (hi[0] - lo[0]) / 2, ahead: spot(HOME_WORLD, foot)[1] - (lo[1] + hi[1]) / 2, claws: tips.length }
  }

  /**
   * The print this model leaves, facing right and seen from straight above, with the ankle in the middle
   * of the picture: a pad with four round toes, or with as many pointed claws as the paw has. A body without
   * legs leaves a wet patch and a few drops. Null if nothing of it touches the floor.
   */
  function pawPrint(unit) {
    const PAW = measurePaw()
    if (!PAW) return null
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path')
    const long = PAW.long * unit, wide = PAW.wide * unit, half = Math.ceil(Math.abs(PAW.ahead) * unit + long + 2)
    const at = (x, y) => `${(PAW.ahead * unit + x * long).toFixed(2)} ${(y * wide).toFixed(2)}`
    const round = (x, y, rx, ry) => `M${at(x - rx, y)}A${rx * long} ${ry * wide} 0 1 0 ${at(x + rx, y)}A${rx * long} ${ry * wide} 0 1 0 ${at(x - rx, y)}Z`
    /** Round at the root, pointed at the tip. */
    const claw = (y, tip) => `M${at(tip, y * 1.15)}Q${at(tip - 0.25, y + 0.24)} ${at(tip - 0.55, y + 0.17)}Q${at(tip - 0.7, y)} ${at(tip - 0.55, y - 0.17)}Q${at(tip - 0.25, y - 0.24)} ${at(tip, y * 1.15)}Z`
    const toes = PAW.claws
      ? Array.from({ length: PAW.claws }, (_, i) => { const y = PAW.claws > 1 ? (i / (PAW.claws - 1)) * 2 - 1 : 0; return claw(y * 0.62, 1 - 0.2 * Math.abs(y)) })
      : [[0.2, -0.76], [0.68, -0.29], [0.68, 0.29], [0.2, 0.76]].map(([x, y]) => round(x, y, 0.25, 0.21))
    path.setAttribute('d', HOPS ? round(-0.08, 0, 0.46, 0.44) + round(0.62, -0.28, 0.1, 0.1) + round(0.50, 0.44, 0.07, 0.07) + round(-0.52, 0.54, 0.09, 0.09) : (PAW.claws ? round(-0.3, 0, 0.52, 0.78) : round(-0.42, 0, 0.46, 0.62)) + toes.join(''))
    path.setAttribute('fill', '#85838f') // seen on a light page and on a dark one
    for (const [k, v] of Object.entries({ viewBox: `${-half} ${-half} ${half * 2} ${half * 2}`, width: half * 2, height: half * 2 })) svg.setAttribute(k, v)
    svg.append(path)
    return svg
  }

  /** A sheet of paper hanging from the mouth. */
  function paperIn(g, x, y, swing, size) {
    g.save()
    g.translate(x, y)
    g.rotate(swing)
    const page = shape(0, 9.5 * size, 7.5 * size, FILE.page)
    cut(g, page, '#ffffff')
    g.strokeStyle = INK
    g.lineWidth = 1.2
    g.stroke(page)
    g.stroke(shape(0, 9.5 * size, 7.5 * size, FILE.fold))
    g.restore()
  }

  /** What circles a dizzy head: stars, or what the model has. */
  const giddy = () => { const own = OWN.get('dizzy'); return { size: 1, colour: GOLD, line: 0, ...own, shape: own?.shape || STAR } }

  /** Stars going round the crown of the head, whichever way it points. */
  function halo(g, { x, y, mouth }, t) {
    const [ux, uy] = [x - mouth.x, y - mouth.y], l = Math.hypot(ux, uy) || 1
    const [dx, dy] = [ux / l, uy / l], what = giddy()
    for (let i = 0; i < 4; i++) {
      const a = t * 5 + (i / 4) * TAU, c = Math.cos(a) * 19, s = Math.sin(a) * 6
      glyph(g, x * FINE + dx * 17 + dy * c - dx * s, y * FINE + dy * 17 - dx * c - dy * s, (3.3 + Math.sin(a)) * what.size, what)
    }
  }

  /** Things that rise from the head one after another and fade, as a model describes them. */
  function float(g, x, y, side, t, fade, { shape: points, text, line, colour, count = 3, size = 1, pace = 1, rise = 1, drift = 0, sway = 1 }) {
    for (let i = 0; i < count; i++) {
      const v = (((t * pace) / 2.4 + i / count) % 1 + 1) % 1
      g.globalAlpha = fade * Math.min(1, Math.sin(v * Math.PI) * 1.8)
      glyph(g, x + side * drift * (6 + v * 15) + sway * 16 * Math.sin(i * 2.4 + v * 3), y - 2 - v * 26 * rise, (3.2 + v * 2) * size, { shape: points, text, line, colour })
    }
    g.globalAlpha = 1
  }

  /** A speech bubble beside the head. */
  function bubble(g, x, y, side, u, text, colour = INK) {
    const s = clamp(Math.min(u / 0.14, (1 - u) / 0.12), 0, 1)
    if (s <= 0.02) return
    g.save()
    g.font = `700 13px ${FONT}`
    const long = text ? g.measureText(text).width : 0, fit = Math.min(1, 80 / Math.max(long, 1)) // there is only so much room beside the head
    const wide = text ? Math.max(17, (long * fit) / 2 + 7) : 17
    if (fit < 1) g.font = `700 ${(13 * fit).toFixed(1)}px ${FONT}`
    g.translate(x + side * (10 + wide), y - 9)
    g.scale(s, s)
    g.rotate(side * 0.08)
    const p = new Path2D()
    p.ellipse(0, 0, wide, 11, 0, 0, TAU)
    const tail = shape(17 * side - wide * side, 0, 1, [[-side * 11, 5], [-side * 17, 14], [-side * 4, 9]])
    g.lineJoin = 'round'
    g.strokeStyle = INK
    g.lineWidth = 3
    g.stroke(p)
    g.stroke(tail)
    g.fillStyle = PAPER
    g.fill(p)
    g.fill(tail)
    g.fillStyle = colour
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(text || '喵！', text ? 0 : 2.5, 0.8) // meow!
    g.restore()
  }

  /** Draw what surrounds the cat. (0, 0) is its floor point, `head` the top of its head, u the progress of the clip. */
  function effects(g, clip, heading, u, t, head, loading) {
    const flat = clip === 'side' || clip === 'belly' || clip === 'fall' // lying down, the top of the head is off to one side
    const hx = (flat ? head.mouth.x : head.x) * FINE, hy = (flat ? head.mouth.y - 0.5 : head.y) * FINE
    const side = Math.cos(heading) < 0 ? -1 : 1
    const asleep = clip === 'sleep' || clip === 'side' || clip === 'belly', name = asleep ? 'sleep' : clip === 'fall' ? 'dizzy' : clip
    const own = OWN.get(name), once = CLIPS[clip]?.seconds && !CLIPS[clip].loop
    if (own && name !== 'dizzy') {
      if (own.say) bubble(g, hx, hy, side, once ? u : 0.5, own.say, own.colour)
      if (own.shape || own.text || !own.say) {
        const usual = asleep ? { colour: INK, drift: 1, sway: 0.15, shape: ZED, line: 1.5 } : { colour: CORAL, shape: HEART }
        float(g, hx, hy, side, t, once ? clamp(Math.min(u, 1 - u) / 0.1, 0, 1) : 1, { ...usual, ...own })
      }
    } else if (own === null) {
      // the model wants nothing here
    } else if (asleep) {
      for (let i = 0; i < 3; i++) {
        const v = (t / 3.2 + i / 3) % 1
        g.globalAlpha = Math.min(1, Math.sin(v * Math.PI) * 1.8)
        cut(g, shape(hx + side * (6 + v * 15) + Math.sin(v * 7) * 2, hy - 2 - v * 26, 3 + v * 4, ZED), INK, 1.5)
      }
    } else if (clip === 'purr' && u > 0.1 && u < 0.92) {
      for (let i = 0; i < 4; i++) {
        const v = (t / 1.5 + i / 4) % 1
        g.globalAlpha = Math.min(1, Math.sin(v * Math.PI) * 2)
        cut(g, shape(hx + Math.sin(i * 2.4 + v * 2) * 27, hy + 4 - v * 24, 2.6 + (i % 2) * 1.4, HEART), CORAL)
      }
      g.globalAlpha = 1
      const shake = Math.sin(t * 50) * 0.7
      for (const s of [-1, 1]) {
        for (let j = 0; j < 2; j++) {
          const p = new Path2D(), mid = s < 0 ? Math.PI : 0
          p.ellipse(s * shake, -20, 39 + j * 5, 30, 0, mid - 0.24 + j * 0.05, mid + 0.24 - j * 0.05)
          cut(g, p, INK, 1.2)
        }
      }
    } else if (clip === 'fall' && u > 0.6 && u < 0.9) {
      halo(g, head, t)
    } else if (clip === 'meow') bubble(g, hx, hy, side, u)
    if (clip === 'dizzy') {
      const what = giddy()
      for (let i = 0; i < 4 && !omits('dizzy'); i++) {
        const a = t * 4.6 + (i / 4) * TAU
        glyph(g, hx + Math.cos(a) * 21, hy - 3 + Math.sin(a) * 6.5, (3.3 + Math.sin(a)) * what.size, what)
      }
    }
    if (loading) {
      g.globalAlpha = 1
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU, p = new Path2D()
        p.arc(hx + Math.cos(a) * 6.5, hy - 10 + Math.sin(a) * 6.5, 1.5, 0, TAU)
        cut(g, p, (Math.floor(t * 9) - i + 80) % 8 < 3 ? CORAL : '#b9b4c4')
      }
    }
    g.globalAlpha = 1
  }

