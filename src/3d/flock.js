  // ----------------------------------------------------------------- flock
  // Several cats after one pointer. Each has a spot of its own near it: spots crowd in on the pointer
  // and keep their distance from one another. On the way there a cat looks ahead, as people on a
  // pavement do: it bends its course early when it would run into another, each doing half of the
  // dodging (reciprocal velocity obstacles, sampled). Lengths in floor units.

  const ROOM = 1.35 // between two spots side by side
  const DEEP = 0.62 // seen from above depth looks shorter, so one behind the other they stand further apart
  const BODY = 0.95 // closer than this and two cats are in each other's way
  const CLEAR = 0.62 // from the pointer to the middle of a cat that stands beside it
  const LOW = 2.9 // far enough in front of the pointer to be all below it
  const AHEAD = 0.9 // seconds they look ahead
  const TURNS = [0, 0.22, -0.22, 0.45, -0.45, 0.75, -0.75, 1.1, -1.1, 1.5, -1.5, 2, -2]

  class Flock {
    constructor(reach) {
      this.reach = reach
      this.members = []
      this.leader = null
      this.trail = [] // where the pointer has been: [seconds, x, z]
      this.clock = 0
      this.count = 0 // cats so far, so that each one differs
    }

    /** `reach`: from its middle to the spot its paw pats, which differs between models; `boss`: the one it comes along with, as number k. Such a one never leads. */
    add(cat, reach = this.reach, boss = null, k = 0) {
      const n = this.count++, minor = !!boss, luck = (s) => { const v = Math.sin((n + 1) * s) * 43758.5; return v - Math.floor(v) }
      const a = n * 2.399963 // the golden angle spreads any number of them
      const m = { cat, reach, boss, minor, late: n ? 0.04 + 0.2 * luck(12.9) : 0, room: ROOM * (minor ? 0.8 : 1) * (0.92 + 0.22 * luck(78.2)), ox: Math.cos(a) * 1.5, oz: Math.sin(a) * 1.5, bend: 0, there: false, aim: null, locked: false }
      if (boss) m.beside = [(k % 2 ? 1 : -1) * (0.88 + 0.45 * (k >> 1)), -0.45 * (1 + (k >> 1))] // to either side of it and a little behind, as the viewer sees it
      this.members.push(m)
      if (!this.leader || (this.leader.minor && !minor)) this.leader = m
      return m
    }
    remove(m) {
      this.members = this.members.filter((o) => o !== m)
      if (this.leader === m) this.leader = this.majors()[0] || null
    }

    /** Those that may lead: the small ones only when they are by themselves. */
    majors() {
      const some = this.members.filter((m) => !m.minor)
      return some.length ? some : this.members
    }

    /** Where the pointer was some time ago. */
    past(late) {
      const t = this.clock - late, T = this.trail
      for (let i = T.length - 1; i > 0; i--) {
        const [a, b] = [T[i - 1], T[i]]
        if (a[0] <= t) { const u = clamp((t - a[0]) / Math.max(b[0] - a[0], 1e-6), 0, 1); return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u] }
      }
      return [T[0][1], T[0][2]]
    }

    /** x, z: the pointer; w, h: the size of the floor. Sets the `aim` of each member. */
    update(dt, x, z, w, h) {
      this.clock += dt
      const T = this.trail[this.trail.length - 1]
      this.quiet = T && T[1] === x && T[2] === z ? (this.quiet || 0) + dt : 0 // how long the pointer has rested
      this.trail.push([this.clock, x, z])
      while (this.trail.length > 2 && this.trail[1][0] < this.clock - 0.4) this.trail.shift()
      this.lead(x, z)
      this.spread(dt, x, z, w, h)
      for (const m of this.members) this.steer(m, dt, x, z)
      this.jostle(dt)
    }

    /**
     * At a run there is not always time to dodge, so bodies that meet shoulder each other aside. Only the
     * body is moved: the paws stay planted and catch up with the next step. Cats at rest are left alone.
     */
    jostle(dt) {
      const M = this.members, busy = (m) => (m.locked ? 0 : m.cat.air || Math.abs(m.cat.speed) > 0.4 ? 1 : 0)
      for (const m of M) m.jx = m.jz = 0
      for (let i = 0; i < M.length; i++) {
        for (let j = 0; j < i; j++) {
          const a = M[i], b = M[j], wa = busy(a), wb = busy(b)
          if (!wa && !wb) continue
          let dx = a.cat.x - b.cat.x, dz = a.cat.z - b.cat.z, d = Math.hypot(dx, dz)
          if (d >= BODY) continue
          if (d < 0.05) { const t = i * 2.4 + j; dx = Math.cos(t); dz = Math.sin(t); d = 1 }
          const k = (Math.min(BODY - Math.min(d, BODY), 0.6) * 14) / d / (wa + wb)
          a.jx += dx * k * wa
          a.jz += dz * k * wa
          b.jx -= dx * k * wb
          b.jz -= dz * k * wb
        }
      }
      for (const m of M) {
        const v = Math.hypot(m.jx, m.jz), k = v > 7 ? 7 / v : 1
        m.sx = (m.sx || 0) + (m.jx * k - (m.sx || 0)) * (1 - Math.exp(-20 * dt)) // no jerks
        m.sz = (m.sz || 0) + (m.jz * k - (m.sz || 0)) * (1 - Math.exp(-20 * dt))
        if (!busy(m)) { m.sx = m.sz = 0; continue }
        m.cat.x += m.sx * dt
        m.cat.z += m.sz * dt
      }
    }

    /** The nearest one has the pointer to itself. It keeps it until another is clearly nearer. */
    lead(x, z) {
      const far = (m) => Math.hypot(m.cat.x - x, m.cat.z - z)
      if (!this.leader || this.leader.locked) return
      const best = this.majors().reduce((a, b) => (far(b) < far(a) ? b : a))
      if (far(best) < far(this.leader) - 0.9) this.leader = best
    }

    /** Let the spots find their places. They are kept as offsets, so they travel with the pointer. */
    spread(dt, x, z, w, h) {
      const L = this.leader, others = this.members.filter((m) => m !== L)
      const ld = Math.max(Math.hypot(L.cat.x - x, L.cat.z - z), 0.01), near = Math.min(ld, L.reach)
      L.ox = ((L.cat.x - x) / ld) * near
      L.oz = ((L.cat.z - z) / ld) * near
      // With the pointer at rest, whoever has arrived has found its place: no shuffling about after that.
      const strayed = ({ boss, beside, cat }) => !!boss && Math.hypot(x + boss.ox + beside[0] - cat.x, z + boss.oz + beside[1] - cat.z) > 0.6
      const kept = new Set(this.quiet > 0.3 ? others.filter((m) => m.there && !m.cat.air && !strayed(m)) : [])
      for (const m of kept) { m.ox = m.cat.x - x; m.oz = m.cat.z - z }
      const inner = this.reach + 0.45 // nobody but the leader sits right at the pointer
      for (const m of others) {
        if (kept.has(m)) continue
        if (m.boss) { // its place goes by that of its boss
          const ease = 1 - Math.exp(-8 * dt)
          m.ox += (m.boss.ox + m.beside[0] - m.ox) * ease
          m.oz += (m.boss.oz + m.beside[1] - m.oz) * ease
          continue
        }
        const d = Math.max(Math.hypot(m.ox, m.oz), 0.01)
        // Whoever has a long way to go takes a spot on the side it comes from, so that paths do not cross.
        const cx = m.cat.x - x, cz = m.cat.z - z, c = Math.max(Math.hypot(cx, cz), 0.01)
        const turn = (1 - Math.exp(-5 * dt)) * smooth(d + 0.8, d + 3, c)
        m.ox += ((cx / c) * d - m.ox) * turn
        m.oz += ((cz / c) * d - m.oz) * turn
        const pull = Math.min(1.2 * dt, Math.max(0, d - inner)) / d
        m.ox -= m.ox * pull
        m.oz -= m.oz * pull
      }
      for (let n = 0; n < 6; n++) {
        for (let i = 0; i < others.length; i++) {
          const a = others[i], fixed = kept.has(a)
          for (let j = i + 1; j < others.length; j++) {
            const b = others[j], other = kept.has(b)
            if (!fixed || !other) this.part(a, b, fixed ? 1 : other ? 0 : 0.5)
          }
          if (fixed) continue
          this.part(a, L, 0)
          const d = Math.hypot(a.ox, a.oz), least = a.boss ? 0.55 : inner
          if (d < least) { const k = d > 0.01 ? least / d : 0; if (k) { a.ox *= k; a.oz *= k } else a.ox = least }
          a.ox = clamp(a.ox, Math.min(0.6, w / 2) - x, Math.max(w - 0.6, w / 2) - x) // inside the window
          a.oz = clamp(a.oz, Math.min(1.5, h / 2) - z, Math.max(h - 0.2, h / 2) - z)
          if (a.oz > -0.2 && a.oz < LOW && Math.abs(a.ox) < CLEAR) { // not in front of the pointer: beside it, or all of it below
            if (a.oz > LOW * 0.6 && z + LOW < h - 0.2) a.oz = LOW
            else a.ox = a.ox < 0 ? -CLEAR : CLEAR
          }
        }
      }
    }
    /** Push two spots apart if they are too near; `share` is how much of it b takes. */
    part(a, b, share) {
      const room = a.boss === b || b.boss === a ? 0.85 : (a.room + b.room) / 2
      let dx = a.ox - b.ox, dz = (a.oz - b.oz) * DEEP, d = Math.hypot(dx, dz)
      if (d >= room) return
      if (d < 0.01) { dx = 0.01 * (a.room - b.room || 1); dz = 0.01; d = Math.hypot(dx, dz) }
      const k = ((room - d) / d) * 0.9
      a.ox += dx * k * (1 - share)
      a.oz += (dz / DEEP) * k * (1 - share)
      b.ox -= dx * k * share
      b.oz -= (dz / DEEP) * k * share
    }

    /**
     * What a cat takes for the pointer: a point just past its spot, so that it comes to a stop on the
     * spot itself, turned a little aside while something is in the way. Null: the pointer itself.
     */
    steer(m, dt, x, z) {
      const { cat } = m, first = m === this.leader
      const [px, pz] = first ? [x, z] : this.past(m.late)
      let gx = px + m.ox - cat.x, gz = pz + m.oz - cat.z
      if (first) { gx = (m.goal?.x ?? x) - cat.x; gz = (m.goal?.z ?? z) - cat.z }
      const gap = Math.max(0, Math.hypot(gx, gz) - (first && !m.goal ? m.reach : 0))
      if (!first) {
        // Near enough is there, and then it stays put until its spot has moved well away.
        m.there = gap < (m.there ? 0.5 : 0.14)
        if (m.there) {
          const to = Math.atan2(z - cat.z, x - cat.x)
          m.bend = 0
          m.aim = { x: cat.x + Math.cos(to) * m.reach, z: cat.z + Math.sin(to) * m.reach }
          return
        }
      }
      const way = Math.atan2(gz, gx), speed = Math.max(Math.abs(cat.speed), 1.6)
      const look = Math.min(AHEAD, (gap + 0.2) / speed)
      const mvx = Math.cos(cat.heading) * cat.speed, mvz = Math.sin(cat.heading) * cat.speed
      let best = 0, least = Infinity, clear = 1
      if (gap > 0.3) {
        for (const a of TURNS) {
          const vx = Math.cos(way + a) * speed, vz = Math.sin(way + a) * speed
          let soon = look
          for (const o of this.members) {
            if (o === m || o.cat.air) continue
            const dx = o.cat.x - cat.x, dz = o.cat.z - cat.z
            if (Math.abs(dx) + Math.abs(dz) > 14) continue
            const walks = Math.abs(o.cat.speed) > 0.3
            const ovx = Math.cos(o.cat.heading) * o.cat.speed, ovz = Math.sin(o.cat.heading) * o.cat.speed
            // One that sits still does not dodge, so all of it is left to this one.
            const rx = walks ? 2 * vx - mvx - ovx : vx, rz = walks ? 2 * vz - mvz - ovz : vz
            soon = Math.min(soon, meets(dx, dz, rx, rz, BODY))
          }
          const cost = Math.abs(a) + 3 * (1 - soon / look) + 0.3 * Math.abs(a - m.bend)
          if (cost < least) { least = cost; best = a; clear = soon / look }
        }
      }
      m.bend += (best - m.bend) * (1 - Math.exp(-12 * dt))
      if (first && Math.abs(m.bend) < 0.05) { m.aim = null; return }
      // With no way through it holds back rather than push.
      const go = way + m.bend, far = m.reach + gap * (0.35 + 0.65 * clear)
      m.aim = { x: cat.x + Math.cos(go) * far, z: cat.z + Math.sin(go) * far }
    }
  }

  /** Seconds until something dx, dz away comes within r at this relative speed; infinite if it never does. */
  function meets(dx, dz, vx, vz, r) {
    const c = dx * dx + dz * dz - r * r, b = dx * vx + dz * vz
    if (c < 0) return b > 0 ? 0 : Infinity // too near already: any way out is a good way
    const a = vx * vx + vz * vz, disc = b * b - a * c
    if (b <= 0 || disc <= 0) return Infinity
    return (b - Math.sqrt(disc)) / a
  }

