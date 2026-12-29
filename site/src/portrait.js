/** A picture of each cat, cut to its outline. `names` are coats, a colour after # included. */
export function portraits(names) {
  const { clan } = window.CursorSprite, out = {}
  const views = new Map()
  for (const name of names) {
    const kind = clan[name.split('#')[0]]
    if (!views.has(kind)) views.set(kind, kind.createView(120, 2, name))
    const view = views.get(kind)
    if (!view) continue
    view.wear(name)
    const pose = new Float32Array(kind.size) // as many bones as it has
    kind.sample(pose, 'sit', 0.5)
    if (!view.draw(pose, 0.95, {}, { shut: kind.shutness(pose) })) continue
    const { width: w, height: h } = view.canvas
    const g = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true })
    g.drawImage(view.canvas, 0, 0)
    const { data } = g.getImageData(0, 0, w, h)
    let [l, t, r, b] = [w, h, 0, 0]
    for (let i = 3, n = 0; i < data.length; i += 4, n++) {
      if (data[i] < 9) continue
      const x = n % w, y = (n / w) | 0
      l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y)
    }
    out[name] = g.getImageData(l, t, r - l + 1, b - t + 1)
  }
  for (const view of views.values()) view?.dispose()
  return out
}
