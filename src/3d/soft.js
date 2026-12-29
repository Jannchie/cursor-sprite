  // ------------------------------------------------------------------- soft
  // Parts that hang loose: ears, tails, the ends of a scarf. A model lists them as chains in `rig.soft`.
  // The pose says where each piece should be; its far end follows on a spring through the room, so it is
  // left behind when the body sets off, swings past when it stops, and flies out in a turn.

  const SOFT = (RIG.soft || []).map(({ bones, tip, pace = 13, wobble = 0.35, air = 0.3, most = 45 }) => {
    const ends = bones.map((b, i) => through(BIND, b * 12, i + 1 < bones.length ? spot(HOME_WORLD, bones[i + 1]) : tip))
    return { bones, ends, pace, wobble, air, most: (most * Math.PI) / 180 }
  })

  class Soft {
    constructor() {
      this.world = new Float32Array(LENGTH)
      this.state = SOFT.map((c) => c.bones.map(() => null))
    }

    /** Let the loose parts of `pose` swing, for a body at (x, z) that faces `heading`. */
    sway(pose, x, z, heading, dt) {
      if (!SOFT.length || !dt) return
      const W = compose(this.world, pose), c = Math.cos(heading), s = Math.sin(heading)
      const out = (p) => { const f = DATA.pivot - p[1], r = -p[0]; return [x + f * c - r * s, z + f * s + r * c, p[2]] } // from the model to the room
      const back = (d) => [d[0] * s - d[1] * c, -(d[0] * c + d[1] * s), d[2]] // a direction, the other way
      const steps = Math.ceil(dt / 0.008), h = dt / steps
      SOFT.forEach((chain, n) => chain.bones.forEach((b, i) => {
        const o = b * 12, p = DATA.parents[b]
        if (i) mul(W, o, W, p * 12, pose, o) // what it hangs on has moved
        const root = out([W[o + 3], W[o + 7], W[o + 11]]), goal = out(through(W, o, chain.ends[i]))
        const long = apart(root, goal)
        let q = this.state[n][i]
        if (!q || apart(q.goal, goal) > 1.5) q = this.state[n][i] = { at: goal, v: [0, 0, 0], goal }
        const { pace, wobble } = chain, flow = goal.map((v, k) => (v - q.goal[k]) / dt)
        for (let j = 1; j <= steps; j++) for (let k = 0; k < 3; k++) {
          const want = q.goal[k] + (flow[k] * dt * j) / steps
          q.v[k] += ((want - q.at[k]) * pace * pace - 2 * wobble * pace * (q.v[k] - flow[k] * (1 - chain.air))) * h
          q.at[k] += q.v[k] * h
        }
        q.at[2] = Math.max(q.at[2], Math.min(goal[2], 0.04)) // not through the floor
        const line = (to) => { const d = to.map((v, k) => v - root[k]), m = Math.hypot(...d) || 1; return d.map((v) => v / m) }
        const from = line(goal)
        let to = line(q.at)
        const cos = clamp(from[0] * to[0] + from[1] * to[1] + from[2] * to[2], -1, 1), angle = Math.acos(cos)
        if (angle > chain.most) { // as far as it bends
          const k = Math.sin(chain.most) / Math.max(Math.sin(angle), 1e-4), a = Math.cos(chain.most) - cos * k
          to = line(root.map((v, j) => v + from[j] * a + to[j] * k))
        }
        q.at = root.map((v, k) => v + to[k] * long)
        const pull = q.v[0] * to[0] + q.v[1] * to[1] + q.v[2] * to[2] - (flow[0] * to[0] + flow[1] * to[1] + flow[2] * to[2])
        for (let k = 0; k < 3; k++) q.v[k] -= pull * to[k] // it neither stretches nor shrinks
        q.goal = goal
        const [a, e] = [back(from), back(to)]
        for (let j = 0; j < 3; j++) {
          const v = tilt(a, e, [W[o + j], W[o + 4 + j], W[o + 8 + j]])
          for (let k = 0; k < 3; k++) W[o + k * 4 + j] = v[k]
        }
        invert(INV, W, p * 12)
        mul(pose, o, INV, 0, W, o)
      }))
    }
  }
