  // ------------------------------------------------------------------ blend
  // No state change may show. When the source of the pose changes, the gap between what was
  // on screen and what is wanted is kept, with its speed, and melts away like a spring
  // coming to rest. The new motion plays underneath from its first frame.

  class Blend {
    constructor() {
      this.shown = new Float32Array(LENGTH) // what was last on screen
      this.before = new Float32Array(LENGTH)
      this.gap = new Float32Array(BONES * 9) // turn, shift and size, three numbers each
      this.rate = new Float32Array(BONES * 9)
      this.pace = 12
      this.dt = 1 / 60
      this.pending = new Uint8Array(BONES)
      this.fresh = true
    }

    /** The next pose comes from somewhere else; take about `seconds` to get there. */
    cut(seconds) {
      this.pace = 5.2 / seconds
      if (!this.fresh) this.pending.fill(1)
    }

    /** Move `pose` from the wanted pose to the one to show, for the bones where `which` is `part`. */
    apply(pose, dt, which, part) {
      const { gap, rate, pace } = this
      const fall = Math.exp(-pace * dt)
      for (let b = 0; b < BONES; b++) {
        if (which && which[b] !== part) continue
        const o = b * 12, g = b * 9
        if (this.pending[b]) {
          this.pending[b] = 0
          read(A, this.shown, o)
          read(B, this.before, o)
          read(C, pose, o)
          between(T, C, A) // from wanted to shown
          between(U, B, A) // how the shown pose was moving
          const k = 1 / Math.max(this.dt, 1 / 240)
          for (let i = 0; i < 9; i++) {
            gap[g + i] = T[i]
            rate[g + i] = clamp(U[i] * k, -14, 14) * 0.8
          }
        }
        let live = false
        for (let i = 0; i < 9; i++) if (Math.abs(gap[g + i]) > 1e-5 || Math.abs(rate[g + i]) > 1e-4) { live = true; break }
        if (!live) continue
        for (let i = 0; i < 9; i++) { // critically damped, solved exactly
          const x = gap[g + i], v = rate[g + i], m = (v + pace * x) * dt
          gap[g + i] = (x + m) * fall
          rate[g + i] = (v - pace * m) * fall
        }
        read(C, pose, o)
        const [x, y, z] = [gap[g], gap[g + 1], gap[g + 2]]
        const angle = Math.hypot(x, y, z), s = angle < 1e-6 ? 0.5 : Math.sin(angle / 2) / angle
        times(Q, x * s, y * s, z * s, Math.cos(angle / 2), C)
        for (let i = 0; i < 4; i++) C[i] = Q[i]
        for (let i = 0; i < 6; i++) C[4 + i] += gap[g + 3 + i]
        write(pose, o, C)
      }
    }

    /** Remember what went on screen. */
    keep(pose, dt) {
      this.before.set(this.fresh ? pose : this.shown)
      this.shown.set(pose)
      this.dt = dt || this.dt
      this.fresh = false
    }
  }

  /** Move `pose` a share `k` of the way to `other`, bone by bone. */
  function toward(pose, other, k) {
    for (let b = 0; b < BONES; b++) {
      const o = b * 12
      read(A, pose, o)
      read(B, other, o)
      between(T, A, B)
      const angle = Math.hypot(T[0], T[1], T[2]), s = angle < 1e-6 ? k / 2 : Math.sin((angle * k) / 2) / angle
      times(Q, T[0] * s, T[1] * s, T[2] * s, Math.cos((angle * k) / 2), A)
      for (let i = 0; i < 4; i++) A[i] = Q[i]
      for (let i = 0; i < 6; i++) A[4 + i] += T[3 + i] * k
      write(pose, o, A)
    }
  }

  // A bone as [turn x y z w, shift x y z, size x y z]
  const A = new Float32Array(10), B = new Float32Array(10), C = new Float32Array(10), Q = new Float32Array(4), T = new Float32Array(9), U = new Float32Array(9)

  function read(out, m, o) {
    const s = [0, 1, 2].map((c) => Math.hypot(m[o + c], m[o + 4 + c], m[o + 8 + c]))
    const r = (i, c) => m[o + i * 4 + c] / s[c]
    const t = r(0, 0) + r(1, 1) + r(2, 2)
    let x, y, z, w
    if (t > 0) { const k = Math.sqrt(t + 1) * 2; w = k / 4; x = (r(2, 1) - r(1, 2)) / k; y = (r(0, 2) - r(2, 0)) / k; z = (r(1, 0) - r(0, 1)) / k }
    else if (r(0, 0) > r(1, 1) && r(0, 0) > r(2, 2)) { const k = Math.sqrt(1 + r(0, 0) - r(1, 1) - r(2, 2)) * 2; w = (r(2, 1) - r(1, 2)) / k; x = k / 4; y = (r(0, 1) + r(1, 0)) / k; z = (r(0, 2) + r(2, 0)) / k }
    else if (r(1, 1) > r(2, 2)) { const k = Math.sqrt(1 + r(1, 1) - r(0, 0) - r(2, 2)) * 2; w = (r(0, 2) - r(2, 0)) / k; x = (r(0, 1) + r(1, 0)) / k; y = k / 4; z = (r(1, 2) + r(2, 1)) / k }
    else { const k = Math.sqrt(1 + r(2, 2) - r(0, 0) - r(1, 1)) * 2; w = (r(1, 0) - r(0, 1)) / k; x = (r(0, 2) + r(2, 0)) / k; y = (r(1, 2) + r(2, 1)) / k; z = k / 4 }
    out[0] = x; out[1] = y; out[2] = z; out[3] = w
    for (let i = 0; i < 3; i++) { out[4 + i] = m[o + i * 4 + 3]; out[7 + i] = s[i] }
  }

  function write(m, o, q) {
    const n = 1 / Math.hypot(q[0], q[1], q[2], q[3])
    const [x, y, z, w] = [q[0] * n, q[1] * n, q[2] * n, q[3] * n]
    const r = [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]
    for (let i = 0; i < 3; i++) {
      for (let c = 0; c < 3; c++) m[o + i * 4 + c] = r[i * 3 + c] * q[7 + c]
      m[o + i * 4 + 3] = q[4 + i]
    }
  }

  /** out = (x y z w) * q */
  function times(out, x, y, z, w, q) {
    out[0] = w * q[0] + x * q[3] + y * q[2] - z * q[1]
    out[1] = w * q[1] - x * q[2] + y * q[3] + z * q[0]
    out[2] = w * q[2] + x * q[1] - y * q[0] + z * q[3]
    out[3] = w * q[3] - x * q[0] - y * q[1] - z * q[2]
  }

  /** What takes bone `a` to bone `b`, the short way round. */
  function between(out, a, b) {
    times(Q, b[0], b[1], b[2], b[3], [-a[0], -a[1], -a[2], a[3]])
    const flip = Q[3] < 0 ? -1 : 1
    const v = Math.hypot(Q[0], Q[1], Q[2]), k = v < 1e-7 ? 2 : (2 * Math.atan2(v, Math.abs(Q[3]))) / v
    for (let i = 0; i < 3; i++) out[i] = Q[i] * flip * k
    for (let i = 0; i < 6; i++) out[3 + i] = b[4 + i] - a[4 + i]
  }
