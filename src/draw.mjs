// Original sticker-style black cat. Everything is drawn facing right in a W x H space.
import { createCanvas, Path2D } from '@napi-rs/canvas'

export const W = 160
export const H = 140
export const ANCHOR = { x: 133, y: 90 } // where the swatting paw lands
const GROUND = 120
const TAU = Math.PI * 2
const C = {
  fur: '#1d1b26', far: '#302d3d', seam: '#5b566e', paper: '#fffdf6', rim: '#b9b4c4',
  eye: '#9be8c8', pupil: '#14121b', pink: '#f2a0a8', scarf: '#f0654f', scarfDark: '#c9432f',
}
const { sin, cos, max, min } = Math
const lerp = (a, b, t) => a + (b - a) * t

const line = (pts, w, color = C.fur, seam = false) => ({ pts, w, color, seam })
const blob = (path, color = C.fur, seam = false) => ({ path, color, seam })
const oval = (x, y, rx, ry = rx, rot = 0) => {
  const p = new Path2D()
  p.ellipse(x, y, rx, ry, rot, 0, TAU)
  return p
}
function hull(a, ra, b, rb) {
  const dir = Math.atan2(b[1] - a[1], b[0] - a[0])
  const off = Math.acos((ra - rb) / Math.hypot(b[0] - a[0], b[1] - a[1]))
  const p = new Path2D()
  p.arc(a[0], a[1], ra, dir + off, dir - off + TAU)
  p.arc(b[0], b[1], rb, dir - off, dir + off)
  p.closePath()
  return p
}

function paint(ctx, part, grow, color) {
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.fillStyle = ctx.strokeStyle = color
  if (part.pts) {
    const p = part.pts
    ctx.lineWidth = part.w + grow * 2
    ctx.beginPath()
    ctx.moveTo(...p[0])
    for (let i = 1; i < p.length - 1; i++) {
      const end = i === p.length - 2 ? p[i + 1] : [(p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2]
      ctx.quadraticCurveTo(...p[i], ...end)
    }
    if (p.length === 2) ctx.lineTo(...p[1])
    ctx.stroke()
  } else {
    ctx.fill(part.path)
    if (grow) { ctx.lineWidth = grow * 2; ctx.stroke(part.path) }
  }
}

function leg(hip, foot, bend, far) {
  const color = far ? C.far : C.fur
  const knee = [(hip[0] + foot[0]) / 2 + bend, (hip[1] + foot[1]) / 2]
  return [line([hip, knee, foot], 11, color, !far), blob(oval(foot[0] + 2.5, foot[1] - 0.5, 7.5, 5), color, !far)]
}

function headParts({ x, y, tilt = 0, ear = 0 }) {
  const c = cos(tilt), s = sin(tilt)
  const at = (px, py) => [x + px * c - py * s, y + px * s + py * c]
  const poly = (...pts) => {
    const p = new Path2D()
    pts.forEach((q, i) => (i ? p.lineTo(...at(...q)) : p.moveTo(...at(...q))))
    p.closePath()
    return p
  }
  return {
    at,
    parts: [
      blob(poly([-23, -5], [-20 - ear, -34 + ear], [-2, -17]), C.fur, true),
      blob(poly([5, -17], [21 + ear, -33 + ear], [24, -4]), C.fur, true),
      blob(oval(x, y, 27, 21.5, tilt), C.fur, true),
    ],
    inner: [
      blob(poly([-18.5, -13], [-17.5 - ear, -26 + ear], [-8.5, -17.5]), C.pink),
      blob(poly([11, -17], [18.5 + ear, -25.5 + ear], [20, -11.5]), C.pink),
    ],
  }
}

function face(ctx, head, { open = 1, look = 0, mouth = 0 }) {
  ctx.save()
  ctx.translate(head.x, head.y)
  ctx.rotate(head.tilt || 0)
  ctx.lineCap = 'round'
  for (const ex of [-6, 16]) {
    if (open < 0.2) {
      ctx.strokeStyle = C.eye
      ctx.lineWidth = 2.4
      ctx.beginPath()
      ctx.arc(ex, -1, 5, 0.15 * Math.PI, 0.85 * Math.PI)
      ctx.stroke()
      continue
    }
    ctx.fillStyle = C.eye
    ctx.fill(oval(ex, 0, 6, 7 * open))
    ctx.fillStyle = C.pupil
    ctx.fill(oval(ex + 1.2 + look, 0, 3.3, min(5.4, 6.4 * open)))
    ctx.fillStyle = C.paper
    ctx.fill(oval(ex + 2.6 + look, -2.4 * open, 1.5))
  }
  ctx.fillStyle = C.pink
  ctx.fill(oval(6, 8, 2.6, 1.8))
  if (mouth) ctx.fill(oval(6, 13.5, 3, 3.2 * mouth))
  ctx.strokeStyle = C.rim
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.arc(3, 10.5, 3, 0, 0.8 * Math.PI)
  ctx.moveTo(12, 10.5)
  ctx.arc(9, 10.5, 3, 0.2 * Math.PI, Math.PI)
  ctx.stroke()
  ctx.restore()
}

function scarf(x, y, flap) {
  const p = new Path2D()
  p.moveTo(x - 13, y - 3)
  p.lineTo(x + 13, y - 1)
  p.lineTo(x + 3 - flap, y + 14)
  p.closePath()
  return [blob(p, C.scarf), line([[x - 14, y - 4], [x, y], [x + 14, y - 3]], 5, C.scarfDark)]
}

// --- poses: t runs 0..1 through the clip -------------------------------------

function gait(t, run) {
  const a = t * TAU
  const stride = run ? 19 : 11
  const lift = run ? 11 : 7
  const bob = run ? sin(a) * 4 : sin(a * 2) * 1.3
  const pitch = run ? cos(a) * 3 : 0
  const hip = [51, 91 + bob + pitch]
  const chest = [84, 89 + bob - pitch]
  const foot = (x, phase) => {
    const p = (((t + phase) % 1) + 1) % 1
    const k = p < 0.5 ? p * 2 : (p - 0.5) * 2
    return p < 0.5
      ? [x + lerp(stride, -stride, k), GROUND - 5]
      : [x - cos(k * Math.PI) * stride, GROUND - 5 - sin(k * Math.PI) * lift]
  }
  const ph = run ? [0, 0.12, 0.5, 0.62] : [0, 0.5, 0.25, 0.75]
  const head = { x: 100, y: 62 + bob * 0.6 - pitch * 0.5, tilt: run ? 0.05 : sin(a * 2) * 0.02, ear: run ? 4 : 0 }
  const sway = sin(a) * 4
  const tail = run
    ? [[40, hip[1] - 4], [26, hip[1] - 9], [21, 78 + sway], [14, 72 - sway]]
    : [[39, hip[1] - 4], [22, 88], [21, 66], [15 + sway, 52]]
  return {
    head,
    face: {},
    parts: [
      ...leg([54, hip[1] + 6], foot(56, ph[1]), -4, true),
      ...leg([86, chest[1] + 6], foot(88, ph[3]), 2, true),
      line(tail, 8.5),
      blob(hull(hip, 17, chest, 16)),
      ...leg([49, hip[1] + 6], foot(48, ph[0]), -4),
      ...leg([82, chest[1] + 6], foot(80, ph[2]), 2),
      ...scarf(89, 82 + bob, run ? 9 + sway : sway * 0.6),
    ],
  }
}

function sit(t, paw) {
  const a = t * TAU
  const breath = sin(a) * 0.8
  const chest = [79, 90 - breath * 0.6]
  const head = { x: 88, y: 60 - breath, tilt: 0, ear: 0 }
  const tip = sin(a) * 7
  const parts = [
    line([[48, 110], [32, 118], [20, 108], [17 + tip, 92]], 8.5),
    ...leg([86, 94], [91, GROUND - 5], 0, true),
    blob(hull([60, 101], 18, chest, 15)),
    blob(oval(57, 104, 15.5, 14), C.fur, true),
    blob(oval(67, GROUND - 5, 10, 5), C.fur, true),
  ]
  if (!paw) parts.push(...leg([80, 94], [80, GROUND - 5], 0))
  parts.push(...scarf(83, 82, tip * 0.2))
  const over = paw
    ? [line([[84, 94], [(84 + paw[0]) / 2, max(94, paw[1]) + 5], paw], 11, C.fur, true), blob(oval(...paw, 7.5, 6.5), C.fur, true)]
    : []
  return { head, face: {}, parts, over }
}

function sleep(t) {
  const b = sin(t * TAU)
  return {
    head: { x: 97, y: 95 - b * 0.7, tilt: 0.1, ear: 2 },
    face: { open: 0 },
    parts: [
      blob(oval(68, 101 - b * 0.8, 35, 18 + b * 0.9)),
      line([[73, 82], [66, 96], [74, 110]], 6, C.scarf),
    ],
    over: [line([[36, 106], [38, 119], [62, 117], [82, 115]], 9, C.fur, true)],
    zzz: t,
  }
}

const SWAT = [[104, 84], [116, 70], [129, 79], [133, 90], [122, 97], [100, 104]]

export const CLIPS = {
  idle: { frames: 16, fps: 8, loop: true },
  walk: { frames: 8, fps: 12, loop: true },
  run: { frames: 8, fps: 16, loop: true },
  swat: { frames: 6, fps: 18, loop: false },
  sleep: { frames: 12, fps: 6, loop: true },
}

function pose(name, i) {
  const t = i / CLIPS[name].frames
  if (name === 'walk' || name === 'run') return gait(t, name === 'run')
  if (name === 'sleep') return sleep(t)
  if (name === 'swat') {
    const p = sit(0, SWAT[i])
    p.head.x += [0, 1, 5, 6, 4, 1][i]
    p.head.tilt = [0, -0.05, 0.06, 0.08, 0.04, 0][i]
    p.face = { look: 1, mouth: i > 0 && i < 5 ? 1 : 0 }
    p.hit = i === 3
    return p
  }
  const p = sit(t)
  p.face = { open: i === 10 || i === 12 ? 0.5 : i === 11 ? 0 : 1 }
  if (i === 5) p.head.ear = 3
  return p
}

function zed(ctx, x, y, s, alpha) {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.lineJoin = ctx.lineCap = 'round'
  for (const [color, w] of [[C.paper, 7], [C.fur, 2.6]]) {
    ctx.strokeStyle = color
    ctx.lineWidth = w
    ctx.beginPath()
    ctx.moveTo(x, y); ctx.lineTo(x + s, y); ctx.lineTo(x, y + s); ctx.lineTo(x + s, y + s)
    ctx.stroke()
  }
  ctx.restore()
}

export function drawFrame(ctx, scale, name, i) {
  const p = pose(name, i)
  const head = headParts(p.head)
  const over = p.over || []
  const all = [...p.parts, ...head.parts, ...over]

  // Die-cut border: one union silhouette, hairline rim first and paper on top.
  for (const part of all) paint(ctx, part, 5, C.rim)
  for (const part of all) paint(ctx, part, 4.2, C.paper)

  // Fur lives on its own layer so seams are clipped to what is already there.
  const layer = createCanvas(W * scale, H * scale)
  const l = layer.getContext('2d')
  l.scale(scale, scale)
  const seam = (part) => {
    l.globalCompositeOperation = 'source-atop'
    paint(l, part, 1.1, C.seam)
    l.globalCompositeOperation = 'source-over'
  }
  const put = (part) => {
    if (part.seam) seam(part)
    paint(l, part, 0, part.color)
  }
  p.parts.forEach(put)
  head.parts.forEach(seam) // all head seams first, so ears and skull read as one shape
  for (const part of [...head.parts, ...head.inner]) paint(l, part, 0, part.color)
  face(l, p.head, p.face)
  over.forEach(put)
  ctx.drawImage(layer, 0, 0, W, H)

  if (p.zzz !== undefined) {
    for (const k of [0, 0.5]) {
      const u = (p.zzz + k) % 1
      zed(ctx, 118 + u * 16, 62 - u * 44, 6 + u * 6, min(1, sin(u * Math.PI) * 1.6))
    }
  }
  if (p.hit) {
    ctx.lineCap = 'round'
    for (const [color, w] of [[C.paper, 5], [C.scarf, 2.6]]) {
      ctx.strokeStyle = color
      ctx.lineWidth = w
      ctx.beginPath()
      for (const r of [-1.5, -0.95, 1.2]) {
        ctx.moveTo(ANCHOR.x + cos(r) * 15, ANCHOR.y + sin(r) * 15)
        ctx.lineTo(ANCHOR.x + cos(r) * 22, ANCHOR.y + sin(r) * 22)
      }
      ctx.stroke()
    }
  }
}
