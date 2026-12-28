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

  const FILE = { page: [[-1, -1.25], [0.35, -1.25], [1, -0.6], [1, 1.25], [-1, 1.25], [-1, -1.25]], fold: [[0.35, -1.25], [0.35, -0.6], [1, -0.6]] }

  /** Things with a place and a life of their own: { kind, x, y, age, life }, in effect units from the cat's floor point. */
  function bits(g, list) {
    for (const b of list) {
      const u = b.age / b.life
      g.globalAlpha = clamp((1 - u) * 1.6, 0, 1)
      if (b.kind === 'dust') {
        const p = new Path2D(), r = 1.6 + u * 4.5
        p.ellipse(b.x, b.y - u * 5, r, r * 0.8, 0, 0, TAU)
        g.fillStyle = PAPER
        g.fill(p)
        g.strokeStyle = '#b9b4c4'
        g.lineWidth = 0.9
        g.stroke(p)
      } else if (b.kind === 'hit') {
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * TAU + 0.3, r = 5 + u * 9, p = new Path2D()
          p.moveTo(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r * 0.8)
          p.lineTo(b.x + Math.cos(a) * (r + 5 * (1 - u)), b.y + Math.sin(a) * (r + 5 * (1 - u)) * 0.8)
          cut(g, p, i % 2 ? GOLD : INK, 1.7)
        }
      } else if (b.kind === 'shock') {
        const s = Math.min(1, b.age / 0.07), y = b.y - 13 * s
        const p = new Path2D(), d = new Path2D()
        p.moveTo(b.x, y - 9 * s)
        p.lineTo(b.x, y - 1)
        d.arc(b.x, y + 4, 1.1, 0, TAU)
        cut(g, p, CORAL, 3.2)
        cut(g, d, CORAL, 1.4)
      }
    }
    g.globalAlpha = 1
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

  /** Draw what surrounds the cat. (0, 0) is its floor point, `head` the top of its head, u the progress of the clip. */
  function effects(g, clip, heading, u, t, head, loading) {
    const flat = clip === 'side' || clip === 'belly' // lying down, the top of the head is off to one side
    const hx = (flat ? head.mouth.x : head.x) * FINE, hy = (flat ? head.mouth.y - 0.5 : head.y) * FINE
    const side = Math.cos(heading) < 0 && clip !== 'fall' ? -1 : 1
    if (clip === 'sleep' || clip === 'side' || clip === 'belly') {
      for (let i = 0; i < 3; i++) {
        const v = (t / 3.2 + i / 3) % 1
        g.globalAlpha = Math.min(1, Math.sin(v * Math.PI) * 1.8)
        cut(g, shape(hx + side * (6 + v * 15) + Math.sin(v * 7) * 2, hy - 2 - v * 26, 3 + v * 4, [[0, 0], [1, 0], [0, 1.1], [1, 1.1]]), INK, 1.5)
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
      for (let i = 0; i < 4; i++) {
        const a = t * 5 + (i / 4) * TAU
        cut(g, shape(hx - side * 31 + Math.cos(a) * 19, hy - 23 + Math.sin(a) * 6, 3.3 + Math.sin(a), STAR), GOLD)
      }
    } else if (/^paw/.test(clip)) {
      const v = (u - (clip === 'paws' ? 0.52 : 0.42)) / 0.36
      if (v >= 0 && v < 1) {
        const x = Math.cos(heading) * DATA.reach * FINE, y = Math.sin(heading) * DATA.reach * FINE * SIN
        const r = 9 + v * 9
        for (const off of clip === 'paws' ? [-1.5, -0.9, -0.3, 0.3, 0.9, 1.5] : [-0.8, 0, 0.8]) {
          const p = new Path2D(), a = heading + off
          p.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r * SIN)
          p.lineTo(x + Math.cos(a) * (r + 5 * (1 - v)), y + Math.sin(a) * (r + 5 * (1 - v)) * SIN)
          cut(g, p, INK, 1.6)
        }
      }
    } else if (clip === 'meow') {
      const s = clamp(Math.min(u / 0.14, (1 - u) / 0.12), 0, 1)
      if (s > 0.02) {
        g.save()
        g.translate(hx + side * 27, hy - 9)
        g.scale(s, s)
        g.rotate(side * 0.08)
        const p = new Path2D()
        p.ellipse(0, 0, 17, 11, 0, 0, TAU)
        const tail = shape(0, 0, 1, [[-side * 11, 5], [-side * 17, 14], [-side * 4, 9]])
        g.lineJoin = 'round'
        g.strokeStyle = INK
        g.lineWidth = 3
        g.stroke(p)
        g.stroke(tail)
        g.fillStyle = PAPER
        g.fill(p)
        g.fill(tail)
        g.fillStyle = INK
        g.font = '700 13px "HarmonyOS Sans SC","Microsoft YaHei",system-ui,sans-serif'
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.fillText('喵！', 2.5, 0.8) // meow!
        g.restore()
      }
    }
    if (clip === 'dizzy') {
      for (let i = 0; i < 4; i++) {
        const a = t * 4.6 + (i / 4) * TAU
        cut(g, shape(hx + Math.cos(a) * 21, hy - 3 + Math.sin(a) * 6.5, 3.3 + Math.sin(a), STAR), GOLD)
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

