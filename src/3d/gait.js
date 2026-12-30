  // ------------------------------------------------------------------- gait
  // Walking, worked out live. The body is a weight that can only speed up, brake and turn
  // so fast. Each paw picks a spot on the floor and stays there until it is lifted again.
  // Everything soft - spine, head, tail, ears - trails behind on springs.
  // Lengths are floor units, angles radians, times seconds.

  const { rig: RIG } = DATA
  const bonesOf = (joint) => [joint].flat() // several tails or arms side by side move as one
  const TOP = 22 // top speed
  const PUSH = 44, BRAKE = 60, GRIP = 90 // hardest speeding up, braking and cornering
  const FLIGHT = 30 // the longest leaps are faster still
  const JERK = 900 // how fast the push itself can change
  const HEFT = 0.42 * STYLE.lean // how much of all that shows in the body: it leans, it does not topple
  // A model with a clip for walking brings its own gait, and whatever limbs it has are moved by that alone.
  const PLAYS = !!CLIPS.walk
  const LEGS = PLAYS ? [] : ['HL', 'HR', 'FL', 'FR'].filter((n) => RIG.legs?.[n])
  // On two legs it waddles, one foot after the other, and once that is too slow it goes down on its belly and slides.
  const BIPED = LEGS.length === 2
  // Some just run instead, and some go down on their hands for it.
  const SLIDES = BIPED && (RIG.dash ?? 'slide') === 'slide', FOURS = BIPED && RIG.dash === 'fours', SWEEP = +(BIPED && RIG.dash === 'run' && RIG.arms.L.length < 3) // with arms that have no hands it runs leaning back, belly first, and throws them up
  // Then its hands step on the floor like feet: one for each arm, left and right, and more if it has several pairs.
  const HANDS = FOURS ? Object.fromEntries(['L', 'R'].flatMap((s) => bonesOf(RIG.arms[s][0]).map((_, k) => [`A${s}${k}`, RIG.arms[s].map((joint) => bonesOf(joint)[k])]))) : {}
  const FEET = [...LEGS, ...Object.keys(HANDS)]
  // Without any it hops: the whole body is one foot, which stays where it came down until it is thrown again.
  const HOPS = !LEGS.length && !PLAYS
  const CARRY = PLAYS ? 'played' : BIPED ? 'upright' : HOPS ? 'wobble' : 'prowl' // which of the Walker's methods moves the body

  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
  const lerp = (a, b, t) => a + (b - a) * t

  // How it steps: strides per second, standing and gained with speed; the longest reach of a leg; the share of a stride a
  // foot is down; how late the right hind foot follows the left; and how near to the hip a foot has no direction to fold in.
  const STRIDE = FOURS
    ? { beat: [1.5, 1.05], reach: 0.44, duty: (trot, run) => lerp(lerp(0.62, 0.5, trot), 0.27, run), late: (run) => lerp(0.5, 0.13, run), close: 0.06 }
    : BIPED
    ? { beat: [1.6, 1.3], reach: 0.32, duty: (trot) => lerp(0.62, 0.5, trot), late: () => 0.5, close: 0.06 }
    : { beat: [1.25, 1.05], reach: 0.42, duty: (trot, run) => lerp(lerp(0.66, 0.46, trot), 0.23, run), late: (run) => lerp(0.5, 0.11, run), close: 0.22 }

  /** A damped spring; `wobble` below 1 lets it swing past and settle. */
  class Spring {
    constructor(pace, wobble) { this.pace = pace; this.wobble = wobble; this.x = 0; this.v = 0 }
    to(goal, dt) {
      const n = Math.ceil(dt / 0.008), h = dt / n
      for (let i = 0; i < n; i++) {
        this.v += ((goal - this.x) * this.pace * this.pace - 2 * this.wobble * this.pace * this.v) * h
        this.x += this.v * h
      }
      return this.x
    }
  }

  const HOME_WORLD = compose(new Float32Array(LENGTH), HOME)
  const spot = (m, b) => [m[b * 12 + 3], m[b * 12 + 7], m[b * 12 + 11]]
  const HIPS = spot(HOME_WORLD, RIG.hips)
  const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
  const PALM = 0.07 // height of the joint a hand turns about when it stands on the floor
  // How a biped on its hands leans forward about its hips, and lowers them: until its arms reach the floor with some length to spare.
  const STOOP = (() => {
    if (!FOURS) return { tip: 0, drop: 0 }
    const [up, low, foot] = Object.values(HANDS)[0].map((b) => spot(HOME_WORLD, b)), drop = 0.05
    return { tip: Math.acos(clamp((0.88 * (apart(up, low) + apart(low, foot)) + PALM + drop - HIPS[2]) / (up[2] - HIPS[2]), 0.05, 0.9)), drop }
  })()
  const LEG = Object.fromEntries(LEGS.map((n) => {
    const [up, low, foot] = RIG.legs[n]
    const ankle = spot(HOME_WORLD, foot)
    return [n, {
      up, low, foot, hind: n[0] === 'H',
      a: apart(spot(HOME_WORLD, up), spot(HOME_WORLD, low)), b: apart(spot(HOME_WORLD, low), ankle),
      ahead: DATA.pivot - ankle[1], aside: -ankle[0], floor: ankle[2], // where the paw rests, seen from the cat
    }]
  }))

  for (const n in HANDS) { // below where the shoulder is once it has bent down
    const [up, low, foot] = HANDS[n], shoulder = spot(HOME_WORLD, up), pair = +n[2]
    const f = HIPS[1] - shoulder[1], h = shoulder[2] - HIPS[2]
    LEG[n] = {
      up, low, foot, hind: false, hand: true, pair,
      a: apart(shoulder, spot(HOME_WORLD, low)), b: apart(spot(HOME_WORLD, low), spot(HOME_WORLD, foot)),
      ahead: DATA.pivot - HIPS[1] + f * Math.cos(STOOP.tip) + h * Math.sin(STOOP.tip) + 0.08 - 0.06 * pair, aside: -shoulder[0] - Math.sign(shoulder[0]) * (0.26 - 0.155 * pair), floor: PALM, // the first pair wide, the second between
    }
  }

  /** Rotate the 3x4 matrix at `o` about its own origin: roll about Y, then nod about X, then yaw about Z. */
  function spinAt(m, o, nod, roll, yaw) {
    const turn = (i, j, a) => {
      if (!a) return
      const c = Math.cos(a), s = Math.sin(a)
      for (let k = 0; k < 3; k++) {
        const p = m[o + i * 4 + k], q = m[o + j * 4 + k]
        m[o + i * 4 + k] = c * p - s * q
        m[o + j * 4 + k] = s * p + c * q
      }
    }
    turn(2, 0, roll)
    turn(1, 2, nod)
    turn(0, 1, yaw)
  }

  /** Turn `v` the way that takes direction `from` to `to` without any twist. */
  function tilt(from, to, v) {
    const x = from[1] * to[2] - from[2] * to[1], y = from[2] * to[0] - from[0] * to[2], z = from[0] * to[1] - from[1] * to[0]
    const c = from[0] * to[0] + from[1] * to[1] + from[2] * to[2], k = (x * v[0] + y * v[1] + z * v[2]) / (1 + Math.max(c, -0.995))
    return [c * v[0] + y * v[2] - z * v[1] + x * k, c * v[1] + z * v[0] - x * v[2] + y * k, c * v[2] + x * v[1] - y * v[0] + z * k]
  }

  function invert(out, m, o) {
    const [a, b, c, x, d, e, f, y, g, h, i, z] = m.subarray(o, o + 12)
    const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g
    const k = 1 / (a * A + b * B + c * C)
    const r = [A * k, (c * h - b * i) * k, (b * f - c * e) * k, B * k, (a * i - c * g) * k, (c * d - a * f) * k, C * k, (b * g - a * h) * k, (a * e - b * d) * k]
    for (let n = 0; n < 3; n++) {
      out[n * 4] = r[n * 3]; out[n * 4 + 1] = r[n * 3 + 1]; out[n * 4 + 2] = r[n * 3 + 2]
      out[n * 4 + 3] = -(r[n * 3] * x + r[n * 3 + 1] * y + r[n * 3 + 2] * z)
    }
  }

  const PRONE = { tip: 1.45, about: 0.42, drop: 0.09 } // how a sliding biped lies: tipped forward about a point of its middle, and lowered
  const MOODS = { crouch: 9, wag: 14, plane: 14, jaw: 18, chew: 14, tense: 8, rear: 10, lean: 11, shake: 20 }

  class Walker {
    constructor() {
      this.x = this.z = this.heading = this.speed = this.push = this.spinning = 0
      this.phase = 0
      this.moving = false
      this.first = 'HR'
      this.trot = this.run = 0
      this.ahead = new Spring(13, 0.42) // the body leaning over its paws
      this.aside = new Spring(13, 0.5)
      this.pitch = new Spring(12, 0.36)
      this.roll = new Spring(12, 0.45)
      this.height = new Spring(17, 0.45)
      this.look = new Spring(15, 0.8)
      this.bend = new Spring(11, 0.7)
      this.nod = new Spring(12, 0.45)
      this.ears = new Spring(20, 0.3)
      this.tail = RIG.tail.map((_, i) => ({ yaw: new Spring(15 - i * 1.3, 0.3), lift: new Spring(14 - i * 1.2, 0.34) }))
      this.paws = Object.fromEntries(FEET.map((n) => [n, { x: 0, z: 0, h: 0, yaw: 0, swing: -1, from: null, rest: 0, tip: 0 }]))
      this.world = new Float32Array(LENGTH)
      this.hop = { x: 0, z: 0, h: 0, up: false, t: 0, long: 0, high: 0 } // where a hopper is drawn, and how far it is with its hop
      this.jelly = new Spring(23, 0.26) // how much taller than usual it is
      this.slide = new Spring(11, 0.8) // 1 when a biped is down on its belly
      this.fours = new Spring(17, 0.85) // 1 when it runs on its hands as well
      this.onStep = this.onSkid = this.onLand = null
      // How the cat carries itself. Set `want`; each follows on its own spring.
      this.want = { crouch: 0, wag: 0, arch: 0, tense: 0, plane: 0, lean: 0, rear: 0, jaw: 0, chew: 0, chin: 0, sway: 0, tailUp: 0, shake: 0 }
      this.mood = Object.fromEntries(Object.keys(this.want).map((k) => [k, new Spring(MOODS[k] || 11, 0.75)]))
      this.long = new Spring(9, 0.6)
      this.clock = 0
      this.landed = 9 // seconds since it last came down
      this.arc = new Spring(22, 0.8) // nose up on the way up, down on the way down
      this.drift = false // whether sharp turns are taken as a skid
      this.air = null // { z, v } while off the ground
      this.whip = null // a sharp turn on planted forepaws
      this.grip = null // forepaws held somewhere: { FL: [x, z, h], FR: ... }
      this.place(0, 0, 0)
    }

    /** Put the cat down somewhere, standing still. */
    place(x, z, heading) {
      Object.assign(this, { x, z, heading, speed: 0, push: 0, spinning: 0, moving: false })
      Object.assign(this.hop, { x, z, h: 0, up: false, t: 0 })
      for (const n of FEET) {
        const [x, z] = this.under(n, this.x, this.z, this.heading, 1)
        Object.assign(this.paws[n], { x, z, h: 0, yaw: this.heading, swing: -1, rest: 0, tip: 0 })
      }
    }
    /** Take over from another move: the paws start from where they were drawn, and step from there. */
    adopt(x, z, heading, pose) {
      const W = compose(this.world, pose), c = Math.cos(heading), s = Math.sin(heading)
      this.place(x, z, heading)
      for (const n of LEGS) {
        const o = LEG[n].foot * 12, p = this.paws[n]
        const f = DATA.pivot - W[o + 7], r = -W[o + 3], h = Math.max(0, W[o + 11] - LEG[n].floor)
        const [hx, hz] = [x + f * c - r * s, z + f * s + r * c]
        const away = Math.hypot(hx - p.x, hz - p.z)
        Object.assign(p, { x: hx, z: hz, h })
        if (h > 0.015 || away > 0.2) this.lift(p)
      }
    }
    under(n, x, z, heading, width) {
      const { ahead, aside } = LEG[n]
      const c = Math.cos(heading), s = Math.sin(heading)
      return [x + ahead * c - aside * width * s, z + ahead * s + aside * width * c]
    }

    /**
     * Head for a point and stop `short` of it. With `far` false only turn to `face`.
     * `reverse` backs away from the point instead. `flow` is how fast the point itself is moving:
     * the cat matches that and only has to close what gap is left.
     */
    steer(dt, how) {
      if (dt > 0.02) { // slow frames are taken in smaller steps, so that they handle the same
        const n = Math.ceil(dt / 0.017)
        for (let i = 0; i < n; i++) this.steer(dt / n, how)
        return
      }
      const { x, z, short = 0, far = true, face = null, reverse = false, bold = false, slow = TOP, flow = null } = how
      const dx = x - this.x, dz = z - this.z
      const dist = Math.hypot(dx, dz)
      const want = face ?? Math.atan2(dz, dx)
      let off = wrap(want - this.heading)
      // Either way round is as short for an about-turn, so take the one that shows its face.
      const shown = Math.cos(this.heading) < 0 ? -1 : 1
      if (Math.abs(off) > 2.5 && Math.sign(off) !== shown && this.spinning * shown > -1) off += TAU * shown
      const wide = Math.abs(off)

      if (this.whip || (LEGS.length === 4 && this.drift && far && !this.air && !this.grip && wide > 1.15 && this.speed > 4.6)) return this.whirl(dt, want)

      // Turning has weight too, and the faster it goes the wider it must swing.
      const most = Math.min(13, GRIP / Math.max(0.1, Math.abs(this.speed)))
      const still = dist < short * 0.3 && face === null
      const spin = still ? 0 : clamp(Math.sign(off) * Math.min(wide * 14, Math.sqrt(2 * 110 * wide)), -most, most)
      this.spinning += clamp(spin - this.spinning, -240 * dt, 240 * dt)
      this.heading = wrap(this.heading + this.spinning * dt)

      let goal = 0, hurry = 0.7
      if (reverse) goal = -2.4
      else if (far) {
        // How fast the point runs away along the line to it; behind a fast one it leaves room to brake.
        const away = flow ? clamp((flow[0] * dx + flow[1] * dz) / Math.max(dist, 0.01), -8, TOP) : 0
        const spare = away > 0 ? (0.8 * away * away) / (2 * BRAKE) + Math.min(0.06 * away, 0.4) : 0 // it notices a stop a little late
        const left = dist - short - spare
        // Room to stop in, less what it still covers while the brakes come on.
        const room = Math.max(0, left - Math.max(0, this.speed - away) * 0.03)
        const stroll = 1.6 + 1.5 * left + 0.45 * left * left // near things are walked to, far things chased
        goal = left > 0 ? Math.min(stroll, Math.sqrt(2 * BRAKE * 0.5 * room), left * 8 + 0.12) : left * 4
        goal = clamp(goal + away, 0, Math.min(slow, TOP))
        if (bold) goal = Math.max(5.5, Math.min(TOP, this.speed)) // no thought of stopping
        hurry = 0.6 + 0.4 * smooth(0.2, 1.6, left + Math.abs(away) * 0.3)
        // Never faster than the curve to the target allows; if it lies behind, stop and turn first.
        if (wide > 0.12) goal = Math.min(goal, 0.75 * Math.sqrt((GRIP * dist) / (2 * Math.sin(Math.min(wide, Math.PI / 2)))))
        goal *= 1 - smooth(1.2, 2.2, wide) * 0.96
        if (left < 0.02 && away < 0.1) goal = 0
      }
      if (this.air) goal = this.air.far && far ? this.glide(dist - short, flow ? (flow[0] * dx + flow[1] * dz) / Math.max(dist, 0.01) : 0, wide) : this.speed
      const flying = this.air?.far
      const push = flying ? clamp((goal - this.speed) * 20, -95, 170) : clamp((goal - this.speed) * 20, -BRAKE, PUSH * hurry * (1 - 0.45 * smooth(9, TOP, this.speed)))
      const jerk = JERK * (flying ? 4 : hurry) * dt
      this.push += clamp(push - this.push, -jerk, jerk)
      const before = this.speed
      this.speed += this.push * dt
      if (!goal && Math.abs(this.speed) < 0.3 && before * this.speed <= 0.09) { this.speed *= Math.exp(-18 * dt); this.push *= Math.exp(-18 * dt) }
      this.x += Math.cos(this.heading) * this.speed * dt
      this.z += Math.sin(this.heading) * this.speed * dt
      this.eyes = clamp(wrap(Math.atan2(dz, dx) - this.heading), -1, 1) * smooth(short * 0.3, short * 0.8, dist)
      this.step(dt)
    }

    /** A turn too sharp to run: brake, plant the forepaws, and let the back end swing round them. */
    whirl(dt, want) {
      const arm = 0.24 // the body's middle is this far behind the planted paws
      const t = (this.whip ??= { t: 0, vx: 0, vz: 0, planted: false, side: Math.sign(wrap(want - this.heading)) || 1 })
      t.t += dt
      const off = wrap(want - this.heading)
      if (!t.planted) {
        this.push += clamp(-BRAKE * 1.3 - this.push, -JERK * dt, JERK * dt)
        this.speed = Math.max(0, this.speed + this.push * dt)
        this.spinning += clamp(Math.sign(off) * 1.5 - this.spinning, -60 * dt, 60 * dt)
        this.heading = wrap(this.heading + this.spinning * dt)
        this.x += Math.cos(this.heading) * this.speed * dt
        this.z += Math.sin(this.heading) * this.speed * dt
        if (this.speed < 4.2) {
          t.planted = true
          t.t = 0
          t.vx = Math.cos(this.heading) * this.speed
          t.vz = Math.sin(this.heading) * this.speed
          t.side = Math.sign(off) || t.side
          const run = (this.speed * this.speed) / (2 * 44)
          for (const n of ['FL', 'FR']) { // where the slide will end
            const [px, pz] = this.under(n, this.x + Math.cos(this.heading) * (run + 0.06), this.z + Math.sin(this.heading) * (run + 0.06), this.heading, 1.25)
            this.lift(this.paws[n])
            this.paws[n].fixed = [px, pz]
          }
        }
      } else {
        let c = Math.cos(this.heading), s = Math.sin(this.heading)
        let fx = this.x + c * arm, fz = this.z + s * arm
        const v = Math.hypot(t.vx, t.vz), left = Math.max(0, v - 44 * dt)
        if (v) { t.vx *= left / v; t.vz *= left / v }
        fx += t.vx * dt
        fz += t.vz * dt
        const spin = clamp(off * 11, -13, 13)
        this.spinning += clamp(spin - this.spinning, -135 * dt, 135 * dt)
        this.heading = wrap(this.heading + this.spinning * dt)
        c = Math.cos(this.heading)
        s = Math.sin(this.heading)
        this.x = fx - c * arm
        this.z = fz - s * arm
        this.push += clamp(-12 - this.push, -JERK * dt, JERK * dt)
        this.speed = 0
        if ((Math.abs(off) < 0.3 && t.t > 0.1) || t.t > 0.55) {
          this.whip = null
          this.speed = 1.2
          this.push = 6
          for (const n of LEGS) this.paws[n].fixed = null
        }
      }
      this.eyes = clamp(off, -1, 1)
      this.step(dt)
    }

    /** Leave the ground. */
    leap(up, ahead = this.speed) {
      this.air = { z: 0, v: up, up, fall: 17, far: false }
      this.speed = ahead
      this.moving = true
    }

    /** One long leap towards something `gap` away. */
    bound(gap) {
      const T = clamp(0.24 + 0.014 * gap, 0.28, 0.42), fall = 30
      this.leap((fall * T) / 2, Math.max(this.speed, 5)) // the rest of the push comes while it uncoils, see steer
      Object.assign(this.air, { fall, far: true })
      this.push = 0
      this.pitch.v -= 1.2
    }
    /** The speed that covers `gap` in `T` seconds of flight and what it takes to stop afterwards. */
    landing(gap, T) {
      const soft = BRAKE * 0.7
      return soft * (Math.sqrt(T * T + (2 * Math.max(0, gap)) / soft) - T)
    }
    /** In flight it can still stretch or tuck to come down in a better place; if the pointer has doubled back, it drops. */
    glide(gap, flee, wide) {
      const a = this.air
      if (wide > 1.3 || gap < 0) { a.fall = 60; return this.speed * 0.5 }
      return clamp(flee * 0.8 + this.landing(gap, (a.v + Math.sqrt(a.v * a.v + 2 * a.fall * a.z)) / a.fall), 3, FLIGHT)
    }

    step(dt) {
      this.clock += dt
      this.landed += dt
      if (this.air) return this.fly(dt)
      if (HOPS) return this.bounce(dt)
      const s = Math.abs(this.speed), way = Math.sign(this.speed) || 1
      const w = this.spinning
      const effort = s + Math.abs(w) * 0.22
      const soft = 1 - Math.exp(-15 * dt)
      this.trot += (smooth(1.7, 2.9, s) - this.trot) * soft
      this.run += (smooth(4.8, 7.2, s) - this.run) * soft
      const { trot, run } = this

      const sliding = this.slide.x > 0.5, dash = FOURS ? Math.max(run, this.fours.x) : run // on its hands it bounds at any speed
      const beat = (STRIDE.beat[0] + STRIDE.beat[1] * effort ** 0.6) * STYLE.beat * (FOURS ? 1 - 0.3 * clamp(this.fours.x, 0, 1) : 1) // long bounds, not many
      // Share of a stride a paw is down: never so long that the body would outrun the leg.
      const duty = Math.min(STRIDE.duty(trot, dash), (STRIDE.reach * beat) / Math.max(s, 0.1))
      this.duty = duty
      const late = {
        HL: 0, HR: STRIDE.late(dash),
        FL: lerp(lerp(0.25, 0.5, trot), 0.47, run), FR: lerp(lerp(0.75, 1, trot), 0.58, run),
        AL0: 0.47, AR0: 0.55, AL1: 0.51, AR1: 0.59, // on its hands: both feet, then all the hands, one just after the other
      }
      const width = 1 - 0.35 * smooth(1, 8, s)
      const down = duty / beat, up = (1 - duty) / beat

      if (this.whip?.planted) this.moving = false
      else if (effort > 0.32) {
        if (!this.moving) { // set off with a hind paw, the one on the outside of the turn
          this.moving = true
          this.first = Math.abs(w) > 0.5 ? (w > 0 ? 'HL' : 'HR') : this.first === 'HL' ? 'HR' : 'HL'
          this.phase = duty + late[this.first] + 0.01
        }
        this.phase = (this.phase + (PLAYS ? this.rounds(effort) * way : beat) * dt + 1) % 1
      } else if (effort < 0.2) this.moving = false
      if (PLAYS) this.dash = !!CLIPS.run && this.moving && s > (this.dash ? 3.4 : 4.6)

      const lifted = LEGS.filter((n) => this.paws[n].swing >= 0).length
      let worst = null, gap = 0.035
      for (const n of FEET) {
        const p = this.paws[n]
        p.rest += dt
        if (sliding || (LEG[n].hand && this.fours.x < 0.4)) { // the feet trail behind, see reach(); below it they stay ready to stand on
          const [x, z] = this.under(n, this.x, this.z, this.heading, 1)
          Object.assign(p, { x, z, h: 0, yaw: this.heading, swing: -1, tip: 0 })
          continue
        }
        if (p.swing >= 0) continue
        const hold = this.grip?.[n]
        if (hold) { // held on to something: go there once, then follow only if it moves off
          if (Math.hypot(p.x - hold[0], p.z - hold[1]) > 0.05 || Math.abs(p.h - (hold[2] || 0)) > 0.05) this.lift(p)
          continue
        }
        if (p.h > 0.02) { this.lift(p); continue } // let go of
        if (this.whip?.planted) {
          if (LEG[n].hind) { // the back paws skid along the floor
            const [sx, sz] = this.under(n, this.x, this.z, this.heading, 1.15)
            if (Math.hypot(sx - p.x, sz - p.z) > 0.02) this.onSkid?.(p.x, p.z, dt)
            const k = 1 - Math.exp(-24 * dt)
            p.x += (sx - p.x) * k
            p.z += (sz - p.z) * k
            p.yaw = wrap(p.yaw + wrap(this.heading - p.yaw) * k)
          }
          continue
        }
        const [hx, hz] = this.under(n, this.x, this.z, this.heading, width)
        const away = Math.hypot(p.x - hx, p.z - hz)
        if (this.moving) {
          const at = (((this.phase - late[n]) % 1) + 1) % 1
          const due = at >= duty && at < duty + (1 - duty) * 0.6
          const behind = ((p.x - hx) * Math.cos(this.heading) + (p.z - hz) * Math.sin(this.heading)) * way
          if ((due && p.rest > down * 0.35) || behind < -0.25 || away + s * dt > 0.4) this.lift(p, 0)
        } else if (away + Math.abs(wrap(p.yaw - this.heading)) * 0.12 > gap) { gap = away; worst = p }
      }
      if (worst && lifted < 1) this.lift(worst, 0) // tidy the stance, one paw at a time

      for (const n of FEET) {
        const p = this.paws[n]
        const hold = this.grip?.[n]
        if (p.swing < 0) { if (!hold) p.h = 0; p.tip *= Math.exp(-22 * dt); continue }
        const pace = hold ? 6 : p.fixed ? 9 : this.moving ? Math.max(1 / up, 4.6) : 5.4
        p.swing = Math.min(1, p.swing + pace * dt)
        const q = p.swing, left = (1 - q) / pace
        // Aim for where the body will be when half of the coming stand is over.
        const ahead = this.moving ? left + down * 0.5 : left
        const go = clamp(this.speed + this.push * Math.min(ahead, 0.12), -3, TOP)
        const brace = this.moving ? clamp(-this.push / BRAKE, 0, 1) * smooth(0.8, 2.5, s) * (1 - smooth(4, 8, s)) * (LEG[n].hind ? 0.04 : 0.07) : 0
        const veer = clamp(w * ahead, -1, 1), turned = this.heading + veer, mid = this.heading + veer / 2
        const eager = this.moving ? 0.05 * run * (LEG[n].hind ? 0.8 : 1) : 0
        const far = go * left + clamp(go * (ahead - left), -0.22, 0.22) + brace + eager
        let [tx, tz] = this.under(n, this.x + Math.cos(mid) * far, this.z + Math.sin(mid) * far, turned, width)
        if (p.fixed) [tx, tz] = p.fixed
        if (hold) [tx, tz] = hold
        const e = q * q * (3 - 2 * q)
        // Swing the leg as the body sees it: it leaves and lands with the floor's speed, and in
        // between is whipped forward under the belly. (Seen from the floor it would be left behind.)
        const T = 1 / pace, flow = -go * 0.5 * T, cx = Math.cos(mid), cz = Math.sin(mid)
        const q2 = q * q, q3 = q2 * q, bend = (q3 - 2 * q2 + q) + (q3 - q2)
        // Where it will land, as the body will see it then.
        let rx = tx - this.x - go * left * cx, rz = tz - this.z - go * left * cz
        // That hardly changes as a rule. If it jumps, take the jump up gradually.
        if (p.aim && Math.hypot(rx - p.aim[0], rz - p.aim[1]) > 3 * dt + 0.01) { p.miss[0] += p.aim[0] - rx; p.miss[1] += p.aim[1] - rz }
        p.aim = [rx, rz]
        const fade = Math.exp(-15 * dt)
        p.miss[0] *= fade
        p.miss[1] *= fade
        rx += p.miss[0]
        rz += p.miss[1]
        p.x = this.x + lerp(p.from.rx, rx, e) + flow * cx * bend
        p.z = this.z + lerp(p.from.rz, rz, e) + flow * cz * bend
        p.to = p.to + wrap(turned - p.to) // unbroken, even through half a turn
        p.yaw = lerp(p.from.yaw, p.to, e)
        const high = STYLE.step * (0.05 + 0.014 * Math.min(s, 8)) * (LEG[n].hind ? 0.9 : LEG[n].hand ? 0.7 : 1.1)
        p.h = high * Math.sin(Math.PI * q ** 0.82) ** 1.15 * (p.fixed ? 0.5 : 1) + lerp(p.from.h, hold?.[2] || 0, e)
        p.tip = (0.75 * Math.sin(Math.PI * Math.min(1, q * 1.5)) * (1 - q) - 0.22 * Math.sin(Math.PI * q) * q) * smooth(0, 1.5, s + 0.5)
        if (q >= 1) {
          p.swing = -1
          p.h = hold?.[2] || 0
          p.rest = 0
          if (!LEG[n].hand) this.height.v -= 0.035 + 0.02 * Math.min(s, 8) // each landing is felt
          if (!p.h) this.onStep?.(p.x, p.z, n, p.yaw)
        }
      }
      this.soften(dt, s, w)
    }

    /** Which clip of its own it goes by, or none while it stands. */
    get stride() { return !PLAYS || !this.moving ? '' : this.dash ? 'run' : 'walk' }
    /** How many times a second that goes round: by the way it covers, or by the clock. */
    rounds(effort) {
      const c = CLIPS[this.dash ? 'run' : 'walk']
      return c.stride ? Math.min(effort / c.stride, 6) : 1 / c.seconds
    }

    /** One hop after another: it gathers itself, flies to where it will be by the middle of its next rest, and lands. */
    bounce(dt) {
      const o = this.hop, s = Math.abs(this.speed), way = Math.sign(this.speed)
      const c = Math.cos(this.heading) * way, d = Math.sin(this.heading) * way
      const rest = clamp(0.40 / Math.max(s, 0.1), 0.045, 0.17) / STYLE.beat // it may not fall far behind
      const away = Math.hypot(o.x - this.x, o.z - this.z)
      this.moving = o.up || s > 0.25 || away > 0.06
      o.t += dt
      if (o.up) {
        const q = Math.min(1, o.t / o.long), left = o.long - o.t
        // Where it will come down moves with the body, so only what is left of the gap is closed.
        const tx = this.x + c * s * (left + rest / 2), tz = this.z + d * s * (left + rest / 2)
        const k = Math.min(1, dt / Math.max(left + dt, 1e-4))
        o.x += (tx - o.x) * k
        o.z += (tz - o.z) * k
        o.h = 4 * o.high * q * (1 - q)
        this.jelly.to(0.26 * Math.abs(1 - 2 * q) * Math.min(1, o.high * 5), dt)
        if (q >= 1) this.splash(1.6 + 9 * o.high)
      } else {
        o.h = 0
        if (!this.moving && Math.abs(this.spinning) < 1.2) o.t = 0
        else if (o.t >= rest) {
          const high = STYLE.step * (s > 0.25 ? 0.10 + 0.042 * Math.min(s, 9) : 0.06)
          Object.assign(o, { up: true, t: 0, high, long: (0.17 + 0.32 * high) / STYLE.beat })
          this.jelly.v += 4 + 6 * high
        }
        this.jelly.to(this.moving ? -0.20 : 0, dt)
      }
      this.phase = (this.phase + dt * 2) % 1
      this.soften(dt, s, this.spinning)
    }
    /** Where it is seen to be: the spot on the floor below it, and how high above that. */
    get over() {
      const { hop, air } = this, on = hop.h ? hop : this
      return { x: on.x, z: on.z, h: (air?.z || 0) + hop.h }
    }

    /** Come down: flat for a moment, then it wobbles. */
    splash(force) {
      Object.assign(this.hop, { up: false, t: 0, h: 0 })
      this.jelly.v -= force * 2.2 * STYLE.bounce
      this.onStep?.(this.hop.x, this.hop.z, 'H', this.heading)
    }

    lift(p) {
      p.swing = 0
      p.from = { rx: p.x - this.x, rz: p.z - this.z, yaw: p.yaw, h: p.h }
      p.to = p.yaw
      p.aim = null
      p.miss = [0, 0]
    }

    /** In the air: forepaws reach, hind paws trail, then all come down. */
    fly(dt) {
      const a = this.air, sliding = this.slide.x > 0.5
      a.v -= a.fall * dt
      a.z = Math.max(0, a.z + a.v * dt)
      const u = clamp(0.5 - a.v / (2 * a.up), 0, 1), far = smooth(1.5, 5, Math.abs(this.speed))
      if (HOPS) {
        const o = this.hop, k = 1 - Math.exp(-16 * dt)
        o.x += Math.cos(this.heading) * this.speed * dt
        o.z += Math.sin(this.heading) * this.speed * dt
        o.x += (this.x - o.x) * k
        o.z += (this.z - o.z) * k
        o.h -= o.h * k
        this.jelly.to(0.30 * Math.abs(1 - 2 * u), dt)
        if (a.z <= 0 && a.v < 0) this.splash(a.far ? 5 : 3.4)
      }
      for (const n of FEET) {
        const p = this.paws[n], hind = LEG[n].hind
        const reach = (hind ? -0.24 * (1 - u) + 0.1 * u : 0.24 - 0.08 * u) * far * (a.far ? 1.35 : 1)
        const c = Math.cos(this.heading), s = Math.sin(this.heading)
        const [tx, tz] = this.under(n, this.x + c * reach, this.z + s * reach, this.heading, 1 - 0.2 * far)
        const k = 1 - Math.exp(-30 * dt)
        p.x += this.speed * c * dt // carried along, and only then reaching
        p.z += this.speed * s * dt
        p.x += (tx - p.x) * k
        p.z += (tz - p.z) * k
        p.h += (a.z + 0.05 * Math.sin(Math.PI * u) - p.h) * k
        p.yaw = wrap(p.yaw + wrap(this.heading - p.yaw) * k)
        p.tip += ((hind ? 0.7 : -0.25) * (1 - u) * far - p.tip) * k
        p.swing = -1
      }
      if (a.z <= 0 && a.v < 0) {
        this.air = null
        this.landed = 0
        this.push = clamp(this.push, -BRAKE, PUSH)
        if (a.far) this.onLand?.()
        this.height.v -= a.far ? 2.1 : 1.5
        this.pitch.v += 1.4 * far
        for (const n of FEET) { Object.assign(this.paws[n], { h: 0, rest: 0, tip: 0 }); if (!sliding && !LEG[n].hand) this.onStep?.(this.paws[n].x, this.paws[n].z, n, this.heading) }
        this.phase = 0.05
      }
      this.soften(dt, Math.abs(this.speed), this.spinning)
    }

    /** Run into something: stop dead, squash, and hop back a little. */
    bump() {
      this.speed = -1.9
      this.push = 0
      this.pitch.v -= 3.2
      this.ahead.v += 1.6
      this.height.v -= 0.7
      this.nod.v -= 5
      this.ears.v -= 4
      for (const t of this.tail) t.lift.v += 5
    }

    /** Let weight act on the soft parts. */
    soften(dt, s, w) {
      const side = this.speed * w * HEFT // sideways pull in a turn, positive to the cat's right
      const { trot, run } = this, push = clamp(this.push, -BRAKE, BRAKE) * HEFT
      // At speed it runs with its weight forward, even while easing off; only at the very end does it sit back.
      const keen = smooth(3, 6.5, s), pull = push < 0 ? push * (1 - 0.88 * keen) : push
      this.ahead.to(clamp(pull * 0.0048, -0.12, 0.07) + 0.035 * keen, dt)
      this.aside.to(clamp(side * 0.0042, -0.11, 0.11), dt)
      this.pitch.to((pull > 0 ? pull * 0.0085 : pull * 0.0098) + 0.05 * keen, dt)
      this.roll.to(clamp(side * 0.0105, -0.3, 0.3), dt)
      this.height.to(-0.028 * smooth(0.1, 1.5, s) - 0.02 * trot - 0.02 * run - Math.abs(push) * 0.0016 - Math.abs(side) * 0.0008, dt)
      this.look.to(this.eyes || 0, dt)
      if (BIPED) this.slide.to(+(SLIDES && !this.grip && (this.air ? this.air.far : this.run > 0.5)), dt)
      // Once down it stays down until it is nearly walking, or it would bob up and down at one speed.
      if (FOURS) this.fours.to(+(!this.grip && (this.air ? this.air.far : s + Math.max(0, this.push) * 0.05 > (this.fours.x > 0.5 ? 2 : 3.4))), dt)
      this.bend.to(clamp(w * 0.055, -0.34, 0.34), dt)
      this.nod.to(clamp(-pull * 0.007, -0.16, 0.2), dt)
      for (const k in this.want) this.mood[k].to(this.want[k], dt)
      this.long.to(this.air?.far ? 1.7 : smooth(5.5, 9.5, s) + 0.45 * smooth(10, 18, s), dt)
      this.arc.to(this.air?.far ? clamp(this.air.v / this.air.up, -1, 1) : 0, dt)
      this.ears.to(clamp(-0.035 * s - push * 0.012, -0.42, 0.3) * STYLE.ears, dt)
      let yaw = clamp(w * 0.075, -0.42, 0.42) * STYLE.tail, lift = clamp(-pull * 0.011 - 0.018 * Math.min(s, 14), -0.36, 0.3)
      const sway = STYLE.tail * Math.sin(this.phase * TAU) * 0.055 * smooth(0.2, 1, s) * (1 - 0.6 * run)
      this.tail.forEach((t, i) => {
        yaw = t.yaw.to(yaw + sway * (i ? 0.25 : 1), dt)
        lift = t.lift.to(lift * (i ? 0.86 : 1), dt)
      })
    }

    /** Turn `pose`, the standing cat, into the cat as it is now. `blend` eases over from whatever was shown before. */
    pose(pose, dt = 0, blend = null) {
      const W = this.world, t = this.clock
      const busy = this.moving && !this.air ? smooth(0.1, 0.9, Math.abs(this.speed)) : 0
      this.stir = lerp(this.stir ?? 0, busy, 1 - Math.exp(-14 * dt))
      const m = Object.fromEntries(Object.entries(this.mood).map(([n, v]) => [n, v.x]))
      const beats = { // whatever trembles and sways, the same for every body
        shake: m.tense * Math.sin(t * 78), rump: m.wag * Math.sin(t * 21), reel: m.sway * Math.sin(t * 4.3), chew: m.chew * Math.sin(t * 24),
        wring: m.shake * Math.sin(t * 34), after: m.shake * Math.sin(t * 34 - 1.5), // shaking its fur straight, head first
      }
      const { extra, tips, tall, aside, ahead, high } = this[CARRY](m, beats, busy)

      for (let b = 0; b < BONES; b++) {
        const p = DATA.parents[b], o = b * 12
        if (p < 0) {
          for (let i = 0; i < 12; i++) W[o + i] = pose[o + i]
          if (b === RIG.root) {
            for (const [height, nod, roll, at] of tips) this.tip(W, o, height, nod, roll, at)
            for (let i = 0; tall && i < 12; i++) if (i % 4 < 3) W[o + i] *= i % 4 === 2 ? tall : tall ** -0.5 // its volume stays the same
            W[o + 3] += aside
            W[o + 7] -= ahead
            W[o + 11] += high
          }
        } else mul(W, o, W, p * 12, pose, o)
        const e = extra[b]
        if (e && ARM[b]) { // as the body sees it, whichever way that lies
          TURN.set(pose.subarray(o, o + 12))
          spinAt(TURN, 0, e[0], e[1], 0)
          TURN[7] += e[3]
          mul(W, o, W, p * 12, TURN, 0)
        } else if (e) { spinAt(W, o, e[0], e[1], e[2]); W[o + 7] += e[3] }
      }
      this.locals(pose, 0)
      blend?.apply(pose, dt, IS_LEG, 0)

      // Legs last, once the hips and shoulders are where they will be seen.
      for (let b = 0; b < BONES; b++) {
        const p = DATA.parents[b], o = b * 12
        if (p < 0) W.set(pose.subarray(o, o + 12), o)
        else mul(W, o, W, p * 12, pose, o)
        const leg = LEG_AT[b]
        if (leg) this.reach(W, leg)
      }
      this.locals(pose, 1)
      blend?.apply(pose, dt, IS_LEG, 1)
    }

    /** Turn the bone at `o` about the point `height` above the floor; `at` is how far back that is. */
    tip(W, o, height, nod, roll, at = DATA.pivot) {
      const c = [0, at, height], q = [W[o + 3] - c[0], W[o + 7] - c[1], W[o + 11] - c[2]]
      spinAt(W, o, nod, roll, 0)
      const r = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0])
      spinAt(r, 0, nod, roll, 0)
      for (let i = 0; i < 3; i++) W[o + i * 4 + 3] = r[i * 4] * q[0] + r[i * 4 + 1] * q[1] + r[i * 4 + 2] * q[2] + c[i]
    }

    /**
     * What a cat does with its body: `extra` holds [nod, roll, yaw, slide back] for each bone, `tips` the [height, nod, roll]
     * the whole of it is tipped by, one after the other, and the rest is how far it is moved.
     */
    prowl(m, { shake, rump, reel, chew, wring, after }) {
      const { trot, run } = this, a = this.phase * TAU, t = this.clock
      const k = this.stir * (1 - run) * STYLE.bounce, g = this.stir * run * STYLE.bounce
      const gallop = g * (1 + 0.45 * smooth(10, 18, Math.abs(this.speed))) * Math.sin(a + 0.5)
      const bob = k * (0.011 * Math.cos(a * 2 + 0.6) * (1 - trot) + 0.022 * Math.sin(a * 2 - 0.4) * trot) + g * 0.05 * (0.5 + 0.5 * Math.sin(a * 2 - 1.9))
      // Each hip and shoulder reaches forward with its own paw.
      const fore = lerp(0.25, 0.5, trot) * TAU
      const hips = -k * 0.06 * Math.cos(a), shoulders = -k * 0.07 * Math.cos(a - fore), roll = k * 0.04 * Math.cos(a - 5.2)
      const pitch = this.pitch.x - 0.3 * this.arc.x + 0.13 * m.crouch + 0.24 * m.lean - 0.72 * m.rear + 0.07 * m.sway * Math.sin(t * 3.1)
      const lean = this.roll.x + 0.2 * reel
      const long = this.long.x
      const extra = {
        [RIG.hips]: [0.15 * gallop - 0.26 * m.arch, roll + 0.12 * rump + 0.2 * after, hips + 0.24 * rump, 0.05 * long],
        [RIG.chest]: [-0.22 * gallop + 0.05 * run + 0.1 * m.crouch + 0.58 * m.arch - 0.08 * m.chin, -roll * 1.4 - 0.1 * rump - 0.12 * after, shoulders - hips - 0.2 * rump - this.bend.x - this.look.x * 0.16, -0.12 * long],
        // The head keeps level while the body moves under it.
        [RIG.head]: [-pitch * 0.75 + this.nod.x + 0.09 * gallop - bob * 0.9 + 0.05 * run - 0.16 * m.crouch - 0.3 * m.arch - 0.2 * m.chin + 0.34 * m.chew + 0.13 * chew, -lean * 0.7 + roll * 0.4 + 0.25 * m.sway * Math.sin(t * 4.3 - 1.1) + 0.3 * wring, -shoulders - 0.04 * rump + 0.1 * m.chew * Math.sin(t * 9) + 0.02 * shake, 0],
        [RIG.jaw]: [1.15 * (m.jaw + 0.5 * m.chew + 0.5 * chew), 0, 0, 0],
        [RIG.muzzle]: [-0.3 * m.jaw, 0, 0, 0],
        [RIG.ears[0]]: [this.ears.x - 0.25 * m.plane, 0.85 * m.plane + 0.4 * after, 0, 0],
        [RIG.ears[1]]: [this.ears.x - 0.25 * m.plane, -0.85 * m.plane + 0.4 * after, 0, 0],
      }
      RIG.tail.forEach((joint, i) => {
        for (const b of bonesOf(joint)) extra[b] = [this.tail[i].lift.x + (i ? 0 : -0.32 * run) + m.tailUp * (i ? -0.12 : 0.55), 0,
          this.tail[i].yaw.x - (i ? 0 : 0.2 * rump) + 0.12 * m.crouch * Math.sin(t * 7 - i * 0.6), 0]
      })
      return {
        extra,
        tips: [[0.34, pitch, -lean, 0.1]], // about a point between hips and shoulders
        aside: 0.03 * rump - this.aside.x,
        ahead: this.ahead.x + 0.13 * m.lean - 0.05 * m.crouch - 0.1 * m.rear,
        high: this.height.x + bob - 0.155 * m.crouch - 0.07 * m.lean + 0.075 * m.arch + 0.05 * m.rear + 0.005 * shake + (this.air?.z || 0),
      }
    }

    /** The same for a biped, which has arms as well. */
    upright(m, { shake, rump, reel, chew, wring, after }, busy) {
      const t = this.clock, a = this.phase * TAU, down = this.slide.x, up = 1 - down, { trot } = this
      const low = this.fours.x, high = 1 - low, bound = low * this.stir * STYLE.bounce ** 0.5
      // The back is round while the hands are behind and the feet in front, and long once the feet have pushed off;
      // the feet land with the shoulders high, the hands with the hips high.
      const gather = bound * Math.cos(a - 0.9 * TAU), dive = 0.17 * bound * Math.cos(a - 0.58 * TAU)
      const walk = this.stir * (SLIDES ? 1 - this.run : high) * STYLE.bounce * up, dash = SLIDES ? 0 : this.stir * this.run * high
      const mid = this.duty * Math.PI || 0 // the middle of the left foot's stand
      const rock = walk * (0.21 - 0.07 * trot) * Math.cos(a - mid) // over whichever foot it stands on
      const swing = walk * 0.13 * Math.cos(a) // the side of the leading foot goes first
      const bank = this.roll.x, flap = Math.sin(t * 34), loft = this.air && !this.air.far ? 1 : 0
      const bow = 0.55 * m.lean + 0.10 * m.crouch + 0.15 * m.rear - 0.12 * m.arch + 0.06 * m.sway * Math.sin(t * 3.1)
      const pitch = up * (this.pitch.x * 0.8 + 0.10 * trot * walk + (0.22 - 0.62 * SWEEP) * dash + bow) - 0.3 * this.arc.x
      const head = up * (-pitch * 0.55 + this.nod.x + 0.5 * m.lean - 0.25 * m.arch - 0.3 * m.chin - 0.2 * m.crouch) - 1.45 * down - STOOP.tip * 0.92 * low - 0.22 * gather - 0.75 * dive + 0.3 * chew
      // Arms: how far they are out to the side, and how far forward. They balance it, and trail when it slides.
      const out = up * (0.30 * walk + 0.55 * trot * walk + 1.15 * m.arch + 0.45 * m.plane * (1 - trot) + 0.3 * m.crouch + 0.6 * m.sway + 0.5 * m.lean + 0.1 * m.rear + 0.4 * m.tailUp) +
        down * (0.55 + 0.10 * Math.sin(t * 9)) + loft * (1.15 + 0.55 * flap) + 0.25 * Math.abs(wring) + 0.05 * shake + 0.95 * SWEEP * dash
      const forth = up * (1.75 * m.rear - 0.55 * m.lean + 0.35 * m.chew) - 0.5 * SWEEP * dash
      this.tipped = pitch + PRONE.tip * down
      const extra = {
        [RIG.hips]: [-0.36 * gather, 0.10 * rump + 0.12 * after, up * swing + 0.16 * rump, 0],
        [RIG.chest]: [0.05 * shake - 0.12 * m.arch + 0.50 * gather, -0.45 * up * rock, -0.5 * up * swing - up * this.bend.x, 0],
        [RIG.head]: [head, -0.55 * up * rock + 0.25 * m.sway * Math.sin(t * 4.3 - 1.1) + 0.3 * wring, -0.5 * up * swing + down * this.look.x * 0.5 + 0.02 * shake, 0],
        [RIG.jaw]: [1.1 * (m.jaw + 0.35 * m.chew + 0.35 * chew), 0, 0, 0],
        [RIG.muzzle]: [-0.2 * m.jaw, 0, 0, 0],
      }
      RIG.ears.forEach((b, i) => { extra[b] = [-0.5 * this.ears.x, 0.4 * after + (i ? -1 : 1) * 0.34 * bound * Math.sin(2 * a - 1.2), 0, 0] }) // they flap with each bound
      RIG.tail.forEach((joint, i) => { for (const b of bonesOf(joint)) extra[b] = [this.tail[i].lift.x + 0.4 * m.tailUp - (i ? 0.16 * bound * Math.cos(a - 0.9 * TAU - i) : 0.5 * low + 0.24 * gather), 0, this.tail[i].yaw.x + (RIG.soft ? 0.5 : 1.3) * swing + 0.5 * rump, 0] })
      ;['L', 'R'].forEach((n, i) => (RIG.arms?.[n] || []).slice(0, 2).forEach((joint, j) => {
        const s = i ? -1 : 1, part = j ? 0.3 : 1
        bonesOf(joint).forEach((b, k) => {
          const stride = FOURS ? (k ? -3 : 4.5) * (1 + trot) : 0.6 + 3 * dash * (1 - 0.7 * SWEEP) // several pairs go by turns
          extra[b] = [-low * (j ? 0 : STOOP.tip) - high * part * (forth + stride * s * swing + 0.35 * m.rear * Math.max(0, s * Math.sin(t * 4.2))), -part * s * high * Math.max(-0.1, out * (FOURS ? 0.55 : 1) + 0.2 * s * rock), 0, 0]
        })
      }))
      return {
        extra,
        tips: [[0, pitch, up * (rock - bank * 0.8 - 0.2 * reel)], [PRONE.about, PRONE.tip * down, 0], [HIPS[2], STOOP.tip * low + dive, 0, HIPS[1]], [0.33, 0, -1.4 * down * bank]],
        aside: 0.05 * walk * Math.cos(a - mid) - this.aside.x * up,
        ahead: up * (this.ahead.x + 0.15 * m.rear - 0.04 * m.lean - 0.05 * m.crouch),
        high: this.height.x * (1 - 0.6 * down) + walk * (0.012 + 0.02 * trot) * Math.cos(2 * (a - mid)) + 0.02 * busy * down * Math.sin(t * 13) -
          0.06 * m.crouch * up + 0.05 * m.lean + 0.05 * m.rear + 0.05 * m.arch + 0.005 * shake - PRONE.drop * down - STOOP.drop * low + bound * (0.02 + 0.055 * Math.cos(2 * (a - 0.4 * TAU))) + (this.air?.z || 0),
      }
    }

    /** The same for a body without legs: stretched, squashed and bent, with its top always a little late. */
    wobble(m, { shake, rump, reel, chew, wring }) {
      const o = this.hop
      const c = Math.cos(this.heading), s = Math.sin(this.heading), dx = o.x - this.x, dz = o.z - this.z
      const pitch = 0.5 * this.pitch.x - 0.25 * this.arc.x + 0.20 * m.lean + 0.30 * m.rear
      const bend = (-0.5 * this.pitch.x + this.nod.x + 0.28 * m.lean - 0.2 * m.chin - 0.15 * m.rear + 0.25 * chew) / 3
      const side = (-0.7 * this.roll.x - 0.5 * reel + 0.35 * wring + 0.2 * rump) / 3
      const tall = 1 + this.jelly.x - 0.42 * m.crouch + 0.34 * m.arch + 0.34 * m.rear + 0.06 * shake + 0.12 * m.chew * Math.sin(this.clock * 24 + 1)
      const extra = {
        [RIG.hips]: [bend, side, 0.2 * rump, 0],
        [RIG.chest]: [bend, side, -0.25 * this.bend.x, 0],
        [RIG.head]: [bend, side, 0, 0],
      }
      RIG.tail.forEach((joint, i) => { for (const b of bonesOf(joint)) extra[b] = [-0.6 * this.pitch.x - 0.5 * this.jelly.x + 0.5 * this.tail[i].lift.x, 0.7 * this.tail[i].yaw.x + 0.3 * wring, 0, 0] })
      return {
        extra, tall: clamp(tall, 0.42, 1.75),
        tips: [[0, pitch, -0.6 * this.roll.x - 0.12 * reel]],
        aside: dx * s - dz * c,
        ahead: dx * c + dz * s + 0.12 * m.rear,
        high: o.h + (this.air?.z || 0),
      }
    }

    /** The same for a body with a gait of its own: it leans and looks about, and the rest is up to the clip. */
    played(m, { shake, rump, reel, chew, wring, after }) {
      const pitch = 0.5 * this.pitch.x - 0.3 * this.arc.x + 0.10 * m.crouch + 0.24 * m.lean - 0.35 * m.rear
      const extra = {}
      const add = (b, nod, roll, yaw) => { const e = (extra[b] ??= [0, 0, 0, 0]); e[0] += nod; e[1] += roll; e[2] += yaw } // a simple rig may name one bone twice
      add(RIG.hips, -0.15 * m.arch, 0.12 * rump + 0.2 * after, 0.2 * rump)
      add(RIG.chest, 0.3 * m.arch, -0.12 * after, -0.5 * this.bend.x - 0.1 * rump)
      add(RIG.head, -0.7 * pitch + this.nod.x - 0.2 * m.chin - 0.15 * m.arch + 0.13 * chew, 0.25 * reel + 0.3 * wring, -0.5 * this.bend.x + 0.02 * shake)
      if (RIG.jaw !== RIG.head) add(RIG.jaw, 1.1 * (m.jaw + 0.4 * m.chew + 0.4 * chew), 0, 0)
      RIG.tail.forEach((joint, i) => { for (const b of bonesOf(joint)) add(b, 0.6 * this.tail[i].lift.x + (i ? 0 : 0.3 * m.tailUp), 0, 0.6 * this.tail[i].yaw.x) })
      return {
        extra,
        tips: [[HIPS[2], pitch, -0.7 * this.roll.x - 0.15 * reel]],
        aside: 0.03 * rump - this.aside.x,
        ahead: this.ahead.x + 0.1 * m.lean,
        high: -0.06 * m.crouch * Math.min(1, HIPS[2] * 3) + 0.05 * m.rear + 0.005 * shake + (this.air?.z || 0),
      }
    }

    /** Write world matrices back as local ones, for the legs or for everything else. */
    locals(pose, part) {
      const W = this.world
      for (let b = 0; b < BONES; b++) {
        if (part ? !IS_LEG[b] && !ARM[b] : IS_LEG[b]) continue
        const p = DATA.parents[b]
        if (p < 0) pose.set(W.subarray(b * 12, b * 12 + 12), b * 12)
        else { invert(INV, W, p * 12); mul(pose, b * 12, INV, 0, W, b * 12) }
      }
    }

    /** Two-bone leg to its paw's spot. Called on each of the leg's three bones in turn, top first. */
    reach(W, { n, part }) {
      const L = LEG[n], p = this.paws[n], hold = L.hand ? clamp(this.fours.x, 0, 1) : 1 // hands leave the pose only as far as it is down
      if (hold < 0.002) return
      const c = Math.cos(this.heading), s = Math.sin(this.heading)
      const dx = p.x - this.x, dz = p.z - this.z
      const goal = [-(dz * c - dx * s), DATA.pivot - (dx * c + dz * s), L.floor + p.h]
      const down = this.slide.x
      if (down > 0.001) { // stretched out behind, paddling
        const at = TRAIL[n], h = RIG.hips * 12, kick = 0.05 * Math.sin(this.phase * TAU + (n === 'HL' ? 0 : Math.PI))
        through(W, h, [at[0], at[1] + kick, at[2]]).forEach((v, i) => { goal[i] = lerp(goal[i], v, down) })
      }
      if (FOURS && p.swing >= 0) { // off the ground it stretches out behind before it comes forward again
        const k = 0.5 * clamp(this.fours.x, 0, 1) * this.stir * smooth(2.5, 7, Math.abs(this.speed)) * Math.sin(Math.PI * p.swing ** 0.6) ** 2 * (1 - p.swing)
        goal[1] += k * (L.hand ? 0.55 : 0.8)
        goal[2] += k * (L.hand ? 0.1 : 0.35)
      }
      const o = L[part] * 12
      if (L.hand) POSED.set(W.subarray(o, o + 12))
      if (part === 'up') {
        const hip = [W[o + 3], W[o + 7], W[o + 11]]
        const to = goal.map((v, i) => v - hip[i])
        const tight = Math.max(0, STRIDE.close - Math.hypot(...to)) // a paw right at the shoulder has no direction to fold in
        to[1] -= L.hind ? 0 : tight * 1.2
        to[2] -= tight * 1.2
        const d = Math.hypot(...to)
        const k = clamp(d / ((L.a + L.b) * 0.995), 1, 1.4) // give a little rather than let the paw slip
        const A = L.a * k, B = L.b * k, D = clamp(d, Math.abs(A - B) + 0.01, (A + B) * 0.9995)
        const dir = to.map((v) => v / d)
        const along = (A * A + D * D - B * B) / (2 * D), out = Math.sqrt(Math.max(0, A * A - along * along))
        const pole = tilt([0, 0, -1], dir, [0, RIG.knees === 'front' && !L.hand ? -1 : 1, 0]) // elbows and hocks point backwards, whichever way the leg does
        const m = Math.hypot(...pole)
        const knee = hip.map((v, i) => v + dir[i] * along + (pole[i] / m) * out)
        this[n] = { knee, k, end: hip.map((v, i) => v + dir[i] * D), A, B }
        this.aim(W, L.up, knee.map((v, i) => (v - hip[i]) / A), k)
      } else if (part === 'low') {
        const { knee, end, B, k } = this[n]
        for (let i = 0; !L.hand && i < 3; i++) W[o + i * 4 + 3] = knee[i]
        this.aim(W, L.low, end.map((v, i) => (v - knee[i]) / B), k)
      } else if (L.hand) spinAt(W, o, -0.9 + p.tip, 0, 0) // flat on the floor
      else {
        W.set(HOME_WORLD.subarray(o, o + 12), o)
        spinAt(W, o, p.tip + (down && down * (this.tipped + 1.1)), 0, -wrap(p.yaw - this.heading) * (1 - down))
        for (let i = 0; i < 3; i++) W[o + i * 4 + 3] = this[n].end[i]
      }
      if (hold < 1) for (let j = 0; j < 3; j++) { // part of the way from the pose
        const long = (m, o) => Math.hypot(m[o + j], m[o + 4 + j], m[o + 8 + j]), want = lerp(long(POSED, 0), long(W, o), hold)
        for (let i = 0; i < 3; i++) W[o + i * 4 + j] = lerp(POSED[i * 4 + j], W[o + i * 4 + j], hold)
        const k = want / long(W, o)
        for (let i = 0; i < 3; i++) W[o + i * 4 + j] *= k
      }
    }
    /** Lay bone `b` along `to`. Measured from its resting frame each time, so it cannot flip over. */
    aim(W, b, to, k) {
      const o = b * 12
      for (let j = 0; j < 3; j++) {
        const v = tilt(REST[b], to, [HOME_WORLD[o + j], HOME_WORLD[o + 4 + j], HOME_WORLD[o + 8 + j]])
        for (let i = 0; i < 3; i++) W[o + i * 4 + j] = v[i]
        if (!ARM[b]) { if (j === 1) for (let i = 0; i < 3; i++) W[o + i * 4 + 1] *= k; continue } // the bones of a leg lie along their y
        const along = (k - 1) * (v[0] * to[0] + v[1] * to[1] + v[2] * to[2])
        for (let i = 0; i < 3; i++) W[o + i * 4 + j] += along * to[i]
      }
    }
    get gait() {
      const s = Math.abs(this.speed)
      return this.air?.far ? 'leap' : HOPS && this.moving ? 'hop' : !this.moving ? 'stand' : s < 2.3 ? 'walk' : s < 6 ? 'trot' : 'run'
    }
  }
  const INV = new Float32Array(12), TURN = new Float32Array(12), POSED = new Float32Array(12)
  const ARM = Uint8Array.from(DATA.parents, (_, b) => +Object.values(RIG.arms || {}).some((arm) => arm.flat().includes(b)))
  // Where the ankles of a sliding biped are, as its hips see it: a little lower than when it stands.
  const TRAIL = Object.fromEntries(LEGS.map((n) => {
    const m = new Float32Array(12), p = spot(HOME_WORLD, LEG[n].foot)
    invert(m, HOME_WORLD, RIG.hips * 12)
    return [n, through(m, 0, [p[0], p[1] + 0.02, p[2] - 0.035])]
  }))
  const REST = {} // which way each leg bone points when standing
  for (const n of FEET) {
    const { up, low, foot } = LEG[n]
    for (const [b, c] of [[up, low], [low, foot]]) {
      const a = spot(HOME_WORLD, b), d = spot(HOME_WORLD, c).map((v, i) => v - a[i]), m = Math.hypot(...d)
      REST[b] = d.map((v) => v / m)
    }
  }
  const LEG_AT = {}
  for (const n of FEET) for (const part of ['up', 'low', 'foot']) LEG_AT[LEG[n][part]] = { n, part }
  const IS_LEG = Uint8Array.from(DATA.parents, (_, b) => { for (let i = b; i >= 0; i = DATA.parents[i]) if (LEG_AT[i]?.part === 'up') return +!ARM[i]; return 0 })
  // Where a thing carried in the mouth would hang, as the head bone sees it.
  const MOUTH = (() => {
    const m = new Float32Array(12), p = DATA.mouthpos || [0, -0.55, 0.79]
    invert(m, HOME_WORLD, RIG.head * 12)
    return through(m, 0, p)
  })()

  // What it can take hold of things with, left and right: the shoulder, the elbow, and where on the last bone the palm is.
  const CLASPS = (RIG.arms ? ['L', 'R'].map((n) => (RIG.arms[n] || []).map((joint) => bonesOf(joint)[0])) : ['FL', 'FR'].map((n) => RIG.legs?.[n] || [])).filter((c) => c.length > 1).map((c) => {
    const last = c[c.length - 1], joint = spot(HOME_WORLD, last), at = []
    for (let v = 0; v < POS.length / 3; v++) {
      let most = 0
      for (let i = 1; i < 4; i++) if (WEIGHT[v * 4 + i] > WEIGHT[v * 4 + most]) most = i
      if (BONE[v * 4 + most] === last) at.push([POS[v * 3], POS[v * 3 + 1], POS[v * 3 + 2]])
    }
    const far = Math.max(...at.map((p) => apart(p, joint))), end = at.filter((p) => apart(p, joint) > 0.55 * far)
    const palm = [0, 1, 2].map((i) => end.reduce((sum, p) => sum + p[i], 0) / (end.length || 1))
    return { up: c[0], low: c[1], last, palm: through(BIND, last * 12, end.length ? palm : joint), side: Math.sign(spot(HOME_WORLD, c[0])[0]) }
  })
  const less = (a, b) => a.map((v, i) => v - b[i]), dots = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  /** Turns a point by an angle about an axis of length 1. */
  const about = (n, angle) => {
    const c = Math.cos(angle), s = Math.sin(angle)
    return (p) => { const x = cross(n, p), m = dots(n, p) * (1 - c); return p.map((q, i) => q * c + x[i] * s + n[i] * m) }
  }

  /** Put both palms `gap` to either side of the spot `at`, seen from the body, or `k` of the way there from where the pose has them. `face` is how it will look. */
  function clasp(pose, at, gap, k, face) {
    const turned = gazing(FACE || !LOOK ? face : {})
    for (const { up, low, last, palm, side } of CLASPS) {
      const W = compose(HELD, pose), hub = spot(W, up), elbow = spot(W, low), end = through(W, last * 12, palm)
      const spread = [at[0] + side * gap, at[1], at[2]], neck = spot(W, DATA.head)
      // Some turn all of their upper body to look, and the arms with it.
      const there = ON_HEAD[up] ? less(spread, neck).map((_, i, d) => neck[i] + d[0] * turned[i] + d[1] * turned[4 + i] + d[2] * turned[8 + i]) : spread
      const goal = less(end.map((v, i) => lerp(v, there[i], k)), hub)
      const u = less(elbow, hub), v = less(end, elbow), a = Math.hypot(...u), b = Math.hypot(...v), far = Math.hypot(...goal)
      const to = goal.map((x) => x / far), need = far / (a + b), long = Math.max(clamp(need / ROUND, 1, 1.42), Math.min(need / 0.97, 1.7)), d = clamp(far / long, Math.abs(a - b) + 0.01, a + b) // it gives a little, to stay bent
      let axis = cross(u, v)
      const bent = Math.atan2(Math.hypot(...axis), dots(u, v))
      if (Math.sin(bent) < 0.03) axis = cross(to, [0, 0, -1]) // held straight: the elbow goes down
      const size = Math.hypot(...axis) || 1, n = axis.map((x) => x / size)
      const turn = Math.acos(clamp((d * d - a * a - b * b) / (2 * a * b), -1, 1)) - bent, fold = about(n, turn)
      const hand = u.map((x, i) => x + fold(v)[i]), reach = Math.hypot(...hand), from = hand.map((x) => x / reach)
      // The elbow goes outwards and down, clear of the body.
      const flat = (p) => { const m = dots(p, to); return p.map((x, i) => x - m * to[i]) }
      const now = flat(tilt(from, to, u)), out = flat([side, 0, -0.35])
      const roll = k * Math.atan2(dots(cross(now, out), to), dots(now, out)), cr = Math.cos(roll), sr = Math.sin(roll)
      const swing = (p) => {
        const q = tilt(from, to, p), x = cross(to, q), m = dots(q, to) * (long - cr)
        return q.map((v, i) => v * cr + x[i] * sr + m * to[i])
      }
      const move = (bone, bend) => {
        const o = bone * 12
        for (let j = 0; j < 4; j++) {
          let p = [W[o + j], W[o + 4 + j], W[o + 8 + j]]
          if (j === 3) p = less(p, hub)
          if (bend) p = j === 3 ? fold(less(p, u)).map((x, i) => x + u[i]) : fold(p)
          swing(p).forEach((x, i) => { W[o + i * 4 + j] = x + (j === 3 ? hub[i] : 0) })
        }
      }
      const under = DATA.parents[low]
      move(up)
      if (under !== up) move(under)
      move(low, true)
      for (const bone of [up, low]) { invert(INV, W, DATA.parents[bone] * 12); mul(pose, bone * 12, INV, 0, W, bone * 12) }
    }
  }
  const HELD = new Float32Array(LENGTH), ROUND = RIG.solid ? 0.78 : 0.92 // how nearly straight an arm may be; it has to go round a stout body

  /** Where it holds on to a thing in the pose a clip starts with: how far before it, how high, and how far its palms are apart. */
  function holdIn(clip, tight) {
    const pose = new Float32Array(LENGTH)
    sample(pose, clip, 0)
    const W = compose(HELD, pose), mouth = through(W, RIG.head * 12, MOUTH), lip = DATA.pivot - mouth[1]
    const mean = (points) => [0, 1, 2].map((i) => points.reduce((sum, p) => sum + p[i], 0) / points.length)
    if (!CLASPS.length) return { far: lip, high: mouth[2], gap: 0 }
    const palms = CLASPS.map((c) => through(W, c.last * 12, c.palm))
    if (!RIG.arms) { const [, y, z] = mean(palms); return tight ? { far: lip - 0.09, high: mouth[2] - 0.03, gap: 0 } : { far: DATA.pivot - y, high: z, gap: Math.abs(palms[0][0] - palms[1][0]) / 2 } }
    const [, y, z] = mean(CLASPS.map((c) => spot(W, c.up)))
    const long = mean(CLASPS.map((c, i) => [apart(spot(W, c.up), spot(W, c.low)) + apart(spot(W, c.low), palms[i]), 0, 0]))[0]
    const wide = Math.abs(spot(W, CLASPS[0].up)[0]), least = 0.055, high = Math.max(0.1, Math.min(z, mouth[2]) - (tight ? 0.14 : 0.06))
    // Short arms hold on further apart, where they get past the body, and are stretched if that is not enough.
    const fore = lip + 0.05 - DATA.pivot + y, drop = z - high, room = (1.4 * long) ** 2 - fore * fore - drop * drop
    const gap = clamp(wide - Math.sqrt(Math.max(0, room)), least, Math.max(least, 0.45 * wide))
    return { far: DATA.pivot - y + Math.min(fore, Math.sqrt(Math.max(0.01, (1.45 * long) ** 2 - (wide - gap) ** 2 - drop * drop))), high, gap }
  }
