  // ------------------------------------------------------------------- cat
  // What the cat does about the pointer. Where it stands is always the walker's business;
  // what it looks like comes from the walker (`clip` is null) or from a recorded clip.

  const ONCE = ['groom', 'stretch', 'meow', 'purr', 'fall'] // moves that can be asked for
  const ASLEEP = ['lie', 'sleep', 'toSide', 'side', 'toBelly', 'belly']
  const FRONT = Math.PI / 4
  const EYE = 0.15 // further than this and the iris slides out of sight
  const TEXT = 'input,textarea,[contenteditable]'

  function start(options = {}) {
    const { size = 200, coat = DATA.defaultCoat || 'black', sleepAfter = 20000, fidgets = false, drift: skid = false, hideCursor = true, force = false } = options
    const none = { active: false, play() {}, loading() {}, stop() {} }
    const fits = matchMedia('(hover: hover) and (pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!force && !fits) return none
    const unit = size / 2.45 // one floor unit on screen
    const view = createView(unit, undefined, coat)
    if (!view) return none
    const R = DATA.reach
    const cat = new Walker(), blend = new Blend()
    cat.drift = skid
    let pace = 1, worn = COATS[coat] ? coat : DATA.defaultCoat || 'black'

    // ------------------------------------------------------------ the page
    const root = document.createElement('div')
    root.setAttribute('aria-hidden', 'true')
    root.style.cssText = 'position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:2147483647;visibility:hidden'
    const fx = document.createElement('canvas')
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    const pad = 0.5 // floor units of extra room for hearts and bubbles
    fx.width = (VIEW.w + pad * 2) * unit * ratio
    fx.height = (VIEW.h + pad * 2) * unit * ratio
    fx.style.width = `${(VIEW.w + pad * 2) * unit}px`
    const dot = document.createElement('div') // a disc lying on the floor
    dot.style.cssText = `position:absolute;left:-8px;top:${-8 * SIN}px;width:16px;height:${16 * SIN}px;box-sizing:border-box;border-radius:50%;background:${CORAL};border:2px solid ${PAPER};outline:1.5px solid ${INK};will-change:transform`
    for (const el of [view.canvas, fx]) el.style.cssText += ';position:absolute;left:0;top:0;will-change:transform'
    root.append(view.canvas, dot, fx)
    const style = document.createElement('style')
    // Text fields keep the native caret cursor.
    if (hideCursor) style.textContent = `html,html *:not(${TEXT}){cursor:none!important}`
    else dot.style.display = 'none'
    document.head.append(style)
    document.body.append(root)

    // --------------------------------------------------------- the pointer
    let seen = false, outside = false
    let mx = 0, my = 0, px = 0, py = 0 // now, and one frame ago
    let fast = 0, peak = 0 // pointer speed in pixels a second, and its recent best
    let still = 0 // seconds since it last moved
    let vx = 0, vz = 0 // its velocity over the floor, smoothed, in units a second
    let drift = 0 // how far it has crept since the cat dozed off
    let left = 0, right = 0, press = null, dragging = false, native = false, lastClick = -1e9
    let swing = 0, travelled = 0, swings = [], aim = null, whirl = 0
    let toRoll = 0, sinceWheel = 1e9

    function onMove(e) {
      if (e.pointerType === 'touch') return
      if (e.type === 'pointermove') buttons(e)
      const dx = e.clientX - mx, dy = e.clientY - my, now = performance.now()
      if (dx || dy) still = 0
      drift += Math.hypot(dx, dy)
      if (press && !dragging && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) dragging = true
      if (Math.abs(dx) > 2) { // quick reversals from side to side are shaking
        const s = Math.sign(dx)
        if (s !== swing) { if (travelled > 25) swings.push(now); swing = s; travelled = 0 }
        travelled += Math.abs(dx)
      }
      if (Math.hypot(dx, dy) > 3) { // round and round is stirring
        const a = Math.atan2(dy, dx)
        if (aim !== null && Math.abs(wrap(a - aim)) < 2) whirl += wrap(a - aim)
        aim = a
      }
      mx = e.clientX
      my = e.clientY
      outside = false
      if (!seen) { seen = true; px = mx; py = my; cat.place(mx / unit - R, my / SIN / unit, 0) }
      root.style.visibility = 'visible'
      if (hideCursor) dot.style.display = e.target.closest && e.target.closest(TEXT) ? 'none' : ''
    }
    /** With one button held, pressing or letting go of another arrives only as a change on a move. */
    function buttons(e) {
      const l = e.buttons & 1, r = e.buttons & 2
      if (l && !left) { left = 1e-6; press = { x: e.clientX, y: e.clientY } } else if (!l && left) { left = 0; press = null; dragging = false }
      if (r && !right) right = 1e-6
      else if (!r) right = 0
      if (left && right) strike = ''
    }
    function onDown(e) {
      if (e.pointerType === 'touch') return
      onMove(e)
      buttons(e)
      still = 0
      const now = performance.now()
      if (e.button === 0) { strike = now - lastClick < 350 ? 'paws' : 'pawL'; lastClick = now }
      else strike = e.button === 2 ? 'pawR' : e.button === 1 ? 'paws' : ''
      if (left && right) strike = ''
    }
    function onUp() {
      left = right = 0
      press = null
      dragging = false
    }
    // A link, a picture or a file on the move belongs to the browser, which then only sends drag events.
    const onDragStart = () => { native = true; dragging = false; strike = '' }
    const onDragOver = (e) => { native = true; onMove(e) }
    const onDragEnd = () => { native = false; onUp() }
    const onDragLeave = (e) => { if (!e.relatedTarget) native = false }
    const onCancel = () => { if (!native) onUp() }
    function onWheel(e) {
      if (!seen || e.ctrlKey || !e.deltaY) return
      toRoll = clamp(toRoll + e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1), -280, 280)
      sinceWheel = 0
      still = 0
    }
    const onLeave = () => { outside = true; still = 0 }

    // ------------------------------------------------------------ the mind
    let mode = 'free', since = 0 // what it is up to, and for how long
    let clip = null, time = 0, phase = 0, back = false, spun = 0
    let strike = '', wish = '', busy = false
    let chasing = false, sprint = false, ram = false, recoil = 0, rested = 0, fidget = 4, charge = 0, caught = 0
    let edge = null, scratch = 0, kick = 0
    const feel = { pupil: 23, swirl: 0, puff: 0, attention: 1, glance: 1 } // wanted
    const felt = { pupil: new Spring(15, 0.7), swirl: new Spring(12, 1), puff: new Spring(16, 0.55), attention: new Spring(8, 1), glance: new Spring(9, 1) }
    felt.pupil.x = 23
    felt.attention.x = felt.glance.x = 1
    const face = { yaw: new Spring(14, 0.78), nod: new Spring(13, 0.8), eyeYaw: new Spring(46, 0.95), eyeNod: new Spring(46, 0.95) }
    const knock = { x: new Spring(26, 0.4), y: new Spring(26, 0.4) } // the dot, when something hits it
    let dangle = new Spring(9, 0.18), coil = 0
    let particles = []
    const spawn = (kind, x, z, life, h = 0) => particles.push({ kind, x, z, h, age: 0, life })
    cat.onStep = (x, z, paw, yaw) => options.onStep?.(x * unit, z * unit * SIN, paw, yaw)
    let dustIn = 0
    cat.onSkid = (x, z, dt) => { dustIn -= dt; if (dustIn < 0) { dustIn = 0.028; spawn('dust', x, z, 0.42) } }

    const length = () => CLIPS[clip].seconds
    const done = () => !clip || !length() || time >= length()
    const enter = (name) => { mode = name; since = 0 }

    /** Change where the pose comes from. Nothing on screen jumps; see blend.js. */
    function play(name, seconds = 0.34, reverse = false) {
      if (name === clip && !reverse) return
      if (spun) { cat.heading = wrap(cat.heading + spun); spun = 0 }
      const upright = !clip || /^(stand|sit|settle|paw|drag|groom|stretch|meow|purr)/.test(clip)
      if (!name && upright) cat.adopt(cat.x, cat.z, cat.heading, blend.shown)
      else if (!name) cat.place(cat.x, cat.z, cat.heading)
      else { cat.speed = cat.push = cat.spinning = 0; cat.air = cat.whip = cat.grip = null }
      blend.cut(seconds)
      clip = name
      time = phase = 0
      back = reverse
    }
    /** Have the walker do something this frame. */
    function go(dt, how) {
      if (clip) play(null)
      cat.steer(dt, { x: mx / unit, z: my / SIN / unit, ...how })
    }
    const hold = (dt) => go(dt, { far: false, face: cat.heading })

    function step(dt) {
      since += dt
      time += dt
      still += dt
      sinceWheel += dt
      if (left) left += dt
      if (right) right += dt
      whirl *= Math.exp(-0.5 * dt)
      const speed = Math.hypot(mx - px, my - py) / dt
      const ease = 1 - Math.exp(-11 * dt)
      vx += ((mx - px) / unit / dt - vx) * ease
      vz += ((my - py) / SIN / unit / dt - vz) * ease
      px = mx
      py = my
      fast += (speed - fast) * (1 - Math.exp(-18 * dt))
      peak = Math.max(fast, peak * Math.exp(-4 * dt))
      const now = performance.now()
      swings = swings.filter((t) => now - t < 1100)

      const dx = mx / unit - cat.x, dz = my / SIN / unit - cat.z
      const dist = Math.hypot(dx, dz), toDot = Math.atan2(dz, dx), off = wrap(toDot - cat.heading)
      const w = cat.want
      for (const k in w) w[k] = 0
      Object.assign(feel, { pupil: 23, swirl: 0, puff: 0, attention: 1, glance: 1 })

      // --- things that must run their course
      if (ASLEEP.includes(clip)) {
        feel.attention = 0
        const roused = drift > 6 || strike || wish || busy || native || sinceWheel < 0.2
        if (roused && clip !== 'lie') { enter('startle'); strike = wish = ''; toRoll = 0; sinceWheel = 1e9; return startle(dt) }
        if (roused) play(null, 0.4)
        else return doze()
      }
      if (mode === 'startle') return startle(dt)
      if (mode === 'dizzy') return dizzy(dt)
      const grabbed = dragging || native || (left && right)
      if (clip === 'fall' && !done()) {
        feel.attention = 0
        feel.swirl = time > 1 ? 1 : 0
        cat.heading = wrap(cat.heading + clamp(wrap(FRONT - cat.heading), -2.6 * dt, 2.6 * dt)) // land belly to the viewer
        still = 0
        return
      }
      if (/^paw/.test(clip || '') && !done() && !grabbed && !(clip === 'pawL' && left > 0.24)) return

      // --- being played with
      if (Math.abs(whirl) > TAU * 2) { whirl = 0; swings = []; strike = ''; enter('free'); return play('fall', 0.3) }
      if (swings.length >= 7) { swings = []; whirl = 0; strike = ''; enter('dizzy'); return dizzy(dt) }
      if (swings.length >= 3 && now - swings[swings.length - 1] > 260) { swings = []; if (dist < R * 3) wish = 'purr' }
      if (sinceWheel < 1e8 && !grabbed) return roll(dt)
      if (clip === 'curl' && back && !done()) return
      if (native) return carry(dt, dist)
      caught = 0
      if (left && right) return bite(dt, dist, off)
      if (left > 0.24 && !dragging && (mode === 'press' || dist < R * 1.3)) return pressed(dt, dist)
      if (mode === 'press' || mode === 'bite') { // let go
        cat.grip = null
        if (mode === 'press' && charge > 0.3 && !dragging) cat.leap(1.5 + 1.5 * charge, 0)
        charge = 0
        enter('free')
      }
      if (dragging && (clip === 'drag' || dist < 5)) return pull(dt, dx, dz, dist)
      if (atEdge(dt)) return
      if (mode === 'pounce') return pounce(dt, dist, toDot)
      if (mode !== 'free') enter('free')
      free(dt, dist, toDot, off)
    }

    function free(dt, dist, toDot, off) {
      const w = cat.want, s = Math.abs(cat.speed)
      w.plane = smooth(6.2, 9, s)
      feel.pupil = 23 + 4 * smooth(3, 8, s)
      if (cat.air) return go(dt, {})
      if (recoil > 0) { recoil -= dt; return hold(dt) }

      const calm = !cat.moving && s < 0.1
      if (calm) rested += dt
      // Gone in a flash: gather, wiggle, spring.
      const bolted = rested > 0.8 && peak > 1500 && !strike
      if (bolted && dist <= 3 && dist > R * 1.95 && still < 0.06) return hold(dt) // taken aback: how far will it go?
      if (bolted && dist > 3) { rested = 0; enter('pounce'); return pounce(dt, dist, toDot) }

      // Near enough, it only follows with its eyes and head; after a while it shuffles into place.
      const lazy = still > 1.1
      const far = dist > R * (chasing || strike ? 1.05 : lazy ? 1.4 : 1.95)
      chasing = far
      if (far) {
        rested = 0
        // The pointer stopped dead in front of a cat at full tilt.
        if (!ram && still > 0.05 && still < 0.4 && s > 5.2 && dist < 5.5 && Math.abs(off) < 0.35) ram = true
        if (still < 0.03 || Math.abs(off) > 0.8) ram = false
        // A chase, not a leash: once it is well behind it commits to a sprint, heads for where the
        // pointer is going rather than where it is, and only eases off when it has caught up.
        const gap = dist - R, flee = Math.hypot(vx, vz)
        sprint = sprint ? gap > 0.45 : gap > 2.3
        const lead = Math.min(0.24, (0.45 * dist) / Math.max(flee, 0.01)) * smooth(1.2, 3, dist)
        w.crouch = 0.42 * smooth(4.5, 8.5, s)
        return go(dt, { x: mx / unit + vx * lead, z: my / SIN / unit + vz * lead, short: R, bold: ram, atLeast: sprint ? clamp(flee * 1.12 + 2, 5.8, TOP) : 0 })
      }
      sprint = false
      if (ram) {
        if (dist < 0.53 || s < 3) {
          ram = false
          if (s > 3) {
            cat.bump()
            recoil = 0.42
            knock.x.v += Math.cos(cat.heading) * 420
            knock.y.v += Math.sin(cat.heading) * 420 * SIN
            spawn('hit', cat.x + Math.cos(cat.heading) * 0.6, cat.z + Math.sin(cat.heading) * 0.6, 0.32, 0.25)
          }
        } else return go(dt, { short: 0.2, bold: true })
      }

      if (strike) {
        if (dist < R * 0.88) return go(dt, { far: false, reverse: true })
        if (Math.abs(off) > 0.08 && s < 1) return go(dt, { far: false, face: toDot })
        if (s > 1) return hold(dt)
        rested = 0
        const name = strike
        strike = ''
        return play(name, 0.16)
      }

      const middle = clip && length() && !CLIPS[clip].loop && !done() // part way through a one-off move
      if (middle) { feel.attention = clip === 'settle' ? 1 : 0; feel.glance = clip === 'purr' ? 0.7 : 1; if (still > 0.02) { fidget = still + 4; return } }
      if (clip === 'settle' && done()) play('sit', 0.25)

      const sitting = clip === 'sit'
      if (Math.abs(off) > (sitting ? 1.5 : cat.moving || lazy ? 0.35 : 1.05) && dist > R * 0.45 && !wish && still < 3) return go(dt, { far: false, face: toDot })
      if (wish || busy || still > Math.min(fidget, sleepAfter / 1000)) return idle(dt)
      fidget = 4
      if (!sitting) hold(dt)
    }

    /** Nothing going on: sit, fidget, and in the end lie down. Always turned to the viewer. */
    function idle(dt) {
      const bed = still > sleepAfter / 1000 && !busy && !wish
      const front = bed || Math.cos(cat.heading) >= 0 ? FRONT : Math.PI - FRONT
      if (clip !== 'sit' && (cat.moving || Math.abs(wrap(front - cat.heading)) > 0.06)) return go(dt, { far: false, face: front })
      if (clip === 'sit' && bed && Math.abs(wrap(front - cat.heading)) > 0.06) return go(dt, { far: false, face: front })
      if (wish) {
        const name = wish
        if (name === 'groom' && clip !== 'sit') return clip === 'settle' ? undefined : play('settle')
        wish = ''
        still = Math.max(0.2, Math.min(still, 1))
        return play(name)
      }
      if (bed) { drift = 0; return play('lie', 0.5) }
      if (clip !== 'sit') return play('settle')
      if (!busy && fidgets && still > fidget) {
        fidget = still + 4 + Math.random() * 4
        return play(['groom', 'stretch', 'meow'][Math.floor(Math.random() * 3)])
      }
      if (still > fidget) fidget = still + 4
    }

    /** Deeper and deeper: curled up, on its side, belly up. */
    function doze() {
      if (clip === 'lie' && done()) { drift = 0; play('sleep', 0.5) } else if (clip === 'sleep' && time > 8) play('toSide', 0.5)
      else if (clip === 'toSide' && done()) play('side', 0.5)
      else if (clip === 'side' && time > 9) play('toBelly', 0.5)
      else if (clip === 'toBelly' && done()) play('belly', 0.5)
    }

    /** Woken: up in the air with every hair on end, then rather embarrassed. */
    function startle(dt) {
      if (clip) {
        play(null, 0.26)
        cat.leap(3.1, 0)
        spawn('shock', cat.x, cat.z, 0.7, 1.75)
      }
      const t = since, w = cat.want
      const fright = t < 0.95 ? 1 : 0
      w.arch = fright
      w.tailUp = fright
      w.plane = 0.75 * fright
      w.tense = 0.5 * fright
      feel.puff = t < 0.8 ? 1 : 0
      feel.pupil = t < 1.1 ? 10 : 20
      hold(dt)
      drift = 0
      rested = 0
      if (t > 1.7) enter('free')
    }

    function dizzy(dt) {
      cat.want.sway = since < 2.3 ? 1 : 0
      cat.want.plane = 0.4
      feel.swirl = since < 2.6 ? 1 : 0
      feel.attention = 0
      swings = []
      whirl = strike = 0
      strike = ''
      const a = Math.PI / 2 + 1.1 * Math.sin(since * 2.9) // reeling about, towards the viewer
      if (since < 2.2 && Math.abs(cat.speed) < 2) go(dt, { x: cat.x + Math.cos(a) * 1.5, z: cat.z + Math.sin(a) * 1.5, slow: 0.75 })
      else hold(dt)
      if (since > 2.9) { rested = 0; enter('free') }
    }

    function pounce(dt, dist, toDot) {
      const w = cat.want
      if (dist < R * 1.9) return enter('free')
      w.crouch = 1
      w.wag = since > 0.16 ? 1 : 0
      feel.pupil = 30
      go(dt, { far: false, face: toDot })
      if (since > 0.72 && Math.abs(wrap(toDot - cat.heading)) < 0.3) {
        cat.heading = toDot
        cat.leap(3.2, clamp(dist * 2, 5, 8.5))
        chasing = true
        enter('free')
      }
    }

    /** One paw on the dot, winding up for as long as the button is down. */
    function pressed(dt, dist) {
      if (mode !== 'press') { enter('press'); strike = '' }
      const w = cat.want, x = mx / unit, z = my / SIN / unit
      charge = clamp((left - 0.24) / 1.5, 0, 1)
      w.lean = 0.75
      w.crouch = 0.35 + 0.65 * charge
      w.tense = charge * charge
      w.wag = 0.22 * charge
      feel.pupil = 23 + 7 * charge
      if (dist > R * 1.25 || dist < R * 0.7) cat.grip = null
      go(dt, { short: R, far: dist > R * 1.08, face: dist > R * 1.08 ? null : cat.heading })
      cat.grip = { FL: [cat.x + (x - cat.x) * 0.86, cat.z + (z - cat.z) * 0.86] }
    }

    /** Both paws round the dot, chewing. */
    function bite(dt, dist, off) {
      if (mode !== 'bite') { enter('bite'); strike = '' }
      if (dist > R * 1.6) { cat.grip = null; return go(dt, { short: R }) }
      const w = cat.want, c = Math.cos(cat.heading), s = Math.sin(cat.heading), x = mx / unit, z = my / SIN / unit
      w.lean = 1
      w.crouch = 0.75
      w.chew = 1
      w.plane = 0.45
      w.wag = 0.12
      feel.pupil = 29
      feel.attention = 0.35
      go(dt, { short: R * 0.9, far: dist > R * 1.12, face: dist > R * 1.12 ? null : cat.heading + clamp(off, -0.5, 0.5) })
      const [gx, gz] = [cat.x + (x - cat.x) * 0.86, cat.z + (z - cat.z) * 0.86]
      cat.grip = { FL: [gx + s * 0.075, gz - c * 0.075], FR: [gx - s * 0.075, gz + c * 0.075] }
      kick -= dt
      if (kick < 0 && since > 0.5) { // the hind paws have a go as well
        kick = 0.15
        const p = cat.paws[Math.floor(since / 0.15) % 2 ? 'HL' : 'HR']
        if (p.swing < 0) cat.lift(p)
      }
    }

    /** Run along with a file in the mouth. */
    function carry(dt, dist) {
      if (mode !== 'carry') { enter('carry'); cat.grip = null; strike = '' }
      if (dist < 1) caught = Math.min(1, caught + dt * 6)
      const w = cat.want
      w.chin = caught
      w.jaw = caught ? 0.16 : 0.7 * smooth(2.2, 1, dist)
      w.plane = smooth(6.2, 9, Math.abs(cat.speed)) * 0.8
      go(dt, { short: 0.56, far: dist > 0.56 * (chasing ? 1.05 : 1.5), atLeast: dist > 1.5 ? clamp(Math.hypot(vx, vz) * 1.12 + 2.5, 5, TOP) : 0 })
      chasing = dist > 0.56 * 1.05 && cat.moving
      if (!dragging && !native) enter('free')
    }

    /** Hang on to the dot and be pulled along behind it, like a trailer. */
    function pull(dt, dx, dz, dist) {
      if (clip !== 'drag') { play('drag', 0.24); strike = '' }
      enter('free')
      if (dist > 0.02) cat.heading = wrap(cat.heading + wrap(Math.atan2(dz, dx) - cat.heading) * (1 - Math.exp(-26 * dt)))
      const move = (dist - R) * (1 - Math.exp(-22 * dt))
      cat.x += Math.cos(cat.heading) * move
      cat.z += Math.sin(cat.heading) * move
      phase = (phase + clamp(move / CLIPS.drag.stride, -6 * dt, 6 * dt) + 1) % 1
    }

    /** Lying across the scroll, it rolls over and over as the floor goes by underneath. */
    function roll(dt) {
      feel.attention = 0
      if (!clip && Math.abs(cat.speed) > 1.2) return hold(dt)
      if (clip !== 'curl' && clip !== 'ball') { cat.grip = null; enter('free'); play('curl', 0.22) }
      const side = Math.cos(cat.heading) < 0 ? -1 : 1, lie = side < 0 ? Math.PI : 0, round = CLIPS.ball.round * unit
      cat.heading = wrap(cat.heading + clamp(wrap(lie - cat.heading), -14 * dt, 14 * dt))
      if (clip === 'curl') {
        if (back) { back = false; time = Math.max(0, length() - time) }
        if (!done()) return
        play('ball', 0.12)
      }
      const most = 2.4 * dt * round * SIN // turning faster than this is only a blur
      const part = clamp(toRoll * (1 - Math.exp(-14 * dt)), -most, most)
      toRoll -= part
      phase += (side * part) / SIN / round
      if (sinceWheel > 0.28 && Math.abs(toRoll) < 6) { // finish the turn, then unroll
        toRoll = 0
        const rest = Math.round(phase) - phase
        phase += clamp(rest, -1.8 * dt, 1.8 * dt)
        if (Math.abs(rest) < 0.004) { sinceWheel = 1e9; still = 0; play(null, 0.42) }
      }
    }

    /** At the edge of the window it puts its paws up on it, and looks after the pointer. */
    function atEdge(dt) {
      const near = [['right', innerWidth - mx], ['left', mx], ['bottom', innerHeight - my], ['top', my]].sort((a, b) => a[1] - b[1])[0]
      const keep = edge && edge.side === near[0] ? 26 : 9
      if (!outside && near[1] > keep) {
        if (edge) { edge = null; cat.grip = null; if (mode === 'edge') enter('free') }
        return false
      }
      const side = near[0]
      const n = { right: 0, left: Math.PI, bottom: Math.PI / 2, top: -Math.PI / 2 }[side]
      const c = Math.cos(n), s = Math.sin(n)
      const up = side === 'bottom' ? 0 : 0.48 // how high the paws go
      const [W, H] = [innerWidth / unit, innerHeight / SIN / unit]
      // Where paws at that height appear to touch the edge.
      const ex = side === 'right' ? W - 0.06 : side === 'left' ? 0.06 : clamp(mx / unit, 0.6, W - 0.6)
      const ez = side === 'bottom' ? H - 0.1 : side === 'top' ? (up * COS) / SIN + 0.12 : clamp(my / SIN / unit, 1.9, H - 0.3)
      const [sx, sz] = [ex - c * 0.5, ez - s * 0.5]
      const gap = Math.hypot(sx - cat.x, sz - cat.z)
      if (mode !== 'edge' || edge?.side !== side) { enter('edge'); edge = { side, there: false }; cat.grip = null; strike = '' }
      const w = cat.want
      if (gap > (edge.there ? 0.32 : 0.1)) {
        edge.there = false
        cat.grip = null
        w.plane = smooth(6.2, 9, Math.abs(cat.speed))
        go(dt, { x: sx, z: sz })
        return true
      }
      edge.there = true
      go(dt, { far: false, face: n })
      if (Math.abs(wrap(n - cat.heading)) > 0.25 || Math.abs(cat.speed) > 0.5) return true
      scratch += dt
      const pawing = (k) => (scratch % 1.5 > k && scratch % 1.5 < k + 0.35 ? 0.1 : 0)
      const risen = side === 'bottom' || cat.mood.rear.x > 0.55 // up on its hind legs first, then the paws
      cat.grip = risen ? { FL: [ex + s * 0.12, ez - c * 0.12, up + pawing(0.5)], FR: [ex - s * 0.12, ez + c * 0.12, up + pawing(1)] } : null
      if (side === 'bottom') { w.lean = 0.6; w.crouch = 0.4 } else w.rear = 1
      still = Math.min(still, 1)
      return true
    }

    // ------------------------------------------------------------ on screen
    let blink = 2, last = 0, raf = 0, dirty = false, stood = 0
    const pose = new Float32Array(LENGTH)

    function lookAt(dt) {
      const dx = mx / unit - cat.x, dz = my / SIN / unit - cat.z
      const dist = Math.hypot(dx, dz), h = cat.heading + spun
      const a = felt.attention.x, off = wrap(Math.atan2(dz, dx) - h)
      const notice = a * (1 - smooth(2.1, 2.9, Math.abs(off))) * smooth(0.1, 0.35, dist)
      const turn = clamp(off, -1.3, 1.3) * 0.74 * notice
      // In profile, and with nothing to look at to the side, the face turns a little to the viewer.
      const glance = 0.74 * Math.cos(h) * felt.glance.x * (1 - 0.65 * Math.min(1, Math.abs(turn) * 1.4))
      const down = Math.atan2(0.82, Math.max(0.12, dist - 0.3))
      const nod = -0.087 + clamp((down - 0.85) * 0.42, -0.2, 0.26) * notice
      const yaw = face.yaw.to(turn + glance, dt), tip = face.nod.to(nod, dt)
      return {
        yaw, nod: tip,
        eyeYaw: face.eyeYaw.to(clamp((off - yaw) * 0.6, -EYE, EYE) * notice, dt),
        eyeNod: face.eyeNod.to(clamp((down - 0.75 - tip) * 0.25, -0.09, 0.09) * notice, dt),
      }
    }

    function tick(now) {
      raf = requestAnimationFrame(tick)
      const dt = Math.min(0.05, (now - last) / 1000) * pace
      last = now
      if (!seen || !dt) return
      step(dt)

      let u = 0
      if (clip) {
        const c = CLIPS[clip]
        u = !c.seconds ? phase : c.loop ? (time / c.seconds) % 1 : clamp(time / c.seconds, 0, 1)
        if (back) u = 1 - u
        const lean = Math.cos(cat.heading) < 0 && clip !== 'fall' ? -1 : 1
        spun = sample(pose, clip, u) * lean
        cat.soften(dt, 0, 0) // its springs go on settling meanwhile
        blend.apply(pose, dt)
      } else {
        stood += dt / CLIPS.stand.seconds
        sample(pose, 'stand', stood)
        cat.pose(pose, dt, blend)
      }
      blend.keep(pose, dt)

      blink -= dt
      if (blink < -0.17) blink = 1.6 + Math.random() * 4
      const awake = !clip || clip === 'sit'
      if (blink < 0 && awake && mode !== 'startle' && mode !== 'dizzy') shutEyes(pose, Math.sin((-blink / 0.17) * Math.PI))
      for (const k in felt) felt[k].to(feel[k], dt)
      coil += dt * 0.9 * pace
      const head = view.draw(pose, cat.heading + spun, lookAt(dt), {
        shut: shutness(pose), pupil: clamp(felt.pupil.x, 8, 31), swirl: clamp(felt.swirl.x, 0, 1.02), coil, puff: Math.max(0, felt.puff.x),
      })
      if (!head) return
      const [ox, oy] = [cat.x * unit, cat.z * unit * SIN]
      const [l, t] = [ox - VIEW.x * unit, oy - VIEW.y * unit]
      view.canvas.style.transform = `translate(${l}px,${t}px)`
      const kx = knock.x.to(0, dt), ky = knock.y.to(0, dt), flat = mode === 'press' || mode === 'bite' ? 0.8 : 1
      dot.style.transform = `translate(${mx + kx}px,${my + ky}px) scale(${2 - flat},${flat})`
      const covered = ASLEEP.includes(clip) && Math.hypot(mx / unit - cat.x, my / SIN / unit - cat.z) < 1.1
      dot.style.opacity = covered || caught > 0.5 ? 0 : 1 // it would sit on the sleeping face

      particles = particles.filter((p) => (p.age += dt) < p.life)
      const hang = dangle.to(clamp(-cat.push * 0.02 - cat.spinning * 0.05, -0.6, 0.6), dt)
      const named = mode === 'dizzy' ? 'dizzy' : clip
      const showy = busy || particles.length || caught || ['sleep', 'side', 'belly', 'purr', 'fall', 'meow', 'dizzy', 'pawL', 'pawR', 'paws'].includes(named)
      if (!showy && !dirty) return
      const g = fx.getContext('2d')
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, fx.width, fx.height)
      dirty = showy
      if (!showy) return
      const s = (unit * ratio) / FINE
      g.setTransform(s, 0, 0, s, (VIEW.x + pad) * unit * ratio, (VIEW.y + pad) * unit * ratio)
      effects(g, named, cat.heading, u, now / 1000, head, busy)
      bits(g, particles.map((p) => ({ ...p, x: (p.x - cat.x) * FINE, y: ((p.z - cat.z) * SIN - p.h * COS) * FINE })))
      if (caught) paperIn(g, head.mouth.x * FINE, head.mouth.y * FINE, hang * (Math.cos(cat.heading) < 0 ? -1 : 1), 0.4 + 0.6 * caught)
      fx.style.transform = `translate(${l - pad * unit}px,${t - pad * unit}px)`
    }

    const events = [['pointermove', onMove], ['pointerdown', onDown], ['pointerup', onUp], ['pointercancel', onCancel], ['wheel', onWheel],
      ['dragstart', onDragStart], ['dragover', onDragOver], ['dragend', onDragEnd], ['drop', onDragEnd], ['dragleave', onDragLeave]]
    for (const [n, f] of events) addEventListener(n, f, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)
    last = performance.now()
    raf = requestAnimationFrame(tick)

    return {
      active: true,
      get state() {
        return { mode, clip: clip || cat.gait, x: cat.x * unit, y: cat.z * unit * SIN, heading: Math.round((cat.heading * 180) / Math.PI), speed: Math.round(cat.speed * unit) }
      },
      /** For tests: the pose on screen. */
      get shown() { return blend.shown },
      get paws() { return LEGS.map((n) => `${n}${cat.paws[n].swing.toFixed(2)}/${(cat[n]?.k || 1).toFixed(2)}`).join(' ') + (cat.whip ? ` whip ${cat.whip.planted}` : '') + (cat.air ? ' air' : '') },
      /** black, white or tuxedo */
      get coat() { return worn },
      set coat(v) { if (COATS[v]) view.wear((worn = v)) },
      /** Whether sharp turns at speed are taken as a skid. */
      get drift() { return cat.drift },
      set drift(v) { cat.drift = !!v },
      /** 1 is real time; smaller is slow motion. */
      get pace() { return pace },
      set pace(v) { pace = clamp(v, 0, 2) },
      /** Ask for a move: groom, stretch, meow, purr or fall. It is played as soon as the cat is free. */
      play(name) { if (ONCE.includes(name)) wish = name },
      /** Sit with a spinner over the head while the page is working. */
      loading(on = true) { busy = !!on; dirty = true },
      stop() {
        cancelAnimationFrame(raf)
        for (const [n, f] of events) removeEventListener(n, f)
        document.documentElement.removeEventListener('pointerleave', onLeave)
        view.dispose()
        root.remove()
        style.remove()
      },
    }
  }

  window.StickerCat = { start, coats: Object.keys(COATS), createView, sample, effects, shutness, clips: CLIPS, size: LENGTH, ready: skinReady, Walker, Blend, VIEW, SIN, FINE }
