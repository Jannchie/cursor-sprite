  // ---------------------------------------------------------------- sculpt
  // A cat from a recipe, which says in a few lines how it differs from Kimera (docs/model-format.md).
  // The same as sculpt.py, for a page: distance functions, melted together and turned into a skinned mesh.
  // The model faces -Y, the floor is z = 0.

  const sculpt = (() => {
    const SHAPE = {
      head: { width: 1, height: 1, cheeks: 1 },
      body: { width: 1, chest: 1 },
      legs: { width: 1, claws: true },
      ears: { points: [[0.200, -0.05, 1.12], [0.208, -0.045, 1.24], [0.214, -0.035, 1.37], [0.214, -0.02, 1.50]], width: 0.140, taper: 2.1, flat: 0.48 },
      tail: {
        points: [[0.47, 0.45], [0.57, 0.47], [0.65, 0.54], [0.69, 0.64], [0.69, 0.75], [0.70, 0.86], [0.74, 0.98], [0.82, 1.14]],
        radii: [[0, 0.060], [0.12, 0.072], [0.3, 0.125], [0.5, 0.158], [0.68, 0.135], [0.85, 0.075], [1, 0.004]], tufts: true,
      },
    }
    const RANGE = { // what keeps a cat a cat, and the grid small
      'head.width': [0.6, 1.5], 'head.height': [0.6, 1.5], 'head.cheeks': [0, 2], 'body.width': [0.6, 1.6], 'body.chest': [0, 1.8],
      'legs.width': [0.5, 1.6], 'ears.width': [0.03, 0.3], 'ears.taper': [0.5, 6], 'ears.flat': [0.2, 1],
    }
    const PALETTE = { fur: [0.985, 0.98, 0.965], mark: [0.455, 0.635, 0.745], claws: [0.765, 0.885, 0.890], tongue: [0.97, 0.68, 0.73], ink: [0.085, 0.085, 0.10] }
    const LOOK = {
      axis: -0.10, round: 0.40, eye: [0.196, 0.985], eyeSize: [0.104, 0.079], mouth: 0.888, capMiddle: 0.90,
      cap: [[0, 58], [0.25, 47.5], [0.50, 40], [0.80, 35], [1.05, 32], [1.30, 29.5], [1.55, 25], [1.95, 12], [2.4, 0], [3.1416, -9]],
      folds: [[0.196, 1.395, 0.180, 1.250], [0.180, 1.250, 0.226, 1.266], [0.190, 1.218, 0.224, 1.226]],
    }
    // Kimera's skeleton, in the order the engine numbers it.
    const BONES = ('Bone.010 Bone Bone.021 Bone.022.L Bone.023.L Bone.022.R Bone.023.R Bone.022.R.001 Bone.004 Bone.024.L Bone.024.R Bone.030 Bone.001 Bone.002 '
      + 'Bone.010.L.004 Bone.010.R.004 Bone.025.L Bone.025.R Bone.031 Bone.005 Bone.003.L Bone.003.R Bone.004.L.001 Bone.004.R.001 Bone.004.L.011 Bone.004.R.011 '
      + 'Bone.007 Bone.008 Bone.011.L.001 Bone.011.R.001 Bone.026.L Bone.026.R Bone.032 Bone.004.L Bone.004.R Bone.013.L.001 Bone.013.R.001 Bone.033 Bone.005.L '
      + 'Bone.005.R Bone.012.L.001 Bone.012.R.001 Bone.034 Bone.014.L Bone.014.R Bone.035 Bone.036').split(' ')
    const CHEST = [
      [[0.050, -0.262, 0.545], [0.108, -0.264, 0.540]], [[0.050, -0.275, 0.488], [0.118, -0.290, 0.482]], [[0.045, -0.270, 0.440], [0.092, -0.288, 0.420]],
      [[-0.060, -0.268, 0.530], [-0.120, -0.276, 0.518]], [[-0.060, -0.272, 0.482], [-0.120, -0.282, 0.470]], [[-0.055, -0.268, 0.440], [-0.108, -0.280, 0.428]],
    ]
    const FRONT = 0.175, HIND = 0.205 // x of the legs
    const { hypot, min, max, abs, PI } = Math
    const clamp = (v, a, b) => min(b, max(a, v))
    const span = (n) => Array.from({ length: n }, (_, i) => i / (n - 1))
    const add = (a, b, k = 1) => a.map((v, i) => v + k * b[i])

    // Distance functions of x, y, z.
    const ell = ([a, b, c], [u, v, w]) => (x, y, z) => {
      const p = (x - a) / u, q = (y - b) / v, r = (z - c) / w, k0 = Math.sqrt(p * p + q * q + r * r)
      return k0 * (k0 - 1) / max(Math.sqrt((p / u) ** 2 + (q / v) ** 2 + (r / w) ** 2), 1e-6)
    }
    /** A stick from a to b, ra thick at one end and rb at the other; `flat` squashes it along y. */
    const rod = (a, b, ra, rb, flat = 1) => {
      const ax = a[0], ay = a[1] / flat, az = a[2], bx = b[0] - ax, by = b[1] / flat - ay, bz = b[2] - az, l = bx * bx + by * by + bz * bz, dr = rb - ra
      return (x, y, z) => {
        const px = x - ax, py = y / flat - ay, pz = z - az, t = clamp((px * bx + py * by + pz * bz) / l, 0, 1)
        const u = px - t * bx, v = py - t * by, w = pz - t * bz
        return Math.sqrt(u * u + v * v + w * w) - ra - dr * t
      }
    }
    const chain = (pts, radii, flat) => {
      const rods = pts.slice(1).map((b, i) => rod(pts[i], b, radii[i], radii[i + 1], flat))
      // Far outside a box round all of it, the way to the box will do: nothing melts from there.
      const lo = [0, 1, 2].map((i) => min(...pts.map((p, n) => p[i] - radii[n]))), hi = [0, 1, 2].map((i) => max(...pts.map((p, n) => p[i] + radii[n])))
      return (x, y, z) => {
        const far = max(lo[0] - x, x - hi[0], lo[1] - y, y - hi[1], lo[2] - z, z - hi[2])
        if (far > 0.25) return far
        let d = Infinity
        for (const f of rods) d = min(d, f(x, y, z))
        return d
      }
    }
    const smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h) }
    /** Shapes melted together: [f, how softly it melts into what came before]. */
    const melt = (list) => (x, y, z) => { let d = list[0][0](x, y, z); for (let i = 1; i < list.length; i++) d = smin(d, list[i][0](x, y, z), list[i][1]); return d }
    const interp = (x, pts) => {
      if (x <= pts[0][0]) return pts[0][1]
      for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [a, u] = pts[i - 1], [b, v] = pts[i]; return u + (v - u) * (x - a) / (b - a) }
      return pts[pts.length - 1][1]
    }
    /** Catmull-Rom through the points. */
    const curve = (pts, n) => {
      const P = [add(pts[0].map((v) => 2 * v), pts[1], -1), ...pts, add(pts[pts.length - 1].map((v) => 2 * v), pts[pts.length - 2], -1)]
      return span(n).map((s) => {
        const t = s * (pts.length - 1), i = min(Math.floor(t + 1e-9), pts.length - 2), f = t - i, [a, b, c, d] = P.slice(i, i + 4)
        return b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f ** 3))
      })
    }

    function bodyOf(shape) {
      const { head, body, legs, ears, tail } = shape
      const earPts = curve(ears.points, 13)
      const earR = span(13).map((t) => ears.width * (1 - t ** ears.taper) * interp(t, [[0, 0.80], [0.2, 1]]) + 0.004)
      const tailPts = curve([[0, 0.36, 0.42], ...tail.points.map(([y, z]) => [0, y, z])], 25)
      const tailR = span(25).map((t) => interp(t, tail.radii))
      // Locks of fur that peel off the tail and point to its tip.
      const tufts = !tail.tufts ? [] : [[0.34, 90, 0.17], [0.42, -90, 0.18], [0.54, 80, 0.18], [0.62, -80, 0.17], [0.38, 0, 0.18], [0.38, 180, 0.18], [0.56, 10, 0.18], [0.56, 170, 0.18]].map(([t, turn, reach]) => {
        const i = Math.floor(t * 24), c = tailPts[i], long = add(tailPts[i + 1], tailPts[i - 1], -1), l = hypot(...long), d = long.map((v) => v / l)
        const co = Math.cos(turn * PI / 180), si = Math.sin(turn * PI / 180), out = [co, d[2] * si, -d[1] * si], r = tailR[i]
        return [add(c, out, r * 0.55), add(add(c, out, r + 0.050), d, reach * 0.85), r * 0.60]
      })
      const cheeks = !head.cheeks ? [] : [[-0.13, 0.885, 0.474, 0.838], [-0.13, 0.835, 0.440, 0.776], [-0.12, 0.795, 0.372, 0.728]].map(([y, z, x, zt]) => [y, z, 0.30 + (x - 0.30) * head.cheeks, z + (zt - z) * head.cheeks])
      const foreleg = (s) => {
        const x = s * FRONT, w = legs.width
        return melt([[chain([[s * 0.165, -0.095, 0.45], [x, -0.115, 0.28], [x, -0.125, 0.11]], [0.108 * w, 0.100 * w, 0.094 * w])], [ell([x, -0.165, 0.072], [0.114 * w, 0.132, 0.072]), 0.045]])
      }
      const hindleg = (s) => {
        const x = s * HIND, w = legs.width
        return melt([[ell([s * 0.195, 0.27, 0.32], [0.140, 0.180, 0.180])], [rod([x, 0.33, 0.21], [x, 0.30, 0.10], 0.102 * w, 0.092 * w), 0.05], [ell([x, 0.235, 0.072], [0.114 * w, 0.144, 0.072]), 0.045]])
      }
      const earShape = chain(earPts, earR, ears.flat), w = body.width, c = body.chest
      const parts = [
        ['torso', melt([
          [ell([0, 0.10, 0.42], [0.280 * w, 0.31, 0.225])], [ell([0, 0.24, 0.385], [0.320 * w, 0.225, 0.240]), 0.10], [ell([0, -0.07, 0.47], [0.245 * w, 0.170, 0.190]), 0.08],
          ...(c ? [[ell([0, -0.200, 0.470], [0.175 * c, 0.125 * c, 0.135 * c]), 0.07], ...CHEST.map(([a, b]) => [rod(a, b, 0.034, 0.018), 0.030])] : []),
        ]), 0],
        ['HL', hindleg(1), 0.05], ['HR', hindleg(-1), 0.05], ['FL', foreleg(1), 0.04], ['FR', foreleg(-1), 0.04],
        ['neck', rod([0, -0.04, 0.50], [0, -0.08, 0.72], 0.155, 0.15), 0.05],
        ['head', melt([
          [ell([0, -0.10, 0.945], [0.385 * head.width, 0.345, 0.315 * head.height])], [ell([0, -0.12, 0.865], [0.408 * head.width, 0.335, 0.215]), 0.10],
          ...[1, -1].flatMap((s) => cheeks.map(([y, z, x1, z1]) => [rod([s * 0.30, y, z], [s * x1, y + 0.02, z1], 0.078, 0.002), 0.016])),
        ]), 0.025],
        ['earL', earShape, 0.045], ['earR', (x, y, z) => earShape(-x, y, z), 0.045],
        ['tail', melt([[chain(tailPts, tailR)], ...tufts.map(([a, b, r]) => [rod(a, b, r, 0.003), 0.018])]), 0.03],
      ]
      const tips = [...tufts.map((t) => t[1]), tailPts[24], ...cheeks.flatMap(([y, , x, z]) => [1, -1].map((s) => [s * x, y + 0.02, z])), ...[1, -1].map((s) => [s * earPts[12][0], earPts[12][1], earPts[12][2]])]
      return { shape, earPts, tailPts, parts, field: melt(parts.map(([, f, k]) => [f, k])), tips }
    }

    /** Surface nets: a vertex in every cell the surface passes, a quad across every edge it cuts. */
    function net({ shape, earPts, tailPts, field }, h) {
      const lo = [-0.56, -0.56, -0.05], hi = [0.56, 1.0, 1.66]
      const least = [0, 0, 0].map(() => Infinity), most = [0, 0, 0].map(() => -Infinity)
      const see = (p) => p.forEach((v, i) => { for (const u of i ? [v] : [v, -v]) { least[i] = min(least[i], u); most[i] = max(most[i], u) } })
      const all = (p, d) => p.map((v) => v + d)
      for (const p of earPts) { see(all(p, 0.2)); see(all(p, -0.2)) }
      for (const p of tailPts) { see(all(p, 0.25)); see(all(p, -0.25)) }
      see([0.42 * shape.head.width + 0.06, 0.06, 0.06]); see([0.34 * shape.body.width + 0.06, 0.06, 0.06])
      for (const i of [0, 1]) lo[i] -= h * max(0, Math.ceil((lo[i] - least[i]) / h))
      const n = lo.map((v, i) => Math.ceil((max(hi[i], most[i]) - v) / h)), step = [n[1] * n[2], n[2], 1]
      const d = new Float64Array(n[0] * n[1] * n[2])
      for (let i = 0, at = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) d[at++] = field(lo[0] + h * i, lo[1] + h * j, lo[2] + h * k)
      const index = new Int32Array(d.length).fill(-1), pos = [], quads = []
      for (let i = 0; i < n[0] - 1; i++) for (let j = 0; j < n[1] - 1; j++) for (let k = 0; k < n[2] - 1; k++) {
        const o = i * step[0] + j * step[1] + k
        let within = 0
        for (let c = 0; c < 8; c++) if (d[o + (c & 1) * step[0] + ((c >> 1) & 1) * step[1] + (c >> 2)] < 0) within++
        if (!within || within === 8) continue // as most cells are
        const sum = [0, 0, 0]
        let count = 0
        for (let axis = 0; axis < 3; axis++) for (const u of [0, 1]) for (const w of [0, 1]) {
          const U = (axis + 1) % 3, W = (axis + 2) % 3, a = d[o + u * step[U] + w * step[W]], b = d[o + u * step[U] + w * step[W] + step[axis]]
          if ((a < 0) === (b < 0)) continue
          sum[U] += u; sum[W] += w; sum[axis] += a / (a - b); count++
        }
        index[o] = pos.length / 3
        pos.push(lo[0] + h * (i + sum[0] / count), lo[1] + h * (j + sum[1] / count), lo[2] + h * (k + sum[2] / count))
      }
      for (let axis = 0; axis < 3; axis++) {
        const U = step[(axis + 1) % 3], W = step[(axis + 2) % 3], end = n.map((v, i) => v - (i === axis ? 1 : 0))
        for (const flip of [false, true]) for (let i = 0; i < end[0]; i++) for (let j = 0; j < end[1]; j++) for (let k = 0; k < end[2]; k++) {
          const o = i * step[0] + j * step[1] + k, a = d[o] < 0, b = d[o + step[axis]] < 0
          if (flip ? a || !b : !a || b) continue
          const q = [index[o - U - W], index[o - W], index[o], index[o - U]]
          quads.push(flip ? q.reverse() : q)
        }
      }
      return { pos: Float64Array.from(pos), quads }
    }

    function skin(cat, h) {
      const { pos, quads } = net(cat, h), { field } = cat, n = pos.length / 3, e = 2e-3
      for (let round = 0; round < 3; round++) { // even the net out, then pull it back onto the true surface
        const near = new Float64Array(n * 3), count = new Uint16Array(n)
        for (const q of quads) for (let i = 0; i < 4; i++) for (const [a, b] of [[q[i], q[(i + 1) % 4]], [q[(i + 1) % 4], q[i]]]) { for (let c = 0; c < 3; c++) near[a * 3 + c] += pos[b * 3 + c]; count[a]++ }
        for (let v = 0; v < n; v++) {
          let [x, y, z] = [0, 1, 2].map((c) => pos[v * 3 + c] + 0.4 * (near[v * 3 + c] / count[v] - pos[v * 3 + c]))
          for (let i = 0; i < 2; i++) {
            const gx = field(x + e, y, z) - field(x - e, y, z), gy = field(x, y + e, z) - field(x, y - e, z), gz = field(x, y, z + e) - field(x, y, z - e)
            const s = clamp(field(x, y, z), -0.01, 0.01) / max(hypot(gx, gy, gz), 1e-9)
            x -= s * gx; y -= s * gy; z -= s * gz
          }
          pos.set([x, y, z], v * 3)
        }
      }
      // The grid is too coarse for the points of the locks: pull the nearest vertex out to each tip.
      for (const t of cat.tips) {
        let best = 0, far = Infinity
        for (let v = 0; v < n; v++) { const l = hypot(pos[v * 3] - t[0], pos[v * 3 + 1] - t[1], pos[v * 3 + 2] - t[2]); if (l < far) { far = l; best = v } }
        pos.set(t, best * 3)
      }
      return { pos, quads }
    }

    /** Blend between bones along a line: stops is [[place, bone], ...] in rising order. */
    const hats = (x, stops) => {
      if (x <= stops[0][0]) return [[stops[0][1], 1]]
      for (let i = 1; i < stops.length; i++) if (x <= stops[i][0]) { const t = (x - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]); return [[stops[i - 1][1], 1 - t], [stops[i][1], t]] }
      return [[stops[stops.length - 1][1], 1]]
    }
    const nearest = (pts, x, y, z) => { let best = 0, far = Infinity; pts.forEach((p, i) => { const l = hypot(x - p[0], y - p[1], z - p[2]); if (l < far) { far = l; best = i } }); return best }
    function bonesAt(name, { earPts, tailPts }, x, y, z) {
      if (name === 'torso') return hats(y, [[0.05, 'Bone.004'], [0.17, 'Bone.021'], [0.28, 'Bone']])
      if (name === 'neck') return hats(z, [[0.56, 'Bone.004'], [0.64, 'Bone.001'], [0.72, 'Bone.002']])
      if (name === 'head') return [['Bone.002', 1]]
      if (name === 'tail') return hats(nearest(tailPts, x, y, z) / 24, [0, 1, 2, 3, 4, 5, 6].map((k) => [(k + 0.9) / 8, `Bone.0${30 + k}`]))
      if (name.startsWith('ear')) {
        const s = name[3], bones = ['Bone.002', `Bone.004.${s}`, `Bone.004.${s}`, `Bone.005.${s}`], root = earPts[0][2], long = earPts[12][2] - root
        if (long > 0.15) return hats(z, [-1, 4, 10, 16].map((k, i) => [root + long * k / 19, bones[i]])) // upright: by height
        return hats(nearest(earPts, s === 'L' ? x : -x, y, z) / 12, [-0.05, 0.21, 0.53, 0.84].map((k, i) => [k, bones[i]]))
      }
      const s = name[1]
      if (name[0] === 'F') return hats(z, [[0.075, `Bone.012.${s}.001`], [0.13, `Bone.013.${s}.001`], [0.22, `Bone.013.${s}.001`], [0.31, `Bone.011.${s}.001`], [0.42, `Bone.011.${s}.001`], [0.54, 'Bone.004']])
      return hats(z, [[0.075, `Bone.025.${s}`], [0.13, `Bone.024.${s}`], [0.17, `Bone.024.${s}`], [0.25, `Bone.023.${s}`], [0.36, `Bone.023.${s}`], [0.50, 'Bone']])
    }

    /** A fat leaf for each claw: round at the root, pointed at the tip, drooping to the floor. */
    function claws(add) {
      const LONG = 0.122, WIDE = 0.042, SEG = 12, RINGS = 9
      for (const [side, s] of [['L', 1], ['R', -1]]) for (const k of [-1, 0, 1]) for (const [x, y, z, bone] of [[FRONT, -0.232, 0.074, 'Bone.014.'], [HIND, 0.152, 0.072, 'Bone.026.']]) {
        const base = [s * x + k * 0.068, y + abs(k) * 0.024, z], co = Math.cos(k * 0.24), si = Math.sin(k * 0.24), verts = [], faces = []
        const put = (u, v, w) => verts.push([base[0] + co * u + si * v, base[1] + si * u - co * v, base[2] + w])
        put(0, 0, 0)
        for (let i = 1; i < RINGS; i++) {
          const t = i / RINGS, r = WIDE * min(1, (t / 0.32) ** 0.5) * (1 - max(0, (t - 0.32) / 0.68) ** 1.7)
          for (let j = 0; j < SEG; j++) { const a = j / SEG * 2 * PI; put(r * Math.cos(a), LONG * t, 0.022 * Math.sin(t * PI * 0.8) - 0.040 * t * t + r * 0.85 * Math.sin(a)) }
        }
        put(0, LONG, 0.022 * Math.sin(PI * 0.8) - 0.040)
        const ring = (i, j) => 1 + (i - 1) * SEG + j % SEG
        for (let j = 0; j < SEG; j++) {
          faces.push([0, ring(1, j + 1), ring(1, j)])
          for (let i = 1; i < RINGS - 1; i++) faces.push([ring(i, j), ring(i, j + 1), ring(i + 1, j + 1), ring(i + 1, j)])
          faces.push([ring(RINGS - 1, j), ring(RINGS - 1, j + 1), 1 + (RINGS - 1) * SEG])
        }
        add(verts, faces, BONES.indexOf(bone + side), k + 2)
      }
    }

    /** Of each vertex: the normals of its faces, by the angle they meet it at. */
    function normals(pos, tris) {
      const out = new Float64Array(pos.length), at = (v) => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]]
      const unit = (v) => { const l = max(hypot(...v), 1e-12); return v.map((c) => c / l) }
      for (let t = 0; t < tris.length; t += 3) {
        const p = [at(tris[t]), at(tris[t + 1]), at(tris[t + 2])], [a, b] = [add(p[1], p[0], -1), add(p[2], p[0], -1)]
        const n = unit([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]])
        for (let i = 0; i < 3; i++) {
          const u = unit(add(p[(i + 1) % 3], p[i], -1)), v = unit(add(p[(i + 2) % 3], p[i], -1)), w = Math.acos(clamp(u[0] * v[0] + u[1] * v[1] + u[2] * v[2], -1, 1))
          for (let c = 0; c < 3; c++) out[tris[t + i] * 3 + c] += n[c] * w
        }
      }
      for (let v = 0; v < out.length; v += 3) out.set(unit([out[v], out[v + 1], out[v + 2]]), v)
      return out
    }

    const base64 = (typed) => { const b = new Uint8Array(typed.buffer); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s) }
    const shorts = (values, scale) => base64(Int16Array.from(values, (v) => clamp(Math.round(v * scale), -32767, 32767)))
    const isColour = (c) => /^#[0-9a-f]{6}$/i.test(c) || (Array.isArray(c) && c.length === 3 && c.every((v) => v >= 0 && v <= 1))
    const rgb = (c) => (typeof c === 'string' ? [1, 3, 5].map((i) => +(parseInt(c.slice(i, i + 2), 16) / 255).toFixed(4)) : c)

    /** Everything that is wrong with a recipe, in words. What it leads to is checked as a model file. */
    function wrong(recipe) {
      const bad = []
      const known = (o, keys, where) => { for (const k of Object.keys(o)) if (!keys.includes(k)) bad.push(`${where} has no "${k}"; there are ${keys.join(', ')}`) }
      const list = (v, least, most, size, from, to) => Array.isArray(v) && v.length >= least && v.length <= most && v.every((p) => Array.isArray(p) && p.length === size && p.every((c) => c >= from && c <= to))
      known(recipe, ['name', 'title', 'author', 'license', 'palette', 'shape', 'look', 'style', 'effects'], 'a recipe')
      for (const k of ['palette', 'shape', 'look', 'style', 'effects']) if (k in recipe && !isObject(recipe[k])) return [...bad, `"${k}" must be an object`]
      const { palette = {}, shape = {}, look = {} } = recipe
      known(palette, Object.keys(PALETTE), '"palette"')
      for (const [k, v] of Object.entries(palette)) if (!isColour(v)) bad.push(`"palette.${k}" must be a colour like "#f3a64f"`)
      known(shape, Object.keys(SHAPE), '"shape"')
      for (const [part, given] of Object.entries(shape)) {
        if (!SHAPE[part]) continue
        if (!isObject(given)) { bad.push(`"shape.${part}" must be an object`); continue }
        known(given, Object.keys(SHAPE[part]), `"shape.${part}"`)
        for (const [k, v] of Object.entries(given)) {
          const range = RANGE[`${part}.${k}`]
          if (range && !(typeof v === 'number' && v >= range[0] && v <= range[1])) bad.push(`"shape.${part}.${k}" must be ${range[0]} to ${range[1]}`)
          if (['claws', 'tufts'].includes(k) && typeof v !== 'boolean') bad.push(`"shape.${part}.${k}" must be true or false`)
        }
      }
      if (shape.ears?.points && !list(shape.ears.points, 2, 8, 3, -1, 1.9)) bad.push('"shape.ears.points" must be 2-8 [x, y, z] from the root to the tip')
      if (shape.tail?.points && !list(shape.tail.points, 8, 16, 2, 0, 1.9)) bad.push('"shape.tail.points" must be 8-16 [y, z] from the root to the tip')
      if (shape.tail?.radii && !(list(shape.tail.radii, 2, 16, 2, 0, 1) && shape.tail.radii.every(([t, r], i, all) => r <= 0.3 && (!i || t > all[i - 1][0])))) bad.push('"shape.tail.radii" must be 2-16 [position, radius], positions rising from 0 to 1, radii up to 0.3')
      for (const pts of [shape.ears?.points, shape.tail?.points]) if (Array.isArray(pts) && pts.some((p, i) => i && `${p}` === `${pts[i - 1]}`)) bad.push('two points in a row must not be the same')
      for (const [k, v] of [['iris', look.iris], ['nose', look.nose], ['inner.colour', look.inner?.colour], ...(Array.isArray(look.patches) ? look.patches : []).map((p, i) => [`patches[${i}].colour`, p?.colour ?? null])]) if (v !== undefined && !(v === null && !k.startsWith('patches')) && !isColour(v)) bad.push(`"look.${k}" must be a colour like "#7fb069"`)
      known(look, [...Object.keys(LOOK), 'iris', 'nose', 'sly', 'muzzle', 'inner', 'toes', 'chest', 'patches'], '"look"')
      return bad.slice(0, 20)
    }

    /** The model file of a sound recipe. */
    function model(recipe, voxel = 0.019) {
      const shape = Object.fromEntries(Object.entries(SHAPE).map(([k, v]) => [k, { ...v, ...recipe.shape?.[k] }])), cat = bodyOf(shape)
      const { pos: skinPos, quads } = skin(cat, voxel), soft = skinPos.length / 3
      const pos = [...skinPos], faces = quads, stiff = [], claw = []
      if (shape.legs.claws) claws((verts, own, bone, number) => {
        const start = pos.length / 3
        for (const v of verts) { pos.push(...v); stiff.push(bone); claw.push(number) }
        for (const f of own) faces.push(f.map((v) => v + start))
      })
      const count = pos.length / 3, tris = faces.flatMap((f) => f.slice(2).flatMap((v, i) => [f[0], f[i + 1], v]))
      const bone = new Uint8Array(count * 4), weight = new Uint8Array(count * 4), tex = new Float64Array(count * 2)
      const colours = Object.fromEntries(Object.entries({ ...PALETTE, ...recipe.palette }).map(([k, v]) => [k, rgb(v)])), paint = []
      const tailAt = cat.parts.findIndex((p) => p[0] === 'tail'), earAt = cat.parts.findIndex((p) => p[0] === 'earL')
      for (let v = 0; v < count; v++) {
        paint.push(...(v < soft ? colours.fur : colours.claws))
        if (v >= soft) { bone.set([stiff[v - soft], 0, 1, 2], v * 4); weight[v * 4] = 255; tex[v * 2 + 1] = claw[v - soft] / 4; continue }
        const p = pos.slice(v * 3, v * 3 + 3), dist = cat.parts.map(([, f]) => f(...p)), least = min(...dist)
        let share = dist.map((d) => Math.exp((least - d) / 0.018))
        const sum = share.reduce((a, b) => a + b)
        share = share.map((s) => s / sum)
        tex[v * 2] = share[tailAt] - share[earAt] - share[earAt + 1]
        const total = new Map()
        cat.parts.forEach(([name], i) => { for (const [b, w] of bonesAt(name, cat, ...p)) { const n = BONES.indexOf(b); total.set(n, (total.get(n) || 0) + share[i] * w) } })
        const top = [...total].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 4).map(([b, w]) => [b, w < 0.005 ? 0 : w]), all = top.reduce((s, t) => s + t[1], 0)
        let rest = 255
        top.forEach(([b, w], i) => { bone[v * 4 + i] = b; weight[v * 4 + i] = Math.round(w / all * 255); rest -= weight[v * 4 + i] })
        weight[v * 4] += rest
      }
      const look = Object.fromEntries(Object.entries({ ...LOOK, ...recipe.look }).filter(([, v]) => v !== null)) // null takes a thing away
      for (const k of ['iris', 'nose']) if (k in look) look[k] = rgb(look[k])
      if (look.inner) look.inner = { ...look.inner, colour: rgb(look.inner.colour) }
      if (Array.isArray(look.patches)) look.patches = look.patches.map((p) => ({ ...p, colour: rgb(p.colour) }))
      for (const k of ['mark', 'fur', 'tongue']) look[k] = colours[k]

      const joints = {}, { ears, tail } = shape, same = (a, b) => JSON.stringify(a) === JSON.stringify(b) // those that are not where Kimera has them
      if (!same(ears.points, SHAPE.ears.points)) for (const [side, s] of [['L', 1], ['R', -1]]) {
        const [x, y, z] = ears.points[0], mid = cat.earPts[6]
        joints[`ear${side}`] = [s * x, y, z]
        joints[`ear${side}2`] = [s * mid[0], mid[1], mid[2]].map((v) => +v.toFixed(4))
      }
      if (!same(tail.points.slice(0, 7), SHAPE.tail.points.slice(0, 7))) for (let i = 1; i < 7; i++) joints[`tail${i + 1}`] = [0, ...tail.points[i - 1]]
      return {
        format: 'cursor-sprite/1', name: recipe.name, title: recipe.title || recipe.name, author: recipe.author || 'Not stated', license: recipe.license || 'Not stated',
        ...(Object.keys(joints).length && { joints }), ...(recipe.style && { style: recipe.style }), ...(recipe.effects && { effects: recipe.effects }), ink: colours.ink, look, count,
        pos: shorts(pos, 8192), nor: shorts(normals(pos, tris), 32767), tex: shorts(tex, 32767), paint: shorts(paint, 4096),
        bone: base64(bone), weight: base64(weight), tris: base64(Uint16Array.from(tris)),
      }
    }
    const isRecipe = (v) => isObject(v) && !('format' in v) && !('pos' in v) && ['palette', 'shape', 'look'].some((k) => k in v)
    return { isRecipe, wrong, model }
  })()
