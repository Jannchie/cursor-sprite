  // ------------------------------------------------------------------ apart
  // Keeps arms from passing through one another and through the body. A model with thick or many arms gives
  // the room each takes in `rig.solid`, as a rod with round ends. Whatever move or mixture of moves is shown,
  // rods that overlap are turned away from each other about their shoulders, last thing before drawing.
  // An arm starts from how far it was turned the frame before, so that it stays on the side it went to.

  const ROD = (r) => ({ ...r, ends: [r.from, r.to].map((p) => through(BIND, r.bone * 12, p)) })
  const FREE = (RIG.solid?.arms || []).map((r) => ({ ...ROD(r), under: DATA.parents.map((p, i) => { while (i >= 0 && i !== r.shoulder) i = DATA.parents[i]; return i === r.shoulder }) }))
  const FIXED = (RIG.solid?.body || []).map(ROD)

  /** Where two lines, each from its first point to its second, come closest: how far along each. */
  function closest([a, b], [c, d]) {
    const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], less = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]]
    const u = less(b, a), v = less(d, c), w = less(a, c)
    const uu = dot(u, u) + 1e-9, vv = dot(v, v) + 1e-9, uv = dot(u, v), uw = dot(u, w), vw = dot(v, w), k = uu * vv - uv * uv
    let s = k > 1e-7 ? clamp((uv * vw - vv * uw) / k, 0, 1) : 0.5
    const t = clamp((uv * s + vw) / vv, 0, 1)
    s = clamp((uv * t - uw) / uu, 0, 1)
    return [s, t]
  }

  class Apart {
    constructor() {
      this.world = new Float32Array(LENGTH)
      this.asked = new Float32Array(LENGTH)
      this.lowest = new Float32Array(LENGTH) // where the move itself has the arms, which may be on the floor
      this.turns = FREE.map(() => [0, 0, 0]) // of each arm at its shoulder: an axis, as long as the angle
    }

    apply(pose, dt) {
      if (!FREE.length) return
      this.asked.set(pose)
      compose(this.lowest, pose)
      const fall = Math.exp(-6 * dt), ease = dt ? 1 - Math.exp(-120 * dt) : 1
      FREE.forEach(({ shoulder }, n) => turnBy(pose, shoulder * 12, this.turns[n].map((v) => v * fall)))
      this.solve(pose, FREE.map((r) => r.ends.map((p) => Math.min(through(this.lowest, r.bone * 12, p)[2], 0.7 * r.radius))))
      FREE.forEach(({ shoulder }, n) => {
        const o = shoulder * 12
        read(A, this.asked, o)
        read(B, pose, o)
        between(T, A, B)
        this.turns[n] = this.turns[n].map((v, i) => v + (T[i] - v) * ease)
        for (let i = 0; i < 12; i++) pose[o + i] = this.asked[o + i]
        turnBy(pose, o, this.turns[n])
      })
    }

    solve(pose, floor) {
      const W = compose(this.world, pose), chest = RIG.chest * 12
      const place = (r) => r.ends.map((p) => through(W, r.bone * 12, p))
      const point = ([a, b], s) => a.map((v, i) => v + (b[i] - v) * s)
      const body = FIXED.map(place), arms = FREE.map(place)
      let moved = false
      /** Move the point `at` of an arm by `by`, turning all of the arm about its shoulder. */
      const push = (n, at, by) => {
        const { shoulder, under } = FREE[n], o = shoulder * 12, hub = [W[o + 3], W[o + 7], W[o + 11]]
        const from = at.map((v, i) => v - hub[i]), to = from.map((v, i) => v + by[i])
        const [m, k] = [Math.hypot(...from), Math.hypot(...to)]
        if (m < 0.05 || k < 0.05) return
        const [f, t] = [from.map((v) => v / m), to.map((v) => v / k)]
        for (let b = 0; b < BONES; b++) {
          if (!under[b]) continue
          for (let j = 0; j < 4; j++) {
            const v = tilt(f, t, [0, 1, 2].map((i) => W[b * 12 + i * 4 + j] - (j === 3 ? hub[i] : 0)))
            for (let i = 0; i < 3; i++) W[b * 12 + i * 4 + j] = v[i] + (j === 3 ? hub[i] : 0)
          }
        }
        arms[n] = place(FREE[n])
        moved = true
      }
      const solve = (n, other, room, way, share) => {
        const [s, t] = closest(arms[n], other), p = point(arms[n], s), q = point(other, t)
        const d = p.map((v, i) => v - q[i]), gap = Math.hypot(...d)
        if (gap >= room) return null
        // Deep inside, the direction it goes by itself says little; then it goes the way that arm belongs.
        const n3 = d.map((v, i) => v + way[i] * 0.45 * (room - gap)), m = Math.hypot(...n3) || 1
        return { p, q, by: n3.map((v) => (v / m) * (room - gap) * share) }
      }
      const belongs = (n) => [0, 1, 2].map((i) => [0, 1, 2].reduce((sum, j) => sum + W[chest + i * 4 + j] * FREE[n].way[j], 0))
      const ways = FREE.map((_, n) => belongs(n))
      for (let round = 0; round < 14; round++) {
        let clear = true
        for (let n = 0; n < FREE.length; n++) {
          FIXED.forEach((r, i) => { const hit = solve(n, body[i], FREE[n].radius + r.radius, ways[n], 0.8); if (hit) { push(n, hit.p, hit.by); clear = false } })
          for (let k = n + 1; k < FREE.length; k++) {
            const hit = solve(n, arms[k], FREE[n].radius + FREE[k].radius, ways[n].map((v, i) => v - ways[k][i]), 0.5)
            if (hit) { push(n, hit.p, hit.by); push(k, hit.q, hit.by.map((v) => -v)); clear = false }
          }
        }
        FREE.forEach((_, n) => [0, 1].forEach((i) => { // not through the floor
          const under = floor[n][i] - arms[n][i][2]
          if (under > 0.002) { push(n, arms[n][i], [0, 0, under]); clear = false }
        }))
        if (clear) break
      }
      if (!moved) return
      for (const { shoulder } of FREE) { const p = DATA.parents[shoulder] * 12; invert(INV, W, p); mul(pose, shoulder * 12, INV, 0, W, shoulder * 12) }
    }
  }

  /** Turn the bone at `o` about its own joint, in the frame it hangs in. */
  function turnBy(m, o, [x, y, z]) {
    const angle = Math.hypot(x, y, z), k = angle < 1e-6 ? 0.5 : Math.sin(angle / 2) / angle
    read(C, m, o)
    times(Q, x * k, y * k, z * k, Math.cos(angle / 2), C)
    for (let i = 0; i < 4; i++) C[i] = Q[i]
    write(m, o, C)
  }
