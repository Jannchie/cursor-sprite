/* A cat that chases the pointer dot.
   const cat = StickerCat.start({ size: 150 }); cat.stop() */
;(() => {
  const ATLAS = {"image":"sticker-cat.png","size":110,"scale":2,"frameWidth":160,"frameHeight":140,"columns":16,"rows":5,"anchor":{"x":133,"y":90},"clips":{"idle":{"start":0,"frames":16,"fps":8,"loop":true},"walk":{"start":16,"frames":8,"fps":12,"loop":true},"run":{"start":32,"frames":8,"fps":16,"loop":true},"swat":{"start":48,"frames":6,"fps":18,"loop":false},"sleep":{"start":64,"frames":12,"fps":6,"loop":true}}}
  const base = document.currentScript ? document.currentScript.src : location.href
  const TEXT = 'input,textarea,[contenteditable]'

  function start(options = {}) {
    const { size = ATLAS.size, sleepAfter = 8000, hideCursor = true, image = new URL(ATLAS.image, base).href, force = false } = options
    const fits = matchMedia('(hover: hover) and (pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!force && !fits) return { active: false, stop() {} }

    const k = size / ATLAS.frameWidth
    const h = ATLAS.frameHeight * k
    const reach = (ATLAS.anchor.x - ATLAS.frameWidth / 2) * k // body centre to paw
    const drop = ATLAS.anchor.y * k

    const root = document.createElement('div')
    root.setAttribute('aria-hidden', 'true')
    root.style.cssText = 'position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:2147483647;visibility:hidden'
    const cat = document.createElement('div')
    cat.style.cssText = `position:absolute;left:0;top:0;width:${size}px;height:${h}px;will-change:transform;background:url("${image}") 0 0/${size * ATLAS.columns}px ${h * ATLAS.rows}px no-repeat`
    const dot = document.createElement('div')
    dot.style.cssText = 'position:absolute;left:-6px;top:-6px;width:12px;height:12px;box-sizing:border-box;border-radius:50%;background:#f0654f;border:2px solid #fffdf6;outline:1px solid #b9b4c4;will-change:transform'
    root.append(cat, dot)
    const style = document.createElement('style')
    // Text fields keep the native caret cursor.
    if (hideCursor) style.textContent = `html,html *:not(${TEXT}){cursor:none!important}`
    else dot.style.display = 'none'
    document.head.append(style)
    document.body.append(root)

    let mx = 0, my = 0, x = 0, y = 0, face = 1
    let seen = false, clip = 'idle', clipTime = 0, still = 0, last = 0, raf = 0
    const play = (name, restart) => {
      if (clip !== name || restart) { clip = name; clipTime = 0 }
    }

    function onMove(e) {
      if (e.pointerType === 'touch') return
      if (mx !== e.clientX || my !== e.clientY) still = 0
      mx = e.clientX
      my = e.clientY
      if (!seen) { seen = true; x = mx - reach; y = my }
      root.style.visibility = 'visible'
      dot.style.transform = `translate(${mx}px,${my}px)`
      if (hideCursor) dot.style.display = e.target.closest && e.target.closest(TEXT) ? 'none' : ''
    }
    function onDown(e) {
      if (e.pointerType === 'touch') return
      onMove(e)
      still = 0
      play('swat', true)
    }
    const onLeave = () => { root.style.visibility = 'hidden' }

    function tick(now) {
      raf = requestAnimationFrame(tick)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      if (!seen) return
      still += dt * 1000
      clipTime += dt

      // Turn round only once the dot is clearly behind, so the cat does not flicker.
      if ((mx - x) * face < -size * 0.12) face = -face
      const dx = mx - face * reach - x
      const dy = my - y
      const dist = Math.hypot(dx, dy)
      const speed = Math.min(dist * 7, 1500)
      const step = dist < 0.5 ? 1 : Math.min(1, (speed * dt) / dist)
      x += dx * step
      y += dy * step

      const playing = ATLAS.clips[clip]
      if (playing.loop || clipTime * playing.fps >= playing.frames) {
        const moving = clip === 'walk' || clip === 'run'
        if (dist > (moving ? 3 : 10)) play(speed > (clip === 'run' ? 260 : 380) ? 'run' : 'walk')
        else play(still > sleepAfter ? 'sleep' : 'idle')
      }
      dot.style.opacity = clip === 'sleep' ? 0 : 1 // it would sit on the sleeping face
      const c = ATLAS.clips[clip]
      const frame = Math.floor(clipTime * c.fps) % c.frames
      const cell = c.start + frame
      cat.style.backgroundPosition = `${-(cell % ATLAS.columns) * size}px ${-Math.floor(cell / ATLAS.columns) * h}px`
      cat.style.transform = `translate(${x - size / 2}px,${y - drop}px) scaleX(${face})`
    }

    addEventListener('pointermove', onMove, { passive: true })
    addEventListener('pointerdown', onDown, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)
    last = performance.now()
    raf = requestAnimationFrame(tick)

    return {
      active: true,
      get state() { return { clip, x, y, face } },
      stop() {
        cancelAnimationFrame(raf)
        removeEventListener('pointermove', onMove)
        removeEventListener('pointerdown', onDown)
        document.documentElement.removeEventListener('pointerleave', onLeave)
        root.remove()
        style.remove()
      },
    }
  }
  window.StickerCat = { start, atlas: ATLAS }
})()
