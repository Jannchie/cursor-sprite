  // ------------------------------------------------------------------- cat
  // What the cat does about the pointer. Where it stands is always the walker's business;
  // what it looks like comes from the walker (`clip` is null) or from a recorded clip.

  const MOVES = [...new Set(['left', 'middle', 'right', 'roll', 'dizzy', 'sleep', 'purr', 'fall', ...STYLE.moves])]
  const ASLEEP = ['lie', 'sleep', 'toSide', 'side', 'toBelly', 'belly']
  const FRONT = Math.PI / 4
  const EYE = 0.15 // further than this and the iris slides out of sight
  const TEXT = 'input,textarea,[contenteditable]'

  // How a click is answered, by button. Every blow falls on the same spot, but no two in a row get there the same way:
  // `arc` is how far the paw is swung up and out on its way, `twist` how far the body winds up for it, in degrees, `curve`
  // how far it flies round, `high` how far it hops, `wind` the least time it takes, `tilt` how the head goes over
  // afterwards, and `way` which way round it turns. A model may have clips of its own for them: pawL2, pawL3 and so on.
  const BLOWS = {
    paw: [{ high: 0.02, tilt: 8 }, { arc: [75, 8], high: 0.12, tilt: -10, wind: 0.17 }, { arc: [12, 80], twist: 30, curve: 0.14, tilt: 6, wind: 0.17 }, { arc: [-22, 40], twist: -26, curve: -0.12, tilt: -6, wind: 0.15 }],
    paws: [{ high: 0.14, tilt: 7 }, { arc: [70, 0], high: 0.44, pace: 0.92 }, { arc: [15, 65], high: 0.2, tilt: -9, wind: 0.18 }],
    pawSpin: [{ high: 0.2, tilt: 7, way: 1 }, { arc: [10, 60], high: 0.24, tilt: -7, way: -1 }, { arc: [65, 0], high: 0.42, tilt: 11, way: 1, pace: 0.92 }],
  }
  /** One of n ways, but not the one that came last. */
  const another = (n, last) => (last === undefined ? Math.floor(Math.random() * n) : (last + 1 + Math.floor(Math.random() * (n - 1))) % n)
  const FOURFOOTED = 'FL' in RIG.legs
  const HIDE = CLIPS.hide ? 'hide' : 'sit' // how it looks away; a model need not have a move for it
  const PULLED = holdIn('drag'), CARRIED = holdIn('stand', true) // where it has hold of what it is dragged by, and of a file
  const secrets = new WeakSet()
  /** The field the focus is in, if what is typed there is a secret. It stays one when the page shows its text. Nothing is read from it. */
  function secretField() {
    if (!document.hasFocus()) return null
    let at = document.activeElement
    while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement
    if (at?.localName !== 'input') return null
    if (at.type === 'password' || /\b(current|new)-password\b/.test(at.autocomplete)) secrets.add(at)
    return secrets.has(at) ? at : null
  }

  // Every cat adds the coats it has to those of the page, so that a crowd can be made of cats from several files.
  const kind = { single, createView, sample, shutness, reach: DATA.reach, clips: CLIPS, size: LENGTH, Walker, Blend, Soft, Apart }
  if (!DATA.foreign) for (const c of PAINT ? [PLAIN] : ['black', 'white', 'tuxedo']) CLAN[c] = kind
  if (!DATA.foreign && PAINT) Object.defineProperty(CLAN, 'kimera', { value: kind, configurable: true }) // its name up to 0.1.6; not listed

  /** The engine that draws a coat, if it is on the page; what follows a # is the coat's colour. */
  const kinOf = (coat) => CLAN[String(coat).split('#')[0]]

  /** The coats of those that come along with one, if its model file brings any. */
  const friendsOf = (coat) => kinOf(coat)?.friends || []
  const HABIT = DATA.habit // what it does of itself now and then when nothing is going on

  /** One cat, or with `count` a crowd of them; see crowd below. */
  const start = (options = {}) => (options.count === undefined && !(options.friends && friendsOf(options.coat).length) ? (kinOf(options.coat)?.single || single)(options) : crowd(options))

  /** `stage` is what a cat in a crowd shares with the others. */
  function single(options, stage = null) {
    const { size = 200, coat = PLAIN, sleepAfter = 20000, dizzyAfter = 2, fidgets = true, footprints = false, shy: modest = true, drift: skid = false, hideCursor = false, contextMenu = false, force = false } = options
    const none = { active: false, moves: [], play() {}, loading() {}, lookAway() {}, stop() {} }
    const fits = matchMedia('(hover: hover) and (pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!force && !fits) return none
    const unit = unitOf(size)
    let ratio = density()
    let view = stage ? stage.view(coat) : createView(unit, ratio, coat)
    if (!view) return none
    const R = DATA.reach
    const cat = new Walker(), blend = new Blend(), soft = new Soft(), clear = new Apart()
    cat.drift = skid
    let giddy = dizzyAfter > 0 ? dizzyAfter : Infinity // circles round it until it topples; never at 0
    let pace = 1, worn = coatOf(coat) ? coat : PLAIN

    // ------------------------------------------------------------ the page
    const root = stage?.root || document.createElement('div')
    root.setAttribute('aria-hidden', 'true')
    root.style.cssText = 'position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:2147483647;visibility:hidden'
    const fx = document.createElement('canvas')
    const pad = 0.5 // floor units of extra room for hearts and bubbles
    const dot = document.createElement('div') // a disc lying on the floor
    dot.style.cssText = `position:absolute;left:-8px;top:${-8 * SIN}px;width:16px;height:${16 * SIN}px;box-sizing:border-box;border-radius:50%;background:${CORAL};border:2px solid ${PAPER};outline:1.5px solid ${INK};will-change:transform`
    const LAID = ';position:absolute;left:0;top:0;will-change:transform'
    for (const el of [view.canvas, fx]) el.style.cssText += LAID
    const shade = document.createElement('div') // where it will come down, seen only while it is in the air
    shade.style.cssText = `position:absolute;left:${-0.42 * unit}px;top:${-0.42 * SIN * unit}px;width:${0.84 * unit}px;height:${0.84 * SIN * unit}px;border-radius:50%;background:${INK};opacity:0;will-change:transform`
    // Marks on the floor: under the cat, and left where they were made when it goes, so each has a small
    // canvas of its own. Nothing is drawn or cleared while there are none.
    const MARK = { w: 2.4, h: 2, life: 0.3 }
    const marks = Array.from({ length: stage ? 3 : 6 }, () => {
      const c = document.createElement('canvas')
      c.style.cssText = 'position:absolute;left:0;top:0;display:none'
      root.append(c)
      return { c, age: 9 }
    })
    root.append(shade, view.canvas, dot, fx)
    function cut() { // the canvases, to the pixels of the screen
      for (const [c, w, h] of [[fx, VIEW.w + pad * 2, VIEW.h + pad * 2], ...marks.map((k) => [k.c, MARK.w, MARK.h])]) {
        const [wide, high] = [whole(w * unit, ratio), whole(h * unit, ratio)]
        c.width = Math.round(wide * ratio)
        c.height = Math.round(high * ratio)
        c.style.width = `${wide}px`
        c.style.height = `${high}px`
      }
    }
    cut()
    /** The page was zoomed or moved to another screen: draw at the new size instead of stretching the old. */
    function refit() {
      const was = view, next = stage ? stage.view(worn) : createView(unit, density(), worn)
      if (!next) return
      ratio = density()
      view = next
      view.canvas.style.cssText += LAID
      was.canvas.replaceWith(view.canvas)
      if (!stage) was.dispose()
      cut()
      dirty = true
    }
    const style = document.createElement('style')
    // Text fields keep the native caret cursor.
    if (stage && !stage.first) dot.style.display = 'none'
    else if (hideCursor) style.textContent = `html,html *:not(${TEXT}){cursor:none!important}`
    else dot.style.display = 'none' // the disc only stands in for a pointer that is not there
    document.head.append(style)
    if (!stage) document.body.append(root)
    else for (const [el, layer] of [[shade, 1], [dot, 1], [fx, 1e6]]) el.style.zIndex = layer

    // --------------------------------------------------------- the pointer
    let seen = false, outside = false
    let hx = 0, hy = 0, px = 0, py = 0 // now, and one frame ago
    let mx = 0, my = 0 // what the cat goes by: the pointer, or in a crowd a point of its own near it
    let dazed = false // along with the one it follows
    let fast = 0, peak = 0 // pointer speed in pixels a second, and its recent best
    let still = 0 // seconds since it last moved
    let vx = 0, vz = 0 // its velocity over the floor, smoothed, in units a second
    let drift = 0 // how far it has crept since the cat dozed off
    let left = 0, right = 0, press = null, dragging = false, native = false, other = false // other: which paw's turn it is
    let swung = 0, travelled = 0, swings = [], aim = null, whirl = 0, turnless = 0 // turned about the cat so far, and since when it has not turned on
    let toRoll = 0, sinceWheel = 1e9, tumble = 0, shaking = 0 // tumble: turns a second
    const squash = new Spring(19, 0.4) // flatter and longer than it is

    function appear() {
      seen = true
      px = mx = hx
      py = my = hy
      const [x, z, heading] = stage?.entry(hx / unit, hy / SIN / unit) || [hx / unit - R, hy / SIN / unit, 0]
      cat.place(x, z, heading)
    }
    const mine = () => !stage || stage.leads() // in a crowd only one plays with the pointer
    function onMove(e) {
      if (e.pointerType === 'touch') return
      if (e.type === 'pointermove') buttons(e)
      const dx = e.clientX - hx, dy = e.clientY - hy, now = performance.now()
      if (dx || dy) still = 0
      drift += Math.hypot(dx, dy)
      if (press && !dragging && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) dragging = true
      if (Math.abs(dx) > 2) { // quick reversals from side to side are shaking
        const s = Math.sign(dx)
        if (s !== swung) { if (travelled > 25) swings.push(now); swung = s; travelled = 0 }
        travelled += Math.abs(dx)
      }
      if (Math.hypot(dx, dy) > 3) { // round and round is stirring
        const a = Math.atan2(dy, dx)
        if (aim !== null && Math.abs(wrap(a - aim)) < 2) { whirl += wrap(a - aim); turnless = 0 }
        aim = a
      }
      hx = e.clientX
      hy = e.clientY
      outside = false
      if (!seen) appear()
      root.style.visibility = 'visible'
      if (hideCursor && (!stage || stage.first)) dot.style.display = inText(e) ? 'none' : ''
    }
    /** Whether an event is meant for something one can type in, inside a component's shadow as well. */
    const inText = (e) => { const t = e.composedPath()[0] || e.target; return !!(t.isContentEditable || t.closest?.(TEXT)) }
    /** With one button held, pressing or letting go of another arrives only as a change on a move. */
    function buttons(e) {
      const l = mine() && e.buttons & 1, r = mine() && e.buttons & 2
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
      if (!mine()) return
      if (!inText(e)) mark('tap', hx / unit, hy / SIN / unit)
      tapped = performance.now()
      spot = { x: hx, y: hy }
      click(e.button)
      if (left && right) strike = ''
    }
    /** One paw after the other, both at once, or once round: each button has a move of its own. */
    function click(button) {
      if (button === 0) other = !other
      const blow = ['paw' + (other ? 'L' : 'R'), 'paws', 'pawSpin'][button]
      if (!strike) strike = blow
      else if (blow && blows.length < 2) blows.push(blow)
    }
    function onUp() {
      left = right = 0
      press = null
      dragging = false
    }
    // The right button has a blow of its own, and the page's menu would open on top of it. Fields keep
    // theirs for pasting; so do the keyboard's menu key, a long press, and Shift for whoever needs it.
    function onMenu(e) {
      const mouse = e.pointerType ? e.pointerType === 'mouse' : e.button === 2
      if (contextMenu || !mouse || e.shiftKey || inText(e)) onUp() // the menu swallows the button's release
      else e.preventDefault()
    }
    // A link, a picture or a file on the move belongs to the browser, which then only sends drag events.
    const onDragStart = () => { native = mine(); dragging = false; strike = '' }
    const onDragOver = (e) => { native = mine(); onMove(e) }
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
    let opening = null, closing = null // the way into a move and out of it, if the model has one: { name, time }
    let clip = null, time = 0, phase = 0, back = false, spun = 0, facing = 0, mirrored = false // facing: how far a clip has turned it to the viewer, whom it then looks at
    let strike = '', wish = '', busy = false
    const blows = [] // that are to follow the strike
    let flair = {}
    const lately = {} // the way and the clip that came last for each blow
    let pounce = null, loft = 0 // on the way to one, and how high it is
    let chasing = false, hunt = false, leaping = false, gather = 0, ram = false, recoil = 0, rested = 0, again = 0, pause = 4, whim = '', charge = 0, caught = 0
    let towed = 0, beat = 0 // dragged: how fast it turns, and rounds of the clip a second
    let held = null, clung = 0 // what it has hold of the pointer with, and how firmly, up to 1
    let edge = null, scratch = 0, kick = 0
    let shy = !!modest, told = false, away = 0, peep = 0, side = 1, cover = null // told: the page says so itself; cover: what not to stand on
    let spell = 0, glad = false // see cheer()
    let manner = '', dressed = '' // a clip that is shown in place of standing, this frame and the last
    const feel = { pupil: 23, swirl: 0, puff: 0, attention: 1, glance: 1 } // wanted
    const felt = { pupil: new Spring(15, 0.7), swirl: new Spring(12, 1), puff: new Spring(16, 0.55), attention: new Spring(8, 1), glance: new Spring(9, 1) }
    felt.pupil.x = 23
    felt.attention.x = felt.glance.x = 1
    const face = { yaw: new Spring(20, 0.82), nod: new Spring(18, 0.84), eyeYaw: new Spring(46, 0.95), eyeNod: new Spring(46, 0.95) }
    const knock = { x: new Spring(26, 0.4), y: new Spring(26, 0.4) } // the dot, when something hits it
    let dangle = new Spring(9, 0.18), coil = 0
    let particles = []
    const spawn = (kind, x, z, life, h = 0) => particles.push({ kind, x, z, h, age: 0, life })
    const LASTS = stage ? 2.5 : 4 // seconds
    let stamp // drawn for the first print; null if this model leaves none
    let trail = []
    let printing = !!footprints
    /** Leave a print that fades by itself. Only hind paws do: a cat puts them where the forepaws have been. */
    function print(x, z, paw, yaw) {
      if (paw[0] !== 'H' || trail.some((p) => Math.hypot(p.x - x, p.z - z) < 0.16)) return // not over and over on the spot
      const el = stamp.cloneNode(true), half = stamp.getAttribute('width') / 2
      el.style.cssText = `position:absolute;left:${-half}px;top:${-half}px;transform:translate(${x * unit}px,${z * unit * SIN}px) scale(1,${SIN}) rotate(${yaw}rad)`
      root.prepend(el)
      trail.push({ x, z, el, age: 0, shows: -1 })
    }
    /** In a dozen steps, not every frame: a crowd leaves hundreds, and each change is painted anew. */
    function fade(dt) {
      for (const p of trail) {
        p.age += dt
        const shows = Math.ceil(12 * Math.min(1, (1 - p.age / LASTS) / 0.6))
        if (shows === p.shows) continue
        p.shows = shows
        if (shows > 0) p.el.style.opacity = (0.5 * shows) / 12
        else p.el.remove()
      }
      trail = trail.filter((p) => p.shows > 0)
    }
    cat.onStep = (x, z, paw, yaw) => {
      if (printing && (stamp ??= pawPrint(unit))) print(x, z, paw, yaw)
      options.onStep?.(x * unit, z * unit * SIN, paw, yaw)
    }
    /** Leave a mark at a point of the floor. It takes the canvas that has been at it longest, so they never pile up. */
    function mark(kind, x, z, power = 0) {
      const k = marks.reduce((a, b) => (b.age > a.age ? b : a))
      Object.assign(k, { kind, heading: cat.heading, power, age: 0 })
      k.c.style.transform = `translate(${(x - MARK.w / 2) * unit}px,${(z * SIN - MARK.h * 0.55) * unit}px)`
    }
    const ahead = (d) => [cat.x + Math.cos(cat.heading) * d, cat.z + Math.sin(cat.heading) * d]
    function drawMarks(dt) {
      for (const k of marks) {
        if (k.age >= MARK.life) continue
        const g = k.c.getContext('2d'), s = (unit * ratio) / FINE
        g.setTransform(1, 0, 0, 1, 0, 0)
        g.clearRect(0, 0, k.c.width, k.c.height)
        g.setTransform(s, 0, 0, s, (MARK.w / 2) * unit * ratio, MARK.h * 0.55 * unit * ratio)
        ground(g, k.kind, k.heading, k.power, k.age / MARK.life)
        k.age += dt
        k.c.style.display = k.age < MARK.life ? '' : 'none'
      }
    }
    cat.onLand = () => mark('land', ...ahead(0.15), smooth(6, 22, cat.speed))
    let dustIn = 0, patted = true
    cat.onSkid = (x, z, dt) => { dustIn -= dt; if (dustIn < 0) { dustIn = 0.07; mark('puff', x, z) } }

    const length = () => CLIPS[clip].seconds
    const done = () => !clip || !length() || time >= length()
    const enter = (name) => { mode = name; since = 0 }

    /** Change where the pose comes from. Nothing on screen jumps; see blend.js. */
    function play(name, seconds = 0.34, reverse = false) {
      if (name === clip && !reverse) return
      pounce = null
      if (spun) { cat.heading = wrap(cat.heading + spun); spun = 0 }
      const upright = !/^(lie|sleep|toSide|side|toBelly|belly|fall|curl|ball)$/.test(clip)
      if (!name && upright) cat.adopt(cat.x, cat.z, cat.heading, blend.shown)
      else if (!name) cat.place(cat.x, cat.z, cat.heading)
      else { cat.speed = cat.push = cat.spinning = 0; cat.air = cat.whip = cat.grip = null }
      blend.cut(seconds)
      // The way out is played under the walking, which takes over the legs at once: nothing has to wait for it.
      closing = !name && clip && !opening && CLIPS[`${clip}Out`] ? { name: `${clip}Out`, time: 0 } : null
      opening = name && CLIPS[`${name}In`] ? { name: `${name}In`, time: 0 } : null
      clip = name
      time = phase = 0
      patted = mirrored = false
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
      time += /^paw/.test(clip) ? dt * 1.3 * (flair.pace || 1) : dt
      const cue = clip && stage?.cue()
      if (cue?.name === clip) time = cue.at * length() // in time with the one it follows
      still += dt
      sinceWheel += dt
      if (left) left += dt
      if (right) right += dt
      turnless += dt
      if (turnless > 0.25) whirl *= Math.exp(-dt / 0.6) // it only comes to itself once the pointer stops circling
      const speed = Math.hypot(hx - px, hy - py) / dt
      const ease = 1 - Math.exp(-24 * dt)
      vx += ((hx - px) / unit / dt - vx) * ease
      vz += ((hy - py) / SIN / unit / dt - vz) * ease
      px = hx
      py = hy
      const aim = stage?.aim(left || right || native)
      mx = aim ? aim.x * unit : hx
      my = aim ? aim.z * SIN * unit : hy
      fast += (speed - fast) * (1 - Math.exp(-18 * dt))
      peak = Math.max(fast, peak * Math.exp(-4 * dt))
      const now = performance.now()
      swings = swings.filter((t) => now - t < 550 * clamp(giddy, 1, 6))

      const dx = mx / unit - cat.x, dz = my / SIN / unit - cat.z
      const dist = Math.hypot(dx, dz), toDot = Math.atan2(dz, dx), off = wrap(toDot - cat.heading)
      const w = cat.want
      for (const k in w) w[k] = 0
      if (!strike) blows.length = 0
      manner = ''
      Object.assign(feel, { pupil: 23, swirl: 0, puff: 0, attention: 1, glance: 1 })

      held = null
      if (CLIPS.cheer) cheer(dt)
      if (avert(dt)) return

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
        const front = mirrored ? Math.PI - FRONT : FRONT
        cat.heading = wrap(cat.heading + clamp(wrap(front - cat.heading), -2.6 * dt, 2.6 * dt)) // land belly to the viewer
        still = 0
        return
      }
      if (pounce) return land(dt)
      const struck = /^paw/.test(clip || '') ? (!patted ? 1e-3 : time - hitAt()) : 0 // the blow has fallen
      if (struck && !done() && !grabbed && !(/^paw[LR]\d?$/.test(clip) && left > 0.24) && !(struck > 0.03 && strike) && !(struck > 0.07 && dist > R * 1.6)) return

      // --- being played with
      if (grabbed) { whirl = 0; swings = [] } // it holds on tight
      if (stage?.led) { // it is dizzy when the one it follows is, whatever went on about itself
        const lot = stage.daze()
        whirl = 0
        if (lot && !dazed) {
          dazed = true
          if (lot.name === 'fall') return topple(lot.mirrored)
          enter('dizzy')
          return dizzy(dt)
        }
        if (!lot) dazed = false
      }
      if (Math.abs(whirl) > TAU * giddy) return topple(whirl > 0)
      if (!stage?.led && swings.length >= Math.max(4, 3.5 * giddy)) { enter('dizzy'); return dizzy(dt) }
      if (swings.length >= 3 && now - swings[swings.length - 1] > 260) { swings = []; if (dist < R * 3) wish = 'purr' }
      if (sinceWheel < 1e8 && !grabbed) return roll(dt)
      if (clip === 'curl' && back && !grabbed && (!done() || Math.hypot(rolling.x, rolling.z) > 0.8)) return unrolling(dt)
      if (shaking > 0) { // on its feet again, it shakes itself before anything else, unless the pointer is off already
        shaking = dist < 1.5 && !grabbed && !strike ? shaking - dt : 0
        if (shaking < 0.5) w.shake = smooth(0, 0.15, shaking)
        if (shaking > 0) return hold(dt)
      }
      if (native && !HOPS) return carry(dt)
      caught = native ? Math.min(1, caught + dt * 6) : 0
      if (mode === 'carry') cat.grip = null
      if (native) return pull(dt)
      if (left && right) return bite(dt, dist, off)
      if (left > 0.24 && !dragging && (mode === 'press' || dist < R * 1.3)) return pressed(dt, dist)
      if (mode === 'press' || mode === 'bite') { // let go
        cat.grip = null
        if (mode === 'press' && charge > 0.3 && !dragging) cat.leap(1.5 + 1.5 * charge, 0)
        charge = 0
        enter('free')
      }
      if (dragging && (clip === 'drag' || dist < 5)) return pull(dt)
      if (mine() && atEdge(dt)) return
      if (mode !== 'free') enter('free')
      free(dt, dist, toDot, off)
    }

    /**
     * While a password is typed it stops short, turns its back on the field and covers its eyes, whatever the pointer
     * does. Afterwards it takes a look over its shoulder first.
     */
    function avert(dt) {
      const field = told || (shy && secretField())
      away = field ? 0.35 : away - dt // the focus may only be on its way to the next one
      if (mode !== 'away') {
        if (!field || mode === 'startle' || mode === 'dizzy' || (clip === 'fall' && !done())) return false
        if (clip) play(null, 0.3)
        enter('away')
        cat.grip = edge = seat = wary = spot = cover = null
        caught = charge = gather = 0
        patting = hunt = leaping = ram = false
        side = Math.cos(cat.heading) < 0 ? -1 : 1
      }
      const next = field !== cover && edges(field)
      if (next) cover = field
      const box = next || edges(cover)
      if (next && clip === HIDE && (clearOf(box) || Math.abs(wrap(awayFrom(box) - cat.heading)) > 0.7)) { play(null, 0.3); enter('away') } // on to the next field
      strike = wish = ''
      swings = []
      whirl = toRoll = drift = rested = shaking = recoil = 0
      sinceWheel = 1e9
      feel.attention = feel.glance = 0
      if (stage) stage.goal({ x: cat.x, z: cat.z })
      if (away <= 0) {
        if (!peep) play(null, 0.4)
        peep += dt
        feel.attention = 1
        feel.pupil = 27
        go(dt, { far: false, face: awayFrom(box) + 1.3 * side })
        if (peep > 1.1) { peep = still = 0; enter('free') }
        return true
      }
      peep = 0
      if (clip === HIDE) return true
      if (cat.air) { hold(dt); return true }
      if (since < 0.3) {
        cat.want.tense = 0.4
        feel.attention = 1
        feel.pupil = 12
        hold(dt)
        return true
      }
      const back = awayFrom(box), to = since < 4 && clearOf(box) // it does not go on looking for a place for ever
      if (to) go(dt, to)
      else if (Math.abs(wrap(back - cat.heading)) > 0.07 || Math.abs(cat.speed) > 0.2) go(dt, { far: false, face: back })
      else play(HIDE, 0.42)
      return true
    }
    /** Left, top, right and bottom of a field, an element or a rectangle, on the screen in floor units; null if it is not known where it is. */
    function edges(field) {
      const r = field?.getBoundingClientRect?.() ?? field
      return r?.width === undefined ? null : [r.left, r.top, r.left + r.width, r.top + r.height].map((v) => v / unit)
    }
    /** The way to face with its back to the nearest point of a field; to the viewer if it is not known where that is. */
    function awayFrom(box) {
      if (!box) return -Math.PI / 2
      const [l, t, r, b] = box, x = cat.x - clamp(cat.x, l, r), y = cat.z - clamp(cat.z, t / SIN, b / SIN)
      return Math.hypot(x, y) > 0.05 ? Math.atan2(y, x) : Math.PI / 2
    }
    /** The nearest place where it does not stand in front of a field, or null if it does not now. */
    function clearOf(box) {
      if (!box) return null
      const [WIDE, TALL] = [0.68, 1.45], x = cat.x, y = cat.z * SIN, W = innerWidth / unit, H = innerHeight / unit
      const [l, t, r, b] = box
      if (x + WIDE < l || x - WIDE > r || y < t || y - TALL > b) return null
      const spots = [[l - WIDE - 0.1, y], [r + WIDE + 0.1, y], [x, b + TALL + 0.1], [x, t - 0.4]].filter(([x, y]) => x > 0.4 && x < W - 0.4 && y > 1 && y < H)
      if (!spots.length) return null
      const cost = (p) => Math.hypot(p[0] - x, p[1] - y) + (p[1] < t ? 3 : 0) // above it is mostly the field for the name
      const [nx, ny] = spots.reduce((a, c) => (cost(c) < cost(a) ? c : a))
      return { x: nx, z: ny / SIN }
    }

    /** Whether it is drawn over the pointer: the body stands up from the floor, the paws reach round its middle. */
    const hides = (dist) => { const x = hx / unit - cat.x, y = hy / unit - cat.z * SIN; return dist < R * 0.84 || (y > -LOW * SIN && y < 0 && Math.abs(x) < (y < -0.25 ? 0.58 : 0.42)) }
    let seat = null, below = false, backing = false
    let patting = false, tapped = -1e9, wary = null // a pat to back off from, the last press, and where it backed off from
    let spot = null // where that press was
    /** What to run at: a point just past the seat, so as to come to a stop on it. */
    function past() {
      const x = mx / unit, z = my / SIN / unit
      if (!seat) return [x, z]
      const gap = Math.max(Math.hypot(seat.x - cat.x, seat.z - cat.z), 0.01), k = below ? 1 : smooth(0, 0.3, gap)
      return [lerp(x, seat.x + ((seat.x - cat.x) / gap) * R, k), lerp(z, seat.z + ((seat.z - cat.z) / gap) * R, k)]
    }
    /** After a pat it hops back, so that what was clicked is in plain sight. */
    function hopBack() {
      const x = cat.x - Math.cos(cat.heading) * 0.8, y = (cat.z - Math.sin(cat.heading) * 0.8) * SIN
      if (x < 0.3 || x > innerWidth / unit - 0.3 || y < 0.5 || y > innerHeight / unit) return false
      play(null, 0.16)
      cat.leap(1.9, -2.9)
      cat.push = 0
      wary = { x: hx, y: hy }
      return true
    }
    /** When in a clip of the forepaws they hit the floor, in seconds. */
    const hitAt = () => (clip.startsWith('paws') ? 0.52 : 0.42) * length()
    /**
     * Answer a click: from wherever it is, unless that is too far, it goes there in one bound, turning as it flies, and
     * strikes as it comes down. If the next click is waiting already it wastes no time on drawing back.
     */
    function swat() {
      const px = mx / unit, pz = my / SIN / unit, a = Math.atan2(cat.z - pz, cat.x - px)
      const beside = seat && Math.hypot(seat.x - cat.x, seat.z - cat.z) > 0.3
      const x = beside ? seat.x : px + Math.cos(a) * R, z = beside ? seat.z : pz + Math.sin(a) * R
      const way = Math.hypot(x - cat.x, z - cat.z)
      if (way > 4.5) return false
      const chained = /^paw/.test(clip || ''), haste = chained || blows.length > 0
      const turn = wrap(Math.atan2(pz - z, px - x) - cat.heading)
      if (chained) clip = null // or the same paw could not go twice
      const ways = BLOWS[strike] || BLOWS.paw, last = (lately[strike] ||= {})
      flair = { ...ways[last.way = another(ways.length, last.way)] }
      const own = [strike, 2, 3, 4].map((k, i) => (i ? strike + k : k)).filter((k) => CLIPS[k])
      if (own.length > 1) flair.arc = flair.twist = null // it brings other ways of its own
      play(own[last.clip = another(own.length, last.clip)], haste ? 0.08 : 0.11)
      mirrored = px < x // seen from the front it looks the same on either side of the pointer
      const hop = (flair.high || 0) * (haste ? 0.5 : 1)
      const long = Math.max(strike === 'pawSpin' ? (haste ? 0.2 : 0.28) : haste ? 0 : flair.wind || 0, Math.min(0.25, (haste ? 0.055 : 0.085) + 0.038 * way + 0.022 * Math.abs(turn)) + 0.25 * hop)
      pounce = { x: cat.x, z: cat.z, heading: cat.heading, dx: x - cat.x, dz: z - cat.z, turn, t: 0, long, high: Math.max(hop, way < 0.2 ? 0 : Math.min(0.55, 0.06 + 0.15 * way)), from: haste ? 0.12 : 0 }
      strike = blows.shift() || ''
      rested = 0
      hunt = leaping = ram = chasing = false
      patting = mine()
      return true
    }
    function land(dt) {
      const p = pounce, t = Math.min(1, (p.t += dt / p.long)), k = 1 - (1 - t) ** 1.7 // off like a shot
      cat.heading = wrap(p.heading + p.turn * k)
      const aside = (flair.curve || 0) * (mirrored ? -1 : 1) * Math.sin(Math.PI * t)
      cat.x = p.x + p.dx * k - Math.sin(cat.heading) * aside
      cat.z = p.z + p.dz * k + Math.cos(cat.heading) * aside
      time = lerp(p.from * length(), hitAt() + 1e-3, t)
      loft = p.high * 4 * t * (1 - t)
      if (t === 1) pounce = null
    }
    /**
     * Where to sit so that what is being pointed at stays in sight: an arm's length off, on the side it comes
     * from. Coming from beside it goes a little behind; coming from the front it keeps well clear, all of it
     * below the pointer. To pat it has to be near, so then it goes beside in any case.
     */
    function choose() {
      const px = mx / unit, pz = my / SIN / unit
      if (Math.hypot(mx - hx, my - hy) > 1) { below = false; return null } // one of a crowd: its spot is chosen already
      const a = Math.atan2(cat.z - pz, cat.x - px), c = Math.cos(a), s = Math.sin(a)
      below = !strike && s > (below ? 0.5 : 0.7) && hy / unit + LOW * SIN < innerHeight / unit
      if (below) return { x: px + clamp(cat.x - px, -0.4, 0.4), z: pz + LOW }
      const t = s > -0.5 ? (c < 0 ? -Math.PI * 5 / 6 : -Math.PI / 6) : a
      return { x: px + Math.cos(t) * R, z: pz + Math.sin(t) * R }
    }

    function free(dt, dist, toDot, off) {
      const w = cat.want, s = Math.abs(cat.speed)
      w.plane = smooth(7, 14, s)
      feel.pupil = 23 + 4 * smooth(3, 8, s)
      // The pointer has gone on: what was clicked is behind it, and there is nothing to pat at the new place.
      if (spot && !left && !right && Math.hypot(hx - spot.x, hy - spot.y) > 0.3 * unit) { spot = null; strike = ''; patting = false }
      seat = choose()
      if (strike && swat()) return
      if (cat.air) {
        if (!cat.air.far) return go(dt, {})
        const [x, z] = past()
        return go(dt, { x, z, short: R, flow: [vx, vz] })
      }
      if (recoil > 0) { recoil -= dt; return hold(dt) }

      const calm = !cat.moving && s < 0.1
      if (calm) rested += dt
      // Gone in a flash: it is after it at once, and will take the last stretch in one leap.
      if (rested > 0.8 && peak > 1500 && dist > 2.5) hunt = true

      // Near enough, it only follows with its eyes and head; after a while it shuffles into place.
      const lazy = still > 1.1
      const drawn = chasing && Math.hypot(vx, vz) > 0.5 && dist > R * 0.9 // keep walking beside a slow pointer, no stop and go
      if (wary && (strike || Math.hypot(hx - wary.x, hy - wary.y) > 0.4 * unit)) wary = null
      if (stage) stage.goal(wary ? { x: cat.x, z: cat.z } : seat)
      const gap = seat ? Math.hypot(seat.x - cat.x, seat.z - cat.z) : 0
      const inWay = !!seat && !strike && (chasing || still > 0.12) && still < 3 && hides(dist)
      // Only just too near: a step back, while the pointer is still where it came to rest.
      backing = inWay && dist < R * (backing ? 1 : 0.84) && Math.abs(off) < 1.2 && s < 1
      if (backing) return go(dt, { far: false, reverse: true })
      const far = wary ? dist > R + 1.3 || inWay : below ? gap > (chasing ? 0.12 : 0.45) : drawn || inWay || dist > R * (chasing ? 1.05 : lazy ? 1.25 : 1.4)
      chasing = far
      if (far) {
        rested = 0
        patting = false
        // The pointer stopped dead in front of a cat at full tilt.
        if (hideCursor && !ram && still > 0.05 && still < 0.4 && s > 5.2 && dist < 2 && Math.abs(off) < 0.35) ram = true
        if (still < 0.03 || Math.abs(off) > 0.8) ram = false
        // It keeps pace with the pointer, and cuts across to where a far one is going.
        const lead = Math.min(0.16, (0.35 * dist) / Math.max(Math.hypot(vx, vz), 0.01)) * smooth(1.2, 3, dist)
        const [tx, tz] = past()
        const how = { x: tx + vx * lead, z: tz + vz * lead, short: R, bold: ram, flow: [vx, vz] }
        w.crouch = 0.14 * smooth(6, 12, s)
        if (bound(dt, dist, off, s)) w.crouch = 1
        return go(dt, how)
      }
      hunt = leaping = false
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

      if (patting && performance.now() - tapped > 600 && !left && !right) {
        patting = false
        if (dist < R * 1.6 && s < 0.5 && hopBack()) return go(dt, {})
      }

      const middle = clip && length() && !CLIPS[clip].loop && !done() // part way through a one-off move
      if (middle) { feel.attention = clip === 'settle' ? 1 : 0; feel.glance = clip === 'purr' ? 0.7 : 1; if (still > 0.02 && !wish) { if (clip !== 'settle') again = still + pause; return } }
      if (clip === 'settle' && done()) play('sit', 0.25)

      const sitting = clip === 'sit'
      if (Math.abs(off) > (sitting ? 1.5 : cat.moving || lazy ? 0.35 : 1.05) && dist > R * 0.45 && !wish && still < 3) return go(dt, { far: false, face: toDot })
      if (wish || busy || stage?.cue() || still > Math.min(4, sleepAfter / 1000)) return idle(dt)
      if (still < 4) again = 0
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
      const cue = stage?.cue()
      if (cue) return play(cue.name, 0.4)
      if (clip !== 'sit') return play('settle')
      const all = (fidgets ? STYLE.moves : [HABIT]).filter((n) => n && !(stage?.led && n === HABIT)) // that one it does along with the one it follows
      const fresh = all.filter((n) => n !== whim), moves = fresh.length ? fresh : all // not the same twice running
      if (!busy && moves.length && still > Math.max(4, again)) {
        pause = 4 + Math.random() * 4
        return play(whim = moves[Math.floor(Math.random() * moves.length)])
      }
    }

    /** Deeper and deeper: curled up, on its side, belly up. */
    function doze() {
      if (clip === 'lie' && done()) { drift = 0; play('sleep', 0.5) } else if (clip === 'sleep' && time > 8) play('toSide', 0.5)
      else if (clip === 'toSide' && done()) play('side', 0.5)
      else if (clip === 'side' && time > 9) play('toBelly', 0.5)
      else if (clip === 'toBelly' && done()) play('belly', 0.5)
    }

    /** Now and then it runs with its arms thrown up: half of the time, decided anew every few steps. */
    function cheer(dt) {
      const runs = !clip && mode !== 'dizzy' && cat.speed > (spell > 0 ? 1.4 : 2.4)
      spell = runs ? spell - dt : 0
      if (!runs) glad = false
      else if (spell <= 0) { glad = !glad && Math.random() < 0.5; spell = 1.2 + Math.random() * 1.4 }
      if (glad) manner = 'cheer'
    }

    /** Woken: up in the air with every hair on end, then rather embarrassed. A model with a clip for it cries instead. */
    function startle(dt) {
      if (CLIPS.cry) {
        drift = 0
        return react('cry')
      }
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
      feel.puff = t < 0.8 && STYLE.puff !== false ? 1 : 0
      feel.pupil = t < 1.1 ? 10 : 20
      hold(dt)
      drift = 0
      rested = 0
      if (t > 1.7) enter('free')
    }

    /** Play a clip once in place of what the engine would do, taking no notice of the pointer. */
    function react(name) {
      feel.attention = 0
      rested = 0
      play(name, 0.3)
      if (done()) { play(null, 0.35); enter('free') }
    }

    /** It spins and topples the way it was stirred; the clip goes anticlockwise. */
    function topple(clockwise) {
      whirl = 0
      swings = []
      strike = ''
      enter('free')
      play('fall', 0.3)
      mirrored = clockwise
    }

    function dizzy(dt) {
      whirl = 0
      swings = []
      strike = ''
      if (CLIPS.dizzy) return react('dizzy')
      cat.want.sway = since < 2.3 ? 1 : 0
      cat.want.plane = 0.4
      feel.swirl = since < 2.6 ? 1 : 0
      feel.attention = 0
      const a = Math.PI / 2 + 1.1 * Math.sin(since * 2.9) // reeling about, towards the viewer
      if (since < 2.2 && Math.abs(cat.speed) < 2) go(dt, { x: cat.x + Math.cos(a) * 1.5, z: cat.z + Math.sin(a) * 1.5, slow: 0.75 })
      else hold(dt)
      if (since > 2.9) { rested = 0; enter('free') }
    }

    /**
     * The gears of a chase: it walks, trots and gallops by its own speed (see gait.js), and when even
     * that is not enough it goes over the floor in leaps. Lengths in floor units, 81.6 px at size 200.
     * True while it gathers itself for one.
     */
    function bound(dt, dist, off, s) {
      const gap = dist - R, flee = vx * Math.cos(cat.heading) + vz * Math.sin(cat.heading) // how fast it is getting away
      const wanted = (gap > 4.6 && flee > -4) || (flee > 15 && gap > 1.6) || (hunt && still > 0.05 && gap > 1.6)
      if (wanted) leaping = true
      else if (gap < 1.2 || (gap < 2.4 && flee < 10)) leaping = false // it takes less to go on than to begin
      if (!leaping || Math.abs(off) > 0.45 || gap < 1.6 || flee < -4) { gather = 0; return false }
      gather += dt
      if (gather < 0.07 || cat.landed < 0.1) return true
      gather = 0
      hunt = false
      cat.bound(gap)
      mark('leap', ...ahead(-0.25), smooth(1.5, 7, gap))
      return false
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
        if (p?.swing < 0) cat.lift(p)
      }
    }

    /** The spot on the floor under which a thing held `high` above it is seen at the pointer. */
    const beneath = ({ high }) => [mx / unit, my / SIN / unit + (high * COS) / SIN]
    /** Stand so that what it holds is at the pointer, wherever that goes. It gets there within a moment. */
    function cling(dt, how) {
      const [x, z] = beneath(how)
      held = how
      clung = Math.min(1, clung + dt * 5)
      const k = clung < 1 ? Math.max(1 - Math.exp(-22 * dt), clung ** 3) : 1
      cat.x += (x - Math.cos(cat.heading) * how.far - cat.x) * k
      cat.z += (z - Math.sin(cat.heading) * how.far - cat.z) * k
    }

    /** Run along with a file in the mouth, or in its hands. */
    function carry(dt) {
      if (mode !== 'carry') { enter('carry'); strike = ''; clung = 0 }
      cat.grip = {} // no skidding round corners with it
      const [x, z] = beneath(CARRIED), gap = Math.hypot(x - cat.x, z - cat.z), pace = Math.hypot(vx, vz)
      if (caught || gap < CARRIED.far + 0.45 || (since > 0.25 && gap < 5)) caught = Math.min(1, caught + dt * 6)
      const w = cat.want
      w.chin = RIG.arms ? 0 : caught
      w.jaw = RIG.arms ? 0 : caught ? 0.16 : 0.7 * smooth(2.2, 1, gap)
      w.plane = smooth(6.2, 9, Math.abs(cat.speed)) * 0.8
      go(dt, { x, z, short: CARRIED.far, far: gap > CARRIED.far * (chasing ? 1.05 : 1.5) || pace > 0.4, flow: [vx, vz], face: caught && pace > 0.8 ? Math.atan2(vz, vx) : null })
      chasing = gap > CARRIED.far * 1.05 && cat.moving
      if (caught) cling(dt, CARRIED)
    }

    /** Hang on to the pointer and be pulled along behind it, like a trailer. */
    function pull(dt) {
      if (clip !== 'drag') { play('drag', 0.24); strike = ''; clung = towed = beat = 0 }
      enter('free')
      const [x, z] = beneath(PULLED), dx = x - cat.x, dz = z - cat.z
      // It swings round like something with weight, and not at all while the pointer is right on it: a critically damped spring,
      // solved exactly, since the small steps of Spring are felt here.
      const off = wrap(Math.atan2(dz, dx) - cat.heading) * smooth(0.05, 0.5, Math.hypot(dx, dz) / PULLED.far)
      const pace = 18, m = (towed - pace * off) * dt, fade = Math.exp(-pace * dt)
      cat.heading = wrap(cat.heading + clamp(off + (m - off) * fade, -12 * dt, 12 * dt))
      towed = clamp((towed - pace * m) * fade, -12, 12)
      cling(dt, PULLED)
      // It paddles by how fast the pointer goes, never backwards, and changes its pace gradually.
      beat += (Math.min(2.6, Math.hypot(vx, vz) / CLIPS.drag.stride) - beat) * (1 - Math.exp(-7 * dt))
      phase = (phase + beat * dt) % 1
    }

    // The early cat was baked to roll over its side and this one to roll over its head. Read it off the clip.
    const sideways = (() => {
      const a = new Float32Array(LENGTH), b = new Float32Array(LENGTH), o = DATA.rig.root * 12
      sample(a, 'ball', 0)
      sample(b, 'ball', 0.2)
      const spin = (i, j) => [0, 1, 2].reduce((t, k) => t + b[o + i * 4 + k] * a[o + j * 4 + k] - b[o + j * 4 + k] * a[o + i * 4 + k], 0)
      return Math.abs(spin(0, 2)) > Math.abs(spin(2, 1))
    })()
    /** Rolled up and facing the viewer, it goes head over heels as the floor goes by underneath. */
    const rolling = { x: 0, z: 0, on: false } // how fast the ball travels over the floor
    /** Even as a ball it stays with the pointer. Returns its speed. */
    function follow(dt) {
      seat = choose()
      if (stage) stage.goal(seat)
      const x = (seat ? seat.x : mx / unit) - cat.x, z = (seat ? seat.z : my / SIN / unit) - cat.z
      const gap = Math.max(Math.hypot(x, z), 0.01), left = Math.max(0, gap - (seat ? 0 : R))
      rolling.on = left > (rolling.on ? 0.06 : 0.4)
      const v = rolling.on ? Math.min(12, left * 7) : 0
      const ax = (x / gap) * v - rolling.x, az = (z / gap) * v - rolling.z, k = Math.min(1, (60 * dt) / Math.max(Math.hypot(ax, az), 0.01))
      rolling.x += ax * k
      rolling.z += az * k
      cat.x += rolling.x * dt
      cat.z += rolling.z * dt
      return Math.hypot(rolling.x, rolling.z)
    }

    function roll(dt) {
      feel.attention = feel.glance = 0
      if (!clip && Math.abs(cat.speed) > 2.5) return hold(dt)
      if (clip !== 'curl' && clip !== 'ball') { rolling.x = Math.cos(cat.heading) * cat.speed; rolling.z = Math.sin(cat.heading) * cat.speed; cat.grip = null; enter('free'); play('curl', 0.16) }
      const round = CLIPS.ball.round * unit
      const travel = follow(dt)
      const side = sideways && Math.cos(cat.heading) < 0 ? -1 : 1, lie = !sideways ? Math.PI / 2 : side < 0 ? Math.PI : 0
      const over = sinceWheel > 0.3 // the wheel rests: it gets up as it goes on after the pointer
      veer(dt, travel > 0.8 ? Math.atan2(rolling.z, rolling.x) : over ? Math.atan2(my / SIN / unit - cat.z, mx / unit - cat.x) : lie)
      if (clip === 'curl') {
        if (back) { back = false; time = Math.max(0, length() - time) }
        if (!done()) return
        play('ball', 0.1)
      }
      const most = 3 * dt * round * SIN // turning faster than this is only a blur
      let part = clamp(toRoll * (1 - Math.exp(-14 * dt)), -most, most)
      toRoll -= part
      part *= side / (SIN * round)
      if (travel > 0.8) part = Math.max(Math.abs(part), (travel * dt) / CLIPS.ball.round) // it rolls the way it goes
      if (sinceWheel > 0.2 && Math.abs(toRoll) < 6 && travel < 0.8) { // out of push: on to the next time its feet are down, then up it gets
        toRoll = 0
        const way = tumble < 0 ? -1 : 1, rest = way * ((((-way * phase) % 1) + 1) % 1)
        const goal = Math.abs(rest) > 0.93 ? rest - way : rest // only just past it
        part = clamp(clamp(goal * 9, -2.2, 2.2) + 0.5 * Math.sign(goal), -Math.abs(goal) / dt, Math.abs(goal) / dt) * dt
        if (Math.abs(goal) < 0.012) { shaking = 0.75; return unroll() }
      }
      if (over && travel >= 0.8 && Math.floor(phase + part) !== Math.floor(phase)) return unroll() // its feet are down
      phase += part
      tumble += (part / dt - tumble) * (1 - Math.exp(-14 * dt))
    }

    const veer = (dt, way) => { cat.heading = wrap(cat.heading + clamp(wrap(way - cat.heading) * 16, -14, 14) * dt) }
    function unroll() {
      toRoll = 0
      sinceWheel = 1e9
      still = 0
      squash.v -= 1.6
      play('curl', 0.1, true)
    }
    /** Out of the ball it keeps the way it has on it, and is off on its feet at that speed. */
    function unrolling(dt) {
      feel.attention = feel.glance = 0
      const travel = follow(dt), way = travel > 0.8 ? Math.atan2(rolling.z, rolling.x) : Math.atan2(my / SIN / unit - cat.z, mx / unit - cat.x)
      veer(dt, way)
      if (!done() || travel <= 0.8) return
      play(null, 0.2)
      cat.speed = travel
      cat.moving = true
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
      const roof = side === 'top', own = side === 'bottom' ? '' : roof ? 'roof' : 'wall' // a model may have clips of its own for it
      const up = side === 'bottom' ? 0 : roof && !FOURFOOTED ? ('HL' in RIG.legs ? 1.3 : 1) : 0.48 // how high the paws go; who stands upright keeps its head in sight
      const off = FOURFOOTED || side === 'bottom' ? 0.5 : roof ? 0.1 : CLIPS.wall ? 0.36 : 0.46 // and how far from it it stands
      const [W, H] = [innerWidth / unit, innerHeight / SIN / unit]
      // Where paws at that height appear to touch the edge.
      const ex = side === 'right' ? W - 0.06 : side === 'left' ? 0.06 : clamp(mx / unit, 0.6, W - 0.6)
      const ez = side === 'bottom' ? H - 0.1 : side === 'top' ? (up * COS) / SIN + 0.12 : clamp(my / SIN / unit, 1.9, H - 0.3)
      const [sx, sz] = [ex - c * off, ez - s * off]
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
      if (Math.abs(wrap(n - cat.heading)) < 0.25) { if (side === 'bottom') { w.lean = 0.6; w.crouch = 0.4 } else if (CLIPS[own]) manner = own; else w.rear = FOURFOOTED ? 1 : 0.6 }
      go(dt, { far: false, face: n })
      if (Math.abs(wrap(n - cat.heading)) > 0.25 || Math.abs(cat.speed) > 0.5) return true
      scratch += dt
      const pawing = (k) => (scratch % 1.5 > k && scratch % 1.5 < k + 0.35 ? 0.1 : 0)
      const risen = side === 'bottom' || cat.mood.rear.x > 0.55 // up on its hind legs first, then the paws
      cat.grip = risen ? { FL: [ex + s * 0.12, ez - c * 0.12, up + pawing(0.5)], FR: [ex - s * 0.12, ez + c * 0.12, up + pawing(1)] } : null
      still = Math.min(still, 1)
      return true
    }

    // ------------------------------------------------------------ on screen
    let blink = 2, last = 0, raf = 0, dirty = false, stood = 0
    const pose = new Float32Array(LENGTH)

    function lookAt(dt) {
      const [tx, tz] = held ? beneath(held) : [hx / unit, hy / SIN / unit], dx = tx - cat.x, dz = tz - cat.z
      const dist = Math.hypot(dx, dz), h = cat.heading + spun
      const a = felt.attention.x, off = wrap(Math.atan2(dz, dx) - h)
      const notice = a * (1 - facing) * (1 - smooth(2.1, 2.9, Math.abs(off))) * smooth(0.1, 0.35, dist)
      const turn = clamp(off, -1.3, 1.3) * 0.74 * notice
      // In profile, and with nothing to look at to the side, the face turns a little to the viewer.
      const glance = 0.74 * Math.cos(h) * felt.glance.x * (1 - 0.65 * Math.min(1, Math.abs(turn) * 1.4))
      const down = Math.atan2(held ? 0.3 : 0.82, Math.max(0.12, dist - 0.3))
      const nod = -0.087 * felt.glance.x + clamp((down - 0.85) * 0.42, -0.2, 0.26) * notice
      const yaw = face.yaw.to(turn + glance, dt), tip = face.nod.to(nod, dt)
      return {
        yaw, nod: tip,
        eyeYaw: face.eyeYaw.to(clamp((off - yaw) * 0.6, -EYE, EYE) * notice, dt),
        eyeNod: face.eyeNod.to(clamp((down - 0.75 - tip) * 0.25, -0.09, 0.09) * notice, dt),
      }
    }

    function tick(now) {
      if (!stage) raf = requestAnimationFrame(tick)
      // The first frame may carry a time from before the cat was made.
      const dt = clamp((now - last) / 1000, 0, 0.05) * pace
      last = now
      if (!seen || !dt) return
      if (density() !== ratio) refit()
      step(dt)

      let u = 0
      facing = 0
      if (!pounce) loft = 0
      if (clip) {
        const c = CLIPS[clip]
        u = !c.seconds ? phase : c.loop ? (time / c.seconds) % 1 : clamp(time / c.seconds, 0, 1)
        if (back) u = 1 - u
        const lean = clip === 'fall' ? (mirrored ? -1 : 1) : clip === 'pawSpin' && CLIPS.pawSpin.turn ? flair.way : Math.cos(cat.heading) < 0 ? -1 : 1
        if (opening && (opening.time += dt) >= CLIPS[opening.name].seconds) { opening = null; time = phase = u = 0 }
        spun = (opening ? sample(pose, opening.name, opening.time / CLIPS[opening.name].seconds) : sample(pose, clip, u)) * lean
        facing = opening ? 0 : fronting(clip, u)
        spun += wrap(Math.PI / 2 - cat.heading) * facing
        if (mirrored) mirror(pose)
        if (/^paw/.test(clip) && time < hitAt()) {
          const t = time / hitAt(), k = smooth(0.05, 0.5, t) * (1 - smooth(0.55, 1, t)), [up, out] = flair.arc || [0, 0]
          for (const s of clip === 'paws' ? 'LR' : (clip === 'pawL') === mirrored ? 'R' : 'L') if (up || out) swing(pose, s, up * k, out * k)
          spun += (flair.twist || 0) * (Math.PI / 180) * k * (mirrored ? -1 : 1)
        }
        if (/^paw/.test(clip) && flair.tilt) cockHead(pose, flair.tilt * Math.sin(Math.PI * clamp((time - 0.7 * hitAt()) / (length() - 0.7 * hitAt()), 0, 1)))
        pose[DATA.rig.root * 12 + 11] += loft
        cat.soften(dt, 0, 0) // its springs go on settling meanwhile
        blend.apply(pose, dt)
        if (/^paw/.test(clip) && !patted && time > hitAt()) { patted = true; mark(clip.startsWith('paws') ? 'pats' : 'pat', ...ahead(R)) }
      } else {
        stood += dt / CLIPS.stand.seconds
        if (closing && (closing.time += dt * (1 + 0.15 * Math.abs(cat.speed))) >= CLIPS[closing.name].seconds) { closing = null; stood = 0 }
        manner ||= cat.stride
        if (manner !== dressed) { dressed = manner; blend.cut(0.3) }
        if (closing) sample(pose, closing.name, closing.time / CLIPS[closing.name].seconds)
        else if (manner) sample(pose, manner, manner === 'cheer' || manner === cat.stride ? cat.phase : (scratch / CLIPS[manner].seconds) % 1)
        else sample(pose, 'stand', stood)
        cat.pose(pose, dt, blend)
      }
      blend.keep(pose, dt)
      soft.sway(pose, cat.x, cat.z, cat.heading + spun, dt)
      clear.apply(pose, dt)
      const looks = lookAt(dt)
      if (held && (RIG.arms || held === PULLED)) { // its hands on the very spot
        const [x, z] = beneath(held), h = cat.heading + spun, c = Math.cos(h), s = Math.sin(h), dx = x - cat.x, dz = z - cat.z
        clasp(pose, [dx * s - dz * c, DATA.pivot - (dx * c + dz * s), held.high], held.gap, clung * clung * (3 - 2 * clung), looks)
      }
      const spin = clip === 'ball' ? Math.min(1, Math.abs(tumble) / 2) : 0
      const q = squash.to(spin * (0.05 + 0.045 * Math.sin(phase * TAU * 2)), dt)
      if (Math.abs(q) > 0.002) { // only for the eye, and always down on the floor
        const o = DATA.rig.root * 12
        for (let i = 0; i < 12; i++) pose[o + i] *= i < 8 ? 1 + q * 0.6 : 1 - q
      }

      blink -= dt
      if (blink < -0.17) blink = 1.6 + Math.random() * 4
      const awake = !clip || clip === 'sit'
      if (blink < 0 && awake && mode !== 'startle' && mode !== 'dizzy') shutEyes(pose, Math.sin((-blink / 0.17) * Math.PI))
      for (const k in felt) felt[k].to(feel[k], dt)
      coil += dt * 0.9 * pace
      const head = view.draw(pose, cat.heading + spun, looks, {
        shut: shutness(pose), pupil: clamp(felt.pupil.x, 8, 31), swirl: clamp(felt.swirl.x, 0, 1.02), coil, puff: Math.max(0, felt.puff.x),
      })
      if (!head) return
      const [ox, oy] = [cat.x * unit, cat.z * unit * SIN]
      let [l, t] = [ox - VIEW.x * unit, oy - VIEW.y * unit]
      if (Math.abs(cat.speed) < 0.05 && !cat.air) [l, t] = [Math.round(l * ratio) / ratio, Math.round(t * ratio) / ratio] // standing, it stands on whole pixels
      view.canvas.style.transform = `translate(${l}px,${t}px)`
      if (stage) view.canvas.style.zIndex = 10 + Math.max(0, Math.round(cat.z * 50)) // whoever is nearer hides those behind
      const over = cat.over, up = clip ? loft : over.h
      shade.style.opacity = 0.2 * smooth(0, 0.2, up)
      if (up) shade.style.transform = `translate(${(clip ? cat.x : over.x) * unit}px,${(clip ? cat.z : over.z) * unit * SIN}px) scale(${1 - 0.35 * Math.min(up, 1)})`
      const kx = knock.x.to(0, dt), ky = knock.y.to(0, dt), flat = mode === 'press' || mode === 'bite' ? 0.8 : 1
      dot.style.transform = `translate(${hx + kx}px,${hy + ky}px) scale(${2 - flat},${flat})`
      const covered = ASLEEP.includes(clip) && Math.hypot(hx / unit - cat.x, hy / SIN / unit - cat.z) < 1.1
      dot.style.opacity = covered || caught > 0.5 ? 0 : 1 // it would sit on the sleeping face

      drawMarks(dt)
      fade(dt)
      particles = particles.filter((p) => (p.age += dt) < p.life)
      const hang = dangle.to(clamp(-cat.push * 0.02 - cat.spinning * 0.05, -0.6, 0.6), dt)
      const named = mode === 'dizzy' ? 'dizzy' : clip || manner
      const showy = busy || particles.length || caught || ['sleep', 'side', 'belly', 'purr', 'fall', 'dizzy'].includes(named) || OWN.get(named)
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
      const there = held ? clung ** 3 : 0
      if (caught) paperIn(g, lerp(head.mouth.x, hx / unit - cat.x, there) * FINE, lerp(head.mouth.y, hy / unit - cat.z * SIN, there) * FINE, hang * (Math.cos(cat.heading) < 0 ? -1 : 1), 0.4 + 0.6 * caught)
      fx.style.transform = `translate(${l - pad * unit}px,${t - pad * unit}px)`
    }

    const events = [['pointermove', onMove], ['pointerdown', onDown], ['pointerup', onUp], ['pointercancel', onCancel], ['wheel', onWheel],
      ['dragstart', onDragStart], ['dragover', onDragOver], ['dragend', onDragEnd], ['drop', onDragEnd], ['dragleave', onDragLeave]]
    for (const [n, f] of events) addEventListener(n, f, { passive: true })
    addEventListener('contextmenu', onMenu)
    document.documentElement.addEventListener('pointerleave', onLeave)
    last = performance.now()
    if (!stage) raf = requestAnimationFrame(tick)

    return {
      active: true,
      walker: cat,
      tick,
      /** Join in where the pointer already is. */
      join(x, y) { if (!seen) { hx = x; hy = y; appear() } },
      get state() {
        return { mode, clip: clip || cat.gait, x: cat.x * unit, y: cat.z * unit * SIN, heading: Math.round((cat.heading * 180) / Math.PI), speed: Math.round(cat.speed * unit) }
      },
      /** The move it is making, for those that follow it: its name and how far it is, from 0 to 1. */
      get act() { return clip && !CLIPS[clip].loop && STYLE.moves.includes(clip) ? { name: clip, at: Math.min(1, time / length()) } : null },
      get daze() { return mode === 'dizzy' ? { name: 'dizzy' } : clip === 'fall' && !done() ? { name: 'fall', mirrored } : null },
      /** Any coat of the same model. */
      get coat() { return worn },
      set coat(v) { if (coatOf(v)) view.wear((worn = v)) },
      /** Whether sharp turns at speed are taken as a skid. */
      get drift() { return cat.drift },
      set drift(v) { cat.drift = !!v },
      /** How many circles round it make it dizzy; shaking the pointer goes by it too. 0: it never is. */
      get dizzyAfter() { return giddy === Infinity ? 0 : giddy },
      set dizzyAfter(v) { giddy = v > 0 ? v : Infinity },
      /** Whether it leaves paw prints, which fade in a few seconds. */
      get footprints() { return printing },
      set footprints(v) { printing = !!v },
      /** Whether it turns its back while the focus is in a password field. */
      get shy() { return shy },
      set shy(v) { shy = !!v },
      /** Have it do so for something the page knows of: true, or the { left, top, width, height } not to stand in front of. */
      lookAway(on = true) { told = on || false },
      /** 1 is real time; smaller is slow motion. */
      get pace() { return pace },
      set pace(v) { pace = clamp(v, 0, 2) },
      /** Ask for one of `moves`: what a click of a button or the wheel does, or a move it makes by itself. It is played as soon as the cat is free. */
      play(name) {
        if (!MOVES.includes(name)) return
        // Whatever it is at gives way.
        if (mode === 'dizzy' || mode === 'startle') enter('free')
        if (ASLEEP.includes(clip) || clip === 'fall' || clip === 'ball') play(null, 0.3)
        wish = strike = ''
        toRoll = 0
        sinceWheel = 1e9
        const button = ['left', 'middle', 'right'].indexOf(name)
        if (button >= 0) { spot = { x: hx, y: hy }; click(button) }
        else if (name === 'roll') { toRoll = 280; sinceWheel = 0 }
        else if (name === 'dizzy') { if (clip) play(null, 0.2); enter('dizzy') }
        else if (name === 'sleep') { drift = 0; still = sleepAfter / 1000 + 0.01 }
        else wish = name
      },
      /** The names that `play` takes. */
      get moves() { return MOVES },
      /** Sit with a spinner over the head while the page is working. */
      loading(on = true) { busy = !!on; dirty = true },
      stop() {
        cancelAnimationFrame(raf)
        for (const [n, f] of events) removeEventListener(n, f)
        removeEventListener('contextmenu', onMenu)
        document.documentElement.removeEventListener('pointerleave', onLeave)
        if (stage) for (const el of [view.canvas, fx, dot, shade, ...marks.map((k) => k.c), ...trail.map((p) => p.el)]) el.remove()
        else { view.dispose(); root.remove() }
        style.remove()
      },
    }
  }

  /** Any number of cats. They share the page's layer and the WebGL views, of which a browser allows only a few. */
  function crowd(options) {
    const { size = 200, coat, sleepAfter = 20000 } = options
    const unit = unitOf(size), most = 30
    const root = document.createElement('div'), views = new Map(), cats = []
    const flock = new Flock(DATA.reach)
    const kin = (coat) => kinOf(coat) || kind
    const paceOf = (i) => pace * (1 - 0.1 * ((i * 0.382) % 1)) // no two quite alike
    let coats = options.coats || [coat || PLAIN], friends = !!options.friends
    const own = () => cats.filter((one) => !one.boss) // without those that only came along with another
    const worn = () => own().map((one) => one.coat)
    let x = 0, y = 0, seen = false, raf = 0, last = performance.now(), pace = 1, busy = false, told = false, ratio = density()

    /** The picture is drawn on a shared view, then copied to the cat's own canvas. */
    function view(coat) {
      const from = kin(coat)
      if (!views.has(from)) views.set(from, from.createView(unit, undefined, coat))
      const shared = views.get(from)
      if (!shared) return null
      const canvas = document.createElement('canvas')
      canvas.width = shared.canvas.width
      canvas.height = shared.canvas.height
      canvas.style.cssText = shared.canvas.style.cssText
      const g = canvas.getContext('2d')
      return {
        canvas,
        draw(...a) {
          shared.wear(coat)
          const head = shared.draw(...a)
          if (head) { g.clearRect(0, 0, canvas.width, canvas.height); g.drawImage(shared.canvas, 0, 0) }
          return head
        },
        wear(name) { if (kin(name) === from) coat = name },
      }
    }
    /** Call one more; `boss` is the one it comes along with, if any, as number k. */
    function add(coat, boss = null, k = 0) {
      const i = cats.length
      let m = null
      const stage = {
        root, view,
        get first() { return !cats.length || cats[0].m === m },
        leads: () => flock.leader === m,
        aim(held) { m.locked = !!held; m.goal = null; return held ? null : m.aim }, // while held it goes where the pointer goes, whoever is in the way
        goal(at) { m.goal = at },
        led: !!boss,
        daze: () => boss?.daze,
        /** What the one it follows is doing, if it can do so too. */
        cue: () => {
          const act = boss?.act
          return act && act.at < 0.98 && kin(coat).clips[act.name] ? act : null
        },
        // The first is there already; the others come running in from the sides.
        entry: (px, pz) => (i === 0 ? null : [i % 2 ? -0.8 - i * 0.45 : innerWidth / unit + 0.8 + i * 0.45, pz + ((i * 0.618) % 1 - 0.5) * 5, i % 2 ? 0 : Math.PI]),
      }
      const one = kin(coat).single({ ...options, coat, sleepAfter: sleepAfter * (1 + 0.5 * ((i * 0.618) % 1)) }, stage)
      if (!one.active) return false
      m = flock.add(one.walker, kin(coat).reach, boss?.m, k)
      one.boss = boss
      one.m = m
      one.pace = paceOf(i)
      if (busy) one.loading(true)
      if (told) one.lookAway(told)
      if (seen) one.join(x, y)
      cats.push(one)
      return true
    }
    function resize(n) {
      n = clamp(Math.round(n) || 1, 1, most)
      const now = own()
      for (const one of now.slice(n)) part(one)
      for (let i = now.length; i < n && add(coats[i % coats.length]); i++);
      attend()
    }
    /** Those that come along join the ones they belong to, or go. */
    function attend() {
      for (const one of own()) {
        const band = cats.filter((c) => c.boss === one), wanted = friends ? friendsOf(one.coat) : []
        if (band.length === wanted.length) continue
        band.forEach(part)
        wanted.forEach((c, k) => { if (cats.length < most) add(c, one, k) })
      }
    }
    function part(one) {
      cats.filter((c) => c.boss === one).forEach(part)
      cats.splice(cats.indexOf(one), 1)
      flock.remove(one.m)
      one.stop()
    }
    /** Exactly one cat for each coat of a list. Whoever can wear one of them stays; the others leave and the rest come. */
    function cast(list) {
      const open = list.slice(0, most), staying = new Set()
      if (!open.length) return
      for (const fits of [(one, c) => one.coat === c, (one, c) => kin(one.coat) === kin(c)]) {
        for (const one of own()) {
          const at = staying.has(one) ? -1 : open.findIndex((c) => fits(one, c))
          if (at < 0) continue
          const [c] = open.splice(at, 1)
          staying.add(one)
          if (one.coat !== c) one.coat = c
        }
      }
      for (const one of own().filter((c) => !staying.has(c))) part(one)
      coats = [...worn(), ...open]
      resize(coats.length)
      const needed = new Set(cats.map((one) => kin(one.coat)))
      for (const [from, v] of views) if (!needed.has(from)) { v?.dispose(); views.delete(from) } // a browser allows only a few
    }
    const onMove = (e) => { if (e.pointerType !== 'touch') { x = e.clientX; y = e.clientY; seen = true } }
    function tick(now) {
      raf = requestAnimationFrame(tick)
      const dt = clamp((now - last) / 1000, 0, 0.05) * pace
      last = now
      if (density() !== ratio) { // the cats ask for views of the new size themselves
        ratio = density()
        for (const v of views.values()) v?.dispose()
        views.clear()
      }
      if (seen && dt) flock.update(dt, x / unit, y / SIN / unit, innerWidth / unit, innerHeight / SIN / unit)
      for (const one of cats) one.tick(now)
    }

    root.setAttribute('aria-hidden', 'true')
    resize(options.count)
    if (!cats.length) return { active: false, count: 0, cats: [], moves: [], play() {}, loading() {}, lookAway() {}, stop() {} }
    document.body.append(root)
    const heard = ['pointermove', 'pointerdown', 'dragover']
    for (const n of heard) addEventListener(n, onMove, { passive: true })
    raf = requestAnimationFrame(tick)
    const leader = () => cats.find((one) => one.m === flock.leader) || cats[0]
    return {
      active: true,
      /** How many there are; set it to call more of them or send some away. */
      get count() { return own().length },
      set count(n) { resize(n) },
      /** Whether those that come along with a character do; they are in none of the lists here. */
      get friends() { return friends },
      set friends(v) { friends = !!v; cast(worn()) },
      /** The state of the one at the pointer, and of all of them. */
      get state() { return leader().state },
      get cats() { return cats.map((one) => one.state) },
      get pace() { return pace },
      set pace(v) { pace = clamp(v, 0, 2); cats.forEach((one, i) => { one.pace = paceOf(i) }) },
      /** The coats they wear in turn. Cats keep their model: a coat of another one is for those still to come. */
      get coats() { return coats },
      set coats(v) {
        coats = v
        own().forEach((one, i) => { const next = v[i % v.length]; if (kin(next) === kin(one.coat)) one.coat = next })
      },
      /** The coat of each cat; set it to say cat by cat who is there. */
      get cast() { return worn() },
      set cast(list) { cast(list) },
      get dizzyAfter() { return cats[0].dizzyAfter },
      set dizzyAfter(v) { options = { ...options, dizzyAfter: v }; for (const one of cats) one.dizzyAfter = v },
      get footprints() { return cats[0].footprints },
      set footprints(v) { options = { ...options, footprints: v }; for (const one of cats) one.footprints = v },
      get shy() { return cats[0].shy },
      set shy(v) { options = { ...options, shy: v }; for (const one of cats) one.shy = v },
      lookAway(on = true) { told = on; for (const one of cats) one.lookAway(on) },
      play(name) { leader().play(name) },
      get moves() { return leader().moves },
      loading(on = true) { busy = !!on; for (const one of cats) one.loading(on) },
      stop() {
        cancelAnimationFrame(raf)
        for (const n of heard) removeEventListener(n, onMove)
        for (const one of cats) one.stop()
        for (const v of views.values()) v?.dispose()
        root.remove()
      },
    }
  }

  return { kind, start, clan: CLAN, unitOf, createView, sample, effects, shutness, clips: CLIPS, size: LENGTH, ready: skinReady, VIEW, SIN, FINE, ground }
