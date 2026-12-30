  // ------------------------------------------------------------------ model
  // Skins the cat on the CPU's say-so and draws it flat: one pass for colour, depth and
  // normals, one that finds contour lines, one that inks and cuts out the result.

  const ELEVATION = (35 * Math.PI) / 180
  const SIN = Math.sin(ELEVATION), COS = Math.cos(ELEVATION)
  const TAU = Math.PI * 2
  // What the canvas shows, in floor units, and where the cat's floor point sits in it.
  const VIEW = { w: 3.1, h: 2.85, x: 1.55, y: 2.1 }
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
  const wrap = (a) => a - TAU * Math.round(a / TAU)

  /** How many CSS pixels one floor unit takes, for a cat of a size. */
  const unitOf = (size) => size / 2.45
  const PLAIN = DATA.defaultCoat || 'black' // the coat it has when none is asked for

  const BONES = DATA.parents.length
  const CALM = { step: 0.82, beat: 0.93, bounce: 0.72, lean: 0.85, tail: 1.4, ears: 0.8, tempo: 0.88, moves: ['groom', 'groom', 'stretch', 'meow'] } // the sleek cats glide
  const LENGTH = BONES * 12
  const BIND = floats(DATA.bind), HOME = floats(DATA.home), CLOSED = floats(DATA.closed), STREAM = floats(DATA.stream)
  // How this one carries itself, next to an ordinary cat: how high and how often it steps, how much it bounces,
  // leans into things, swings its tail and ears, how briskly it does its moves, and which it does when bored.
  const STYLE = { step: 1, beat: 1, bounce: 1, lean: 1, tail: 1, ears: 1, tempo: 1, moves: ['groom', 'stretch', 'meow'], ...(DATA.style || (DATA.paint ? null : CALM)) }
  const CLIPS = Object.fromEntries(Object.entries(DATA.clips).map(([n, c]) => [n, c.seconds ? { ...c, seconds: c.seconds / STYLE.tempo } : c]))
  // The blow of the right button, for models without one of their own: once round, and the paw comes down out of the turn.
  CLIPS.pawSpin ??= { ...CLIPS.pawR, loop: false, turn: Array.from({ length: CLIPS.pawR.count }, (_, i) => 360 * (1 - (1 - Math.min(1, i / (CLIPS.pawR.count - 1 || 1) / 0.42)) ** 1.4)) }
  const ON_HEAD = DATA.parents.map((p, i) => { while (i >= 0 && i !== DATA.head) i = DATA.parents[i]; return i === DATA.head })

  /** out = a * b for 3x4 matrices stored by rows. */
  function mul(out, o, a, i, b, j) {
    for (let r = 0; r < 12; r += 4) {
      const [x, y, z, w] = [a[i + r], a[i + r + 1], a[i + r + 2], a[i + r + 3]]
      for (let c = 0; c < 4; c++) out[o + r + c] = x * b[j + c] + y * b[j + 4 + c] + z * b[j + 8 + c] + (c === 3 ? w : 0)
    }
  }

  /** A point, seen through the 3x4 matrix at `o`. */
  const through = (m, o, p) => [0, 4, 8].map((r) => m[o + r] * p[0] + m[o + r + 1] * p[1] + m[o + r + 2] * p[2] + m[o + r + 3])

  /** Where every bone is in the model's space, from where each is on its parent. */
  function compose(out, pose) {
    for (let b = 0; b < BONES; b++) {
      const p = DATA.parents[b]
      if (p < 0) out.set(pose.subarray(b * 12, b * 12 + 12), b * 12)
      else mul(out, b * 12, out, p * 12, pose, b * 12)
    }
    return out
  }

  /** The two frames of a clip that u in 0..1 lies between, and how far it is on to the second. */
  function framesAt(c, u) {
    const cyclic = c.loop || !c.seconds
    const at = cyclic ? (u - Math.floor(u)) * c.count : clamp(u, 0, 1) * (c.count - 1)
    const i = Math.min(Math.floor(at), c.count - 1)
    return [i, cyclic ? (i + 1) % c.count : Math.min(i + 1, c.count - 1), at - i]
  }

  /** Fill `out` with a clip's pose at u in 0..1; returns how far the clip has spun the cat, in radians. */
  function sample(out, name, u) {
    const c = CLIPS[name], [i, j, f] = framesAt(c, u)
    out.set(HOME)
    for (const [bone, start, moves] of c.tracks) {
      const a = (start + i * moves) * 12, b = (start + j * moves) * 12, o = bone * 12
      for (let k = 0; k < 12; k++) out[o + k] = STREAM[a + k] + (STREAM[b + k] - STREAM[a + k]) * f
    }
    if (DATA.tuck && (name === 'ball' || name === 'curl')) { // a tail longer than the one the roll was made for
      const by = (DATA.tuck * Math.PI / 180) * (name === 'ball' ? 1 : smooth(0.4, 1, u)), n = Math.cos(by), m = Math.sin(by)
      for (const b of RIG.tail.slice(1).flat()) {
        for (let o = b * 12; o < b * 12 + 12; o += 4) {
          const y = out[o + 1], z = out[o + 2]
          out[o + 1] = y * n - z * m
          out[o + 2] = z * n + y * m
        }
      }
    }
    return c.turn ? ((c.turn[i] + (c.turn[j] - c.turn[i]) * f) * Math.PI) / 180 : 0
  }

  /** How far a clip has turned to the viewer at u in 0..1: 0 not at all, 1 altogether. */
  function fronting(name, u) {
    const { front } = CLIPS[name]
    if (!front) return 0
    const [i, j, f] = framesAt(CLIPS[name], u)
    return front[i] + (front[j] - front[i]) * f
  }

  /** Lay the head over to one side, by degrees. */
  function cockHead(pose, by) {
    const o = RIG.head * 12, turned = about([1, 5, 9].map((i) => BIND[o + i]), -by * Math.PI / 180) // about the way it faces, as the bone sees it
    for (let i = o; i < o + 12; i += 4) turned([pose[i], pose[i + 1], pose[i + 2]]).forEach((v, j) => { pose[i + j] = v })
  }

  /** Swing a foreleg or an arm off its way: so many degrees up, and out to its own side. */
  function swing(pose, side, up, out) {
    const b = RIG.legs[`F${side}`]?.[0] ?? bonesOf(RIG.arms?.[side]?.[0])[0]
    if (b === undefined) return
    const o = b * 12, p = DATA.parents[b] * 12
    for (const [axis, by] of [[0, -up], [2, side === 'L' ? out : -out]]) {
      const turned = about([0, 4, 8].map((r) => BIND[p + r + axis]), by * Math.PI / 180) // the axis, as the parent sees it
      for (let j = o; j < o + 3; j++) turned([pose[j], pose[j + 4], pose[j + 8]]).forEach((v, i) => { pose[j + i * 4] = v })
    }
  }

  /** Left and right swapped: each bone does what its twin across the body did, in a mirror. */
  const mirror = (() => {
    const FLIP = [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], rest = [], twin = [], turn = [], back = []
    const times = (a, b) => { const o = Array(12); mul(o, 0, a, 0, b, 0); return o }
    const undo = (m, i) => { const o = Array(12); invert(o, Float64Array.from(m), i); return o }
    for (let b = 0; b < BONES; b++) rest.push(undo(BIND, b * 12))
    // The twin hangs from the twin of the parent, where the mirror puts it, and points the same way there.
    const across = (b, o) => [3, 7, 11, 1, 5, 9].reduce((sum, i) => sum + Math.abs(rest[b][i] * (i < 4 ? -1 : 1) - rest[o][i]), 0)
    const cost = (b, o) => across(b, o) + (twin.includes(o) ? 2e-3 : 0) // of several in one place, each gets its own
    for (let b = 0; b < BONES; b++) {
      const p = DATA.parents[b]
      let best = b
      for (let o = 0; o < BONES; o++) if (DATA.parents[o] === (p < 0 ? p : twin[p]) && cost(b, o) < cost(b, best) - 1e-3) best = o
      twin.push(best)
      turn.push(times(times(BIND.subarray(best * 12, best * 12 + 12), FLIP), rest[b]))
      back.push(p < 0 ? FLIP : undo(turn[p], 0))
    }
    const was = new Float32Array(LENGTH), half = new Float32Array(12)
    return (pose) => {
      was.set(pose)
      for (let b = 0; b < BONES; b++) { mul(half, 0, back[b], 0, was, twin[b] * 12); mul(pose, b * 12, half, 0, turn[b], 0) }
    }
  })()

  function shutEyes(out, k) {
    DATA.lids.forEach((bone, n) => {
      for (let i = 0; i < 12; i++) out[bone * 12 + i] += (CLOSED[n * 12 + i] - out[bone * 12 + i]) * k
    })
  }

  /** How closed the eyes are, 0 to 1, read off the lids themselves. */
  function shutness(pose) {
    let near = 0, far = 0
    DATA.lids.forEach((bone, n) => {
      for (const i of [3, 7, 11]) {
        const span = CLOSED[n * 12 + i] - HOME[bone * 12 + i]
        near += (pose[bone * 12 + i] - HOME[bone * 12 + i]) * span
        far += span * span
      }
    })
    return clamp(near / far, 0, 1)
  }

  const PAINT = !!DATA.paint
  // The painted cat has no texture: cap, face and ear folds are inked from the place each bit of
  // skin had when the model was built, so their edges stay sharp at any size.
  const LOOK = DATA.look, FACE = !!LOOK && LOOK.face !== false
  const PLAINFACE = LOOK?.muzzle === 'none' // without the freckles of a cat
  const SHADE = DATA.shade ? { tone: [0.80, 0.76, 0.86], edge: 0.12, rim: 0.35, soft: 0, fur: 0, ...DATA.shade } : null // two tones and a bright edge, instead of flat colour
  const JELLY = LOOK?.jelly // how much shows through the middle, how wide the part it stands on is, and the bubbles in it
  const VERTEX = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 pos; layout(location=1) in vec3 nor; layout(location=2) in vec2 tex;
  layout(location=3) in vec4 bone; layout(location=4) in vec4 weight; layout(location=5) in float lid; layout(location=6) in vec3 paint;
  uniform vec4 B[${BONES * 3}]; uniform vec2 turn; uniform vec4 view; uniform float pivot;
  out vec2 uv; out vec3 n; out float d; out float eye; out vec3 vcol, at, up, ray;
  const float S = ${SIN.toFixed(6)}, C = ${COS.toFixed(6)};
  vec3 seen(vec3 p) { // x right, y down the screen, z towards the camera
    vec2 f = vec2(-p.y, -p.x);
    vec2 g = vec2(f.x * turn.x - f.y * turn.y, f.x * turn.y + f.y * turn.x);
    return vec3(g.x, g.y * S - p.z * C, g.y * C + p.z * S);
  }
  void main() {
    vec4 p = vec4(pos, 1.0), q = vec4(nor, 0.0); vec3 a = vec3(0.0), m = vec3(0.0);
    for (int i = 0; i < 4; i++) {
      int b = int(bone[i] + 0.5) * 3; float w = weight[i];
      a += w * vec3(dot(B[b], p), dot(B[b + 1], p), dot(B[b + 2], p));
      m += w * vec3(dot(B[b], q), dot(B[b + 1], q), dot(B[b + 2], q));
    }
    a.y -= pivot;
    vec3 s = seen(a);
    ${JELLY ? `mat3 body = mat3(0.0); // turned on its side
    for (int i = 0; i < 4; i++) { int b = int(bone[i] + 0.5) * 3; body += weight[i] * mat3(B[b].xyz, B[b + 1].xyz, B[b + 2].xyz); }
    mat3 back = inverse(body);
    m = back * nor; // it is squashed so far that the short way of turning normals shows
    // Which way the viewer is, as the skin saw it before it was bent.
    ray = vec3(-turn.x * C, -turn.y * C, S) * back;` : 'ray = vec3(0.0);'}
    n = seen(m); uv = tex; d = s.z; eye = lid; vcol = paint; at = pos; up = nor;
    gl_Position = vec4((s.x + view.x) / view.z * 2.0 - 1.0, 1.0 - (s.y + view.y) / view.w * 2.0, -s.z * 0.25, 1.0);
  }`
  const GLANCE = 0.034 // how far the pupils can slide to a side
  const num = (v) => v.toFixed(5), vec = (a) => `vec${a.length}(${a.map(num).join(', ')})`
  /** The cap's edge as GLSL: a smooth curve through the knots, cut into short straight pieces. */
  const capEdge = (knots) => {
    const at = (i) => knots[clamp(i, 0, knots.length - 1)]
    const pts = [knots[0]]
    for (let i = 0; i < knots.length - 1; i++) {
      const [p, a, b, q] = [i ? at(i - 1) : at(0), at(i), at(i + 1), at(i + 2)]
      const h = b[0] - a[0], ma = (b[1] - p[1]) / (b[0] - p[0]), mb = (q[1] - a[1]) / (q[0] - a[0])
      for (let k = 1; k <= 4; k++) {
        const t = k / 4, t2 = t * t, t3 = t2 * t
        pts.push([a[0] + h * t, (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * h * ma + (3 * t2 - 2 * t3) * b[1] + (t3 - t2) * h * mb])
      }
    }
    return pts.slice(1).map((b, i) => `if (a < ${num(b[0])}) return mix(${num(pts[i][1])}, ${num(b[1])}, (a - ${num(pts[i][0])}) / ${num(b[0] - pts[i][0])});`).join('\n    ') + `\n    return ${num(pts.at(-1)[1])};`
  }
  /** A pen line as GLSL: smooth through its points, its width running from one end to the other. */
  const penLine = ([from, to, knots]) => {
    const at = (i) => knots[clamp(i, 0, knots.length - 1)], cuts = 3, pts = []
    for (let i = 0; i < (knots.length - 1) * cuts + 1; i++) {
      const k = Math.min(Math.floor(i / cuts), knots.length - 2), t = i / cuts - k
      const [p, a, b, q] = [at(k - 1), at(k), at(k + 1), at(k + 2)]
      pts.push([0, 1].map((j) => 0.5 * (2 * a[j] + (b[j] - p[j]) * t + (2 * p[j] - 5 * a[j] + 4 * b[j] - q[j]) * t * t + (3 * a[j] - p[j] - 3 * b[j] + q[j]) * t * t * t)))
    }
    return pts.slice(1).map((b, i) => `hair = min(hair, stroke(e, ${vec(pts[i])}, ${vec(b)}) - PEN * ${num(from + ((to - from) * (i + 0.5)) / (pts.length - 1))});`)
  }
  /** A patch of colour as GLSL: whatever skin lies inside an ellipsoid, on both sides unless told otherwise. */
  const patch = ({ colour, at, size, turn = [0, 0, 0], mirror = true }) => {
    const [[a, b], [c, d], [e, f]] = turn.map((v) => [Math.cos((v * Math.PI) / 180), Math.sin((v * Math.PI) / 180)])
    // Its axes: turned about x, then y, then z.
    const axes = [[c * e, c * f, -d], [b * d * e - a * f, b * d * f + a * e, b * c], [a * d * e + b * f, a * d * f - b * e, a * c]]
    return `{ vec3 q = ${mirror ? 'vec3(abs(at.x), at.yz)' : 'at'} - ${vec(at)}; if (length(vec3(${axes.map((v) => `dot(q, ${vec(v)})`).join(', ')}) / ${vec(size)}) < 1.0) c = ${vec(colour)}; }`
  }
  const FEATURES = !FACE ? '' : `
  float oval(vec2 p, vec2 r) { float k = length(p / r); return k * (k - 1.0) / max(length(p / (r * r)), 1e-4); }
  /** A pupil scrawled round and round with a black pen: wobbly loops, with slivers of white left between. */
  bool scrawl(vec2 q, float size) {
    if (length(q) < size * 0.30) return length(q - size * vec2(-0.10, 0.12)) > size * 0.07;
    for (int i = 0; i < 7; i++) {
      float k = float(i), way = k * 2.4;
      vec2 o = q / size - 0.085 * vec2(cos(way), sin(way * 1.3)); // every loop has its own middle
      float a = atan(o.y, o.x), r = 0.98 - k * 0.125;
      float loop = r * (1.0 + 0.085 * sin(2.0 * a + way) + 0.03 * sin(5.0 * a - way * 2.0));
      if (abs(length(o) - loop) < (i == 2 ? 0.062 : 0.090)) return true;
    }
    return false;
  }
  vec3 eyes(vec3 c, vec2 f) {
    float side = sign(f.x);
    vec2 p = vec2(abs(f.x), f.y) - ${vec(LOOK.eye)};
    vec2 size = ${vec(LOOK.eyeSize)};
    if (shut > 0.72) { // a contented curve
      float y = 11.0 * p.x * p.x - 0.040;
      return abs(p.x) < 0.072 && abs(p.y - y) < PEN * 1.25 * sqrt(1.0 + 484.0 * p.x * p.x) ? INK : c;
    }
    // Round above, flatter below. When the pupil slides to one side, the lids draw together on the other.
    float bare = clamp(-side * gaze.x / ${num(GLANCE)} * p.x / size.x, 0.0, 1.0);
    size.y *= (1.0 - shut) * (p.y < 0.0 ? 0.88 : 1.0) * (1.0 - 0.30 * bare * bare);
    // The upper lid hangs a touch lower towards the nose: a sly look. Fright and dizziness lift it.
    float lid = (${num(0.067 + 0.03 * (1 - (LOOK.sly ?? 1)))} + ${num(0.13 * (LOOK.sly ?? 1))} * p.x - 2.0 * p.x * p.x) * (1.0 - shut) + 0.08 * max(smoothstep(16.0, 11.0, iris.x), iris.y);
    float a = oval(p, size), b = p.y - lid, h = max(0.020 - abs(a - b), 0.0) / 0.020;
    float edge = max(a, b) + h * h * 0.005;
    if (edge < 0.0) {
      c = vec3(0.995, 0.99, 0.98);
      vec2 q = vec2(p.x * side - gaze.x, p.y - gaze.y + 0.003);
      ${LOOK.iris
    ? `if (length(q) < 0.080) c = ${vec(LOOK.iris)};
      if (length(q) < min(iris.x * 0.0022, 0.070)) c = INK;
      if (length(q - vec2(-0.024, 0.030)) < 0.018) c = vec3(1.0);`
    : 'if (scrawl(q, min(iris.x * 0.0030, 0.084))) c = INK;'}
      float coil = fract(atan(p.y, p.x) / 6.2832 + length(p) / 0.036 - iris.z);
      if (length(p / size) < iris.y) c = coil < 0.42 ? INK : vec3(1.0);
    }
    bool gap = bare > 0.66 && bare < 0.84 && p.y < 0.0; // the pen lifts under the white
    return !gap && abs(edge) < PEN * (p.y > 0.0 ? 1.4 : 0.95) ? INK : c;
  }
  /** A small nose and a mouth that is closed. */
  vec3 muzzle(vec3 c, vec2 f) {
    vec2 p = vec2(abs(f.x), f.y - ${num(LOOK.mouth)});
    float side = p.x - 0.030 * clamp((p.y - 0.004) / 0.020, 0.0, 1.0);
    float nose = max(max(side, p.y - 0.030), 0.004 - p.y);
    if (nose < 0.0) c = ${vec(LOOK.nose || LOOK.tongue)};
    if (abs(nose) < PEN * 0.6 || stroke(p, vec2(0.0, 0.004), vec2(0.0, -0.014)) < PEN * 0.7) c = INK;
    vec2 q = p - vec2(0.026, -0.012);
    return q.y < 0.0 && abs(length(q) - 0.026) < PEN * 0.75 ? INK : c;
  }
  vec3 mouth(vec3 c, vec2 f) {
    f.y -= 0.07 * f.x; // a slightly lopsided grin
    vec2 p = vec2(abs(f.x), f.y - ${num(LOOK.mouth)}) / vec2(1.0, 1.18);
    float lip = length(p - vec2(0.024, 0.010)) - 0.024;
    vec2 j = abs(p - vec2(0.0, -0.040)) / vec2(0.040 + 0.14 * (p.y + 0.040), 0.052);
    float jaw = (pow(j.x * j.x * j.x + j.y * j.y * j.y, 1.0 / 3.0) - 1.0) * 0.042;
    if (lip > 0.0 && p.y < 0.008 && jaw < 0.0) {
      c = vec3(0.30, 0.10, 0.12);
      if (oval(p - vec2(0.0, -0.066), vec2(0.028, 0.023)) < 0.0) c = ${vec(LOOK.tongue)};
      // two fangs above, a row of small teeth below
      if (p.y > -0.040 && abs(p.x - 0.026) < 0.42 * (p.y + 0.040)) c = vec3(1.0);
      if (p.y < -0.086 + 0.014 * abs(fract(p.x * 52.0) * 2.0 - 1.0)) c = vec3(1.0);
      if (jaw > -PEN) c = INK;
    }
    if (p.y < 0.012 && abs(lip) < PEN * 0.9) c = INK;
    float chin = p.y + 0.112 - 9.0 * p.x * p.x;
    return p.x < 0.022 && abs(chin) < PEN * 0.7 ? INK : c;
  }`
  const INKED = !LOOK ? 'vec4 inked() { return vec4(vcol, 1.0); }' : `
  const vec3 INK = ${vec(DATA.ink)};
  const float PEN = 0.0075; // half the width of a stroke
  float capEdge(float a) {
    ${LOOK.cap ? capEdge(LOOK.cap) : 'return 1e3;'}
  }
  float stroke(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, l = b - a; return length(q - l * clamp(dot(q, l) / dot(l, l), 0.0, 1.0)); }
  ${FEATURES}
  /** Lines between the toes, at the front of each paw. */
  vec3 toes(vec3 c) {
    if (at.z > 0.13 || up.y > 0.0 || at.y > 0.2) return c;
    vec2 p = vec2(abs(abs(at.x) - (at.y < 0.0 ? 0.175 : 0.205)), at.z);
    return stroke(p, vec2(0.042, 0.0), vec2(0.030, 0.112)) < PEN * 0.8 ? INK : c;
  }
  vec3 marked(vec3 c) {
    ${(LOOK.patches || []).map(patch).join('\n    ')}
    return c;
  }
  uniform vec3 mark; uniform vec4 claw; // colour of the markings; that of the claws, and whether it has one
  vec4 inked() { // colour, and in alpha which area this is: a line is drawn where areas meet
    if (uv.y > 0.1) return vec4(mix(vcol, claw.rgb, claw.a), 0.95 - 0.1 * floor(uv.y * 4.0 + 0.5));
    float turned = atan(at.x, ${num(LOOK.axis)} - at.y), a = abs(turned);
    float fray = 0.13 * abs(fract(atan(at.x, at.z - 0.44) * 1.6) * 2.0 - 1.0);
    if (uv.x > 0.42 + fray) return vec4(marked(mark), 0.95);
    if (uv.x < -0.4 && at.z > 1.08 || at.z > 0.80 && atan(at.z - ${num(LOOK.capMiddle)}, length(vec2(at.x, at.y - ${num(LOOK.axis)}))) > radians(capEdge(a))) {
      vec3 c = marked(mark);
      ${LOOK.inner ? `if (uv.x < -0.5 && up.y < -0.35 ) { vec2 q = vec2(abs(at.x), at.z) - ${vec(LOOK.inner.at)}; q.x -= q.y * ${num(LOOK.inner.lean || 0)}; if (length(q / ${vec(LOOK.inner.size)}) < 1.0) c = ${vec(LOOK.inner.colour)}; }` : ''}
      vec2 e = vec2(abs(at.x), at.z);
      float fold = min(${[[9, 9, 9, 10], ...(LOOK.folds || [])].map(([a, b, c, d]) => `stroke(e, ${vec([a, b])}, ${vec([c, d])})`).reduce((a, b) => `min(${a}, ${b})`)}, 1.0);
      return vec4(up.y < -0.5 && fold < PEN ? INK : c, 0.95);
    }
    vec3 c = vcol;
    c = marked(c);
    ${LOOK.toes ? 'c = toes(c);' : ''}
    ${FACE ? `if (at.z > ${num(PLAINFACE ? LOOK.eye[1] - 0.2 : 0.7)} && a < 1.2) {
      vec2 f = vec2(turned * ${num(LOOK.round)}, at.z), g = vec2(abs(f.x), f.y);
      ${PLAINFACE ? 'return vec4(eyes(c, f), 1.0);' : `c = ${LOOK.muzzle === 'small' ? 'muzzle' : 'mouth'}(eyes(c, f), f);`}
      float marks = min(stroke(g, vec2(0.090, 1.106), vec2(0.108, 1.115)), min(stroke(g, vec2(0.272, 0.888), vec2(0.306, 0.896)), stroke(g, vec2(0.278, 0.864), vec2(0.308, 0.870))));
      if (marks < PEN * 0.85) c = INK;
    }` : ''}
    if (at.y < -0.12 && at.z > 0.35 && at.z < 0.60) {
      vec2 e = at.xz;
      float hair = 1.0;
      ${(LOOK.chest || []).flatMap(penLine).join('\n      ')}
      if (hair < 0.0) c = INK;
    }
    return vec4(c, 1.0);
  }`
  /** Light in a clear body: it gathers opposite to where it comes in, and what is inside shifts against the skin. */
  const jelly = JELLY && `
  vec3 jelly(vec3 c, vec3 m) {
    vec3 v = normalize(ray), deep = c * c * vec3(0.62, 0.72, 0.62), light = mix(c, vec3(1.0), 0.42);
    float edge = pow(1.0 - clamp(m.z, 0.0, 1.0), 1.7);
    float glow = smoothstep(-0.15, 0.95, dot(m.xy, vec2(0.42, 0.80)));
    c = mix(mix(c, deep, 0.30 * smoothstep(0.35, -0.75, m.y)), light, 0.75 * glow);
    if (v.z > 0.05) { // the floor it stands on, through the body
      vec2 q = at.xy - v.xy * (at.z / v.z);
      c = mix(c, deep, 0.30 * smoothstep(0.03, -0.03, length(q) - ${num(JELLY.base)}));
    }
    c = mix(c, deep, 0.80 * edge);
    ${(JELLY.bubbles || []).map(([x, y, z, r]) => `{ vec3 q = ${vec([x, y, z])} - at; q -= v * dot(q, v); float k = length(q) / ${num(r)};
      if (k < 1.0) c = mix(c, light, 0.25 + 0.55 * k * k * k); }`).join('\n    ')}
    vec2 s = mat2(0.80, -0.60, 0.60, 0.80) * (m.xy - vec2(-0.40, -0.56)); // a window, and its little echo
    if (length(s / vec2(0.21, 0.105)) < 1.0 || length(m.xy - vec2(-0.66, -0.26)) < 0.060) c = vec3(1.0);
    return c;
  }`
  const SURFACE = `#version 300 es
  precision highp float;
  in vec2 uv; in vec3 n; in float d; in float eye; in vec3 vcol, at, up, ray; uniform sampler2D skin;
  uniform vec3 tone; uniform vec4 light; // colour of the shaded side; where it begins, how bright the edge is, how gradual it all is, and how deep the fur
  uniform vec3 iris, tint; // pupil size, swirl, swirl angle; colour
  uniform float shut; uniform vec2 gaze; // how closed the eyes are, and where the pupils have moved
  layout(location=0) out vec4 colour; layout(location=1) out vec4 shape;
  ${INKED}
  ${jelly || ''}
  float spark(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float grain(vec3 p) { // smooth noise, 0 to 1
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    vec2 o = vec2(0.0, 1.0);
    vec4 low = vec4(spark(i), spark(i + o.yxx), spark(i + o.xyx), spark(i + o.yyx)), high = vec4(spark(i + o.xxy), spark(i + o.yxy), spark(i + o.xyy), spark(i + o.yyy));
    vec4 k = mix(low, high, f.z); vec2 j = mix(k.xy, k.zw, f.y); return mix(j.x, j.y, f.x);
  }
  void main() {
    vec3 c; float alpha;
    if (${PAINT}) { vec4 k = inked(); c = k.rgb; alpha = k.a; }
    else {
      c = texture(skin, uv).rgb;
      alpha = eye > 0.25 ? 0.7 : 1.0;
      vec2 e = uv * 1024.0 - vec2(335.5, 384.5); // the iris has its own spot on the texture
      float r = length(e);
      if (r < 36.0) {
        c = r < iris.x ? vec3(0.05, 0.045, 0.07) : tint;
        if (length(e - vec2(6.0, -14.0)) < 9.0 || length(e - vec2(-8.0, 12.0)) < 3.5) c = vec3(1.0);
        float coil = fract(atan(e.y, e.x) / 6.2832 + r / 15.0 - iris.z);
        vec3 dizzy = coil < 0.42 ? vec3(0.05, 0.045, 0.07) : vec3(1.0);
        c = mix(c, dizzy, step(r / 36.0, iris.y));
      }
    }
    vec3 m = normalize(n);
    ${JELLY ? 'c = jelly(c, m);' : ''}
    if (tone.x < 1.0 && eye < 0.5) { // the light comes from the upper left, and a little of it round the edge from behind
      vec3 f = m;
      float hair = light.w * uv.x; // where the model says there is fur
      if (hair > 0.01) { // locks that hang down, each catching the light a little differently
        vec3 q = at * vec3(34.0, 34.0, 10.0) + vec3(0.0, 0.0, 1.5 * grain(at * 9.0));
        f = normalize(m + hair * vec3(grain(q) - 0.5, grain(q + 31.7) - 0.5, 0.0));
        c *= 1.0 - vec3(0.09, 0.12, 0.10) * hair * smoothstep(0.50, 0.70, grain(q + 7.3));
      }
      float lit = dot(f, vec3(-0.42, -0.62, 0.66)), wide = 0.05 + 0.60 * light.z;
      c *= mix(tone, vec3(1.0), smoothstep(light.x - wide, light.x + wide, lit));
      c = mix(c, vec3(1.0), light.y * smoothstep(0.62, 0.72 + 0.2 * light.z, 1.0 - m.z) * smoothstep(0.15, 0.35, lit));
    }
    colour = vec4(c, alpha);
    float v = clamp((d + 2.0) / 4.0, 0.0, 1.0) * 255.0;
    shape = vec4(floor(v) / 255.0, fract(v), m.x * 0.5 + 0.5, m.y * 0.5 + 0.5);
  }`
  const SCREEN = `#version 300 es
  void main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }`
  const LINES = `#version 300 es
  precision highp float;
  uniform sampler2D colour, shape; uniform float px; out vec4 mark;
  ivec2 size;
  vec4 at(ivec2 p) { return any(lessThan(p, ivec2(0))) || any(greaterThanEqual(p, size)) ? vec4(0.0) : texelFetch(shape, p, 0); }
  float solid(ivec2 p) { return any(lessThan(p, ivec2(0))) || any(greaterThanEqual(p, size)) ? 0.0 : step(0.5, texelFetch(colour, p, 0).a); }
  float far(vec4 s) { return (s.r * 255.0 + s.g) / 255.0 * 4.0; }
  void main() {
    size = textureSize(colour, 0);
    ivec2 p = ivec2(gl_FragCoord.xy);
    float here = texelFetch(colour, p, 0).a;
    mark = vec4(0.0);
    if (here < 0.5) return;
    float d = far(at(p));
    bool line = false, lash = false;
    int two = max(1, int(2.0 * px + 0.5)), one = max(1, int(px + 0.5));
    for (int i = 0; i < 4; i++) {
      ivec2 o = i == 0 ? ivec2(1, 0) : i == 1 ? ivec2(0, 1) : i == 2 ? ivec2(1, 1) : ivec2(1, -1);
      if (solid(p + o * two) * solid(p - o * two) < 0.5) continue;
      vec2 bend = at(p + o * one).ba - at(p - o * one).ba;
      float turn = length(bend) * 2.0;
      line = line || far(at(p + o * two)) + far(at(p - o * two)) - 2.0 * d > 0.05 || turn > 0.95; // where one part ends in front of another, on one side only: on both, the line is twice as thick
      if (${PAINT}) line = line || abs(texelFetch(colour, p + o * one, 0).a - texelFetch(colour, p - o * one, 0).a) > 0.03;
      else lash = lash || (here < 0.85 && turn > 0.34);
    }
    mark = vec4(line ? 1.0 : 0.0, lash ? 1.0 : 0.0, 1.0, 1.0);
  }`
  const FINISH = `#version 300 es
  precision highp float;
  uniform sampler2D colour, marks, shape; uniform int ss; uniform float px, shut; uniform vec3 line, ink, lash; uniform vec2 rim; uniform vec3 bristle; // where the body's middle is, and how far the hair stands up
  out vec4 result;
  const vec3 paper = vec3(1.0, 0.99, 0.965);
  ivec2 size;
  vec4 mk(ivec2 p) { return any(lessThan(p, ivec2(0))) || any(greaterThanEqual(p, size)) ? vec4(0.0) : texelFetch(marks, p, 0); }
  bool near(ivec2 p, float r, int n) {
    for (int i = 0; i < n; i++) {
      float a = 6.2832 * float(i) / float(n);
      if (mk(p + ivec2(round(vec2(cos(a), sin(a)) * r))).b > 0.5) return true;
    }
    return false;
  }
  /** Hair on end: only the silhouette changes. A pixel outside it reads the picture from further in, tooth by tooth. */
  ivec2 combed(ivec2 p) {
    vec2 inward = vec2(0.0);
    for (int i = 0; i < 16; i++) {
      vec2 o = vec2(cos(6.2832 * float(i) / 16.0), sin(6.2832 * float(i) / 16.0));
      inward += o * (mk(p + ivec2(round(o * rim.x * 1.5))).b + mk(p + ivec2(round(o * rim.x * 3.5))).b);
    }
    if (dot(inward, inward) < 0.01) return p;
    vec2 v = vec2(p) - bristle.xy;
    float turn = (atan(v.y, v.x) / 6.2832 + 0.5) * 36.0, k = floor(turn);
    float tall = 0.55 + 0.45 * fract(sin(k * 12.9898) * 43758.5);
    tall *= smoothstep(-44.0, -20.0, v.y / rim.x); // not the paws
    return p + ivec2(round(normalize(inward) * bristle.z * tall * (1.0 - abs(fract(turn) * 2.0 - 1.0))));
  }
  void main() {
    size = textureSize(marks, 0);
    ivec2 base = ivec2(gl_FragCoord.xy) * ss;
    int g = max(1, int(px + 0.5));
    vec4 sum = vec4(0.0);
    for (int y = 0; y < ss; y++) for (int x = 0; x < ss; x++) {
      ivec2 p = base + ivec2(x, y);
      vec4 m = mk(p);
      if (m.b > 0.5) {
        vec3 c = texelFetch(colour, p, 0).rgb;
        vec4 e = max(max(mk(p + ivec2(g, 0)), mk(p - ivec2(g, 0))), max(mk(p + ivec2(0, g)), mk(p - ivec2(0, g))));
        e = max(e, m);
        if (e.r > 0.5 && distance(c, line) > 0.03) c = line;
        if (e.g > 0.5) c = mix(c, lash, smoothstep(0.55, 0.9, shut));
        ${JELLY ? `vec2 n = texelFetch(shape, p, 0).ba * 2.0 - 1.0; // thin in the middle, solid towards the edge and where it shines
        float body = max(mix(${num(1 - JELLY.clear)}, 0.94, pow(min(length(n), 1.0), 3.0)), smoothstep(0.90, 0.99, min(c.r, c.b)));
        sum += vec4(c, 1.0) * (e.r > 0.5 ? 1.0 : body);` : 'sum += vec4(c, 1.0);'}
        continue;
      }
      ivec2 plain = p;
      if (bristle.z > 0.5) {
        p = combed(p);
        if (mk(p).b > 0.5) { sum += vec4(texelFetch(colour, p, 0).rgb, 1.0); continue; }
      }
      if (near(p, rim.x, 12) || near(p, rim.x * 0.5, 6)) sum += vec4(ink, 1.0);
      else if (near(plain, rim.y + bristle.z * 0.6, 28) || near(plain, rim.y * 0.6, 14)) sum += vec4(paper, 1.0);
    }
    result = sum / float(ss * ss);
  }`

  let skinImage = null
  const skinReady = PAINT ? Promise.resolve() : new Promise((ok) => { skinImage = new Image(); skinImage.onload = ok; skinImage.src = SKIN })

  // Fur, the markings (muzzle, chest, paws, tail tip), lines, closed eyes, outline and iris.
  const COATS = {
    'hachiware-kimera': { fur: [0.985, 0.98, 0.965], marks: [0.985, 0.98, 0.965], line: [0.10, 0.10, 0.12], lash: [0.10, 0.10, 0.12], ink: [0.10, 0.10, 0.12], iris: [0.995, 0.99, 0.98] },
    black: { fur: DATA.ink, marks: DATA.ink, line: [0.42, 0.4, 0.53], lash: [0.74, 0.72, 0.82], ink: DATA.ink, iris: [0.42, 0.86, 0.62] },
    white: { fur: [0.985, 0.978, 0.955], marks: [0.985, 0.978, 0.955], line: [0.66, 0.64, 0.72], lash: [0.3, 0.28, 0.37], ink: [0.2, 0.18, 0.26], iris: [0.3, 0.62, 0.92], whites: [0.79, 0.87, 0.94] },
    tuxedo: { fur: DATA.ink, marks: [0.985, 0.975, 0.945], line: DATA.line, lash: DATA.lash, ink: DATA.ink, iris: [0.42, 0.86, 0.62] },
  }

  if (DATA.foreign) COATS[DATA.defaultCoat] = { ...COATS['hachiware-kimera'], line: DATA.line, lash: DATA.lash, ink: DATA.ink }

  /** The coat of a name. Kimera comes in any colour: "hachiware-kimera#f0563a" has that one where it is blue. */
  function coatOf(called) {
    const name = String(called).replace(/^kimera(?=#|$)/, 'hachiware-kimera') // its name up to 0.1.6
    const [, base, hex] = /^([\w-]+)#([0-9a-f]{6})$/i.exec(name) || []
    if (!hex || !PAINT || DATA.foreign || base !== DATA.defaultCoat) return COATS[name]
    const mark = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    return { ...COATS[base], mark, claw: [...mark.map((v) => 0.45 * v + 0.55), 1] }
  }

  /** The texture in another coat: flat colours are swapped one for one. */
  function dye(coat) {
    const c = document.createElement('canvas')
    const w = (c.width = skinImage.naturalWidth), h = (c.height = skinImage.naturalHeight)
    const g = c.getContext('2d')
    g.drawImage(skinImage, 0, 0)
    const img = g.getImageData(0, 0, w, h), d = img.data
    const bytesOf = (v) => v.map((x) => Math.round(x * 255))
    const is = (i, v) => Math.abs(d[i] - v[0]) + Math.abs(d[i + 1] - v[1]) + Math.abs(d[i + 2] - v[2]) < 12
    const [fur, marks, line] = [DATA.ink, [0.985, 0.975, 0.945], DATA.line].map(bytesOf)
    const toWhites = coat.whites && bytesOf(coat.whites) // white fur needs eyes that stand out from it
    const [toFur, toMarks, toLine] = [coat.fur, coat.marks, coat.line].map(bytesOf)
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i += 4) {
        const u = (x / w) * 1024, v = (y / h) * 1024
        const keep = (u < 290 && v > 125 && v < 435) || (u > 335 && u < 510 && v > 555 && v < 685) // whites of the eyes, teeth
        const eye = toWhites && u < 290 && v > 125 && v < 435 && d[i + 2] > 200
        const to = eye ? toWhites : is(i, fur) ? toFur : is(i, line) ? toLine : !keep && is(i, marks) ? toMarks : null
        if (to) { d[i] = to[0]; d[i + 1] = to[1]; d[i + 2] = to[2] }
      }
    }
    g.putImageData(img, 0, 0)
    return c
  }

  /** A length of at least `v` CSS pixels that is whole both in those and in pixels of the screen, so nothing is resampled. */
  const whole = (v, ratio) => {
    let best = Math.ceil(v), off = 1
    for (let n = best; n < best + 20 && off > 0.01; n++) { const e = Math.abs(n * ratio - Math.round(n * ratio)); if (e < off - 0.01) { best = n; off = e } }
    return best
  }
  /** A point of the model on the picture, in floor units from the cat's floor point: right and down. */
  const seen = (x, y, z, ch, sh) => {
    const f = DATA.pivot - y, r = -x
    return [f * ch - r * sh, (f * sh + r * ch) * SIN - z * COS]
  }

  const POS = floats(DATA.pos), BONE = bytes(DATA.bone), WEIGHT = bytes(DATA.weight)
  /** For each bone with skin on it, the middle and half the size of a box round that skin. A vertex is never outside all of its bones' boxes. */
  const BOXES = (() => {
    const lo = new Float64Array(BONES * 3).fill(9), hi = new Float64Array(BONES * 3).fill(-9), held = new Set()
    for (let i = 0; i < BONE.length; i++) {
      if (!WEIGHT[i]) continue
      const o = BONE[i] * 3, v = (i >> 2) * 3
      held.add(BONE[i])
      for (let k = 0; k < 3; k++) { lo[o + k] = Math.min(lo[o + k], POS[v + k]); hi[o + k] = Math.max(hi[o + k], POS[v + k]) }
    }
    const box = (b, last, f) => [...[0, 1, 2].map((k) => f(lo[b * 3 + k], hi[b * 3 + k]) / 2), last]
    return [...held].sort((a, b) => a - b).map((b) => ({ b, mid: box(b, 1, (l, h) => l + h), half: box(b, 0, (l, h) => h - l) }))
  })()

  /** How the head is turned by the way it looks. */
  const gazing = ({ yaw = 0, nod = 0 }) => {
    const [cy, sy, cn, sn] = [Math.cos(yaw), -Math.sin(yaw), Math.cos(nod), Math.sin(nod)]
    return [cy, -sy, 0, 0, cn * sy, cn * cy, -sn, 0, sn * sy, sn * cy, cn, 0]
  }

  const density = () => Math.min(3, window.devicePixelRatio || 1)
  /** A canvas that can draw the cat. `unit` is the length of one floor unit in CSS pixels. */
  function createView(unit, ratio = density(), worn = PLAIN) {
    if (!coatOf(worn)) worn = PLAIN
    let coat = coatOf(worn)
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: true })
    if (!gl) return null
    const [wide, high] = [whole(VIEW.w * unit, ratio), whole(VIEW.h * unit, ratio)]
    const w = (canvas.width = Math.round(wide * ratio)), h = (canvas.height = Math.round(high * ratio))
    canvas.style.width = `${wide}px`
    canvas.style.height = `${high}px`
    const ss = w > 460 ? 2 : 3
    const [W, H] = [w * ss, h * ss]

    const program = (vs, fs) => {
      const p = gl.createProgram()
      const parts = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => {
        const s = gl.createShader(type)
        gl.shaderSource(s, src)
        gl.compileShader(s)
        gl.attachShader(p, s)
        return s
      })
      gl.linkProgram(p)
      const verify = () => {
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error([...parts.map((s) => gl.getShaderInfoLog(s)), gl.getProgramInfoLog(p)].filter(Boolean).join('\n'))
      }
      const at = {}
      return { verify, use: () => gl.useProgram(p), at: (n) => (at[n] ??= gl.getUniformLocation(p, n)) }
    }
    const surface = program(VERTEX, SURFACE), lines = program(SCREEN, LINES), finish = program(SCREEN, FINISH)
    for (const p of [surface, lines, finish]) p.verify() // asking waits for the compiler, so not before all of them are under way

    const mesh = gl.createVertexArray()
    gl.bindVertexArray(mesh)
    const attribute = (slot, data, size, type, normal) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
      gl.enableVertexAttribArray(slot)
      gl.vertexAttribPointer(slot, size, type, normal, 0, 0)
    }
    const lids = new Set(DATA.lids)
    attribute(0, POS, 3, gl.FLOAT, false)
    attribute(1, shorts(DATA.nor), 3, gl.SHORT, true)
    attribute(2, shorts(DATA.tex), 2, gl.SHORT, true)
    attribute(3, BONE, 4, gl.UNSIGNED_BYTE, false)
    attribute(4, WEIGHT, 4, gl.UNSIGNED_BYTE, true)
    attribute(5, Float32Array.from({ length: DATA.count }, (_, v) => {
      let s = 0
      for (let i = v * 4; i < v * 4 + 4; i++) if (lids.has(BONE[i])) s += WEIGHT[i] / 255
      return s
    }), 1, gl.FLOAT, false)
    attribute(6, PAINT ? floats(DATA.paint, 4096) : new Float32Array(DATA.count * 3), 3, gl.FLOAT, false)
    const tris = new Uint16Array(bytes(DATA.tris).buffer)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, tris, gl.STATIC_DRAW)
    const empty = gl.createVertexArray()

    const texture = (filter) => {
      const t = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D, t)
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
      return t
    }
    const target = (n, depth) => {
      const f = gl.createFramebuffer()
      const list = Array.from({ length: n }, () => {
        const t = texture(gl.NEAREST)
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, W, H)
        return t
      })
      gl.bindFramebuffer(gl.FRAMEBUFFER, f)
      list.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0))
      gl.drawBuffers(list.map((_, i) => gl.COLOR_ATTACHMENT0 + i))
      if (depth) {
        const r = gl.createRenderbuffer()
        gl.bindRenderbuffer(gl.RENDERBUFFER, r)
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH24_STENCIL8, W, H)
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, r)
      }
      return { f, list }
    }
    const shot = target(2, true), marked = target(1, false)
    const skins = new Map()
    /** The texture of the coat it wears, made the first time; null while the picture for it is loading. */
    const skinOf = () => {
      const key = PAINT ? '' : worn // a painted cat only needs something to bind
      if (!skins.has(key)) {
        if (!PAINT && !(skinImage.complete && skinImage.naturalWidth)) return null
        skins.set(key, texture(gl.LINEAR))
        if (PAINT) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
        else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, dye(coat))
      }
      return skins.get(key)
    }
    const bind = (p, name, unitNo, t) => {
      gl.activeTexture(gl.TEXTURE0 + unitNo)
      gl.bindTexture(gl.TEXTURE_2D, t)
      gl.uniform1i(p.at(name), unitNo)
    }

    let shade = SHADE
    const world = new Float32Array(LENGTH), skinning = new Float32Array(LENGTH), look = new Float32Array(12), tmp = new Float32Array(12)
    const detail = (unit * ratio * ss) / 372 // line sizes were tuned at 372 pixels to the unit

    /** Where on the canvas the skinned cat is, with `room` around it for its outline: left, bottom, width, height. */
    function boxOf(ch, sh, room) {
      let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity
      for (const { b, mid, half } of BOXES) {
        // As in seen(): how far right and down each axis of the box goes, and so its middle and its reach.
        let x = DATA.pivot * ch, y = DATA.pivot * sh * SIN, dx = 0, dy = 0
        for (let k = 0; k < 4; k++) {
          const mx = skinning[b * 12 + k], my = skinning[b * 12 + 4 + k], mz = skinning[b * 12 + 8 + k]
          const across = mx * sh - my * ch, down = -(my * sh + mx * ch) * SIN - mz * COS
          x += across * mid[k]; y += down * mid[k]
          dx += Math.abs(across) * half[k]; dy += Math.abs(down) * half[k]
        }
        left = Math.min(left, x - dx); right = Math.max(right, x + dx)
        top = Math.min(top, y - dy); bottom = Math.max(bottom, y + dy)
      }
      const edge = room / ss + 2
      const at = (v, long) => clamp(v, 0, long)
      const l = at(Math.floor(((left + VIEW.x) * unit * w) / wide - edge), w), r = at(Math.ceil(((right + VIEW.x) * unit * w) / wide + edge), w)
      const t = at(Math.floor(((top + VIEW.y) * unit * h) / high - edge), h), u = at(Math.ceil(((bottom + VIEW.y) * unit * h) / high + edge), h)
      return [l, h - u, r - l, u - t]
    }

    /**
     * Draw a pose. `face` turns the head and the eyes on top of it; `mood` holds shut, pupil, swirl, coil and puff.
     * Returns the top of the head and the mouth, in floor units from the cat's floor point.
     */
    function draw(pose, heading, face = {}, mood = {}) {
      if (LOOK && !FACE) face = {} // nothing on it can look anywhere
      const skin = skinOf()
      if (!skin) return null
      const [ch, sh] = [Math.cos(heading), Math.sin(heading)]
      compose(world, pose)
      // In profile the face turns a little to the viewer.
      const o = DATA.head * 12
      const [hx, hy, hz] = [world[o + 3], world[o + 7], world[o + 11]]
      look.set(gazing(face))
      for (let r = 0; r < 3; r++) look[r * 4 + 3] = [hx, hy, hz][r] - (look[r * 4] * hx + look[r * 4 + 1] * hy + look[r * 4 + 2] * hz)
      for (let b = 0; b < BONES; b++) {
        if (ON_HEAD[b]) { tmp.set(world.subarray(b * 12, b * 12 + 12)); mul(world, b * 12, look, 0, tmp, 0) }
        if (b === DATA.rig.eyes[0] || b === DATA.rig.eyes[1]) spinAt(world, b * 12, face.eyeNod || 0, 0, -(face.eyeYaw || 0))
        mul(skinning, b * 12, world, b * 12, BIND, b * 12)
      }

      const puff = 8 * detail * (mood.puff || 0)
      const area = boxOf(ch, sh, 17 * detail + 2 * puff)

      gl.disable(gl.SCISSOR_TEST) // or it would hold the clearing back as well
      gl.viewport(0, 0, W, H)
      gl.bindFramebuffer(gl.FRAMEBUFFER, shot.f)
      gl.enable(gl.DEPTH_TEST)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT)
      surface.use()
      gl.bindVertexArray(mesh)
      gl.uniform4fv(surface.at('B'), skinning)
      gl.uniform2f(surface.at('turn'), ch, sh)
      gl.uniform4f(surface.at('view'), VIEW.x, VIEW.y, wide / unit, high / unit)
      gl.uniform1f(surface.at('pivot'), DATA.pivot)
      gl.uniform3fv(surface.at('tint'), coat.iris)
      if (LOOK) { gl.uniform3fv(surface.at('mark'), coat.mark || LOOK.mark); gl.uniform4fv(surface.at('claw'), coat.claw || [0, 0, 0, 0]) }
      gl.uniform3fv(surface.at('tone'), shade ? shade.tone : [1, 1, 1])
      if (shade) gl.uniform4f(surface.at('light'), shade.edge, shade.rim, shade.soft, shade.fur)
      gl.uniform1f(surface.at('shut'), mood.shut || 0)
      // Any look to the side reads as a full sidelong glance; at rest the pupils already sit a little off centre.
      gl.uniform2f(surface.at('gaze'), GLANCE * Math.tanh(0.5 - (face.eyeYaw || 0) * 16), -(face.eyeNod || 0) * 0.16)
      gl.uniform3f(surface.at('iris'), mood.pupil || 23, mood.swirl || 0, mood.coil || 0)
      bind(surface, 'skin', 0, skin)
      const [open, inside] = (DATA.mask || [0, 0]).map((v) => v * 3), rest = tris.length - open - inside
      const some = (from, count) => gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, from * 2)
      some(0, rest)
      if (inside) { // the last triangles only show where those before them can be seen, one over the other in their order
        gl.enable(gl.STENCIL_TEST)
        gl.stencilFunc(gl.ALWAYS, 1, 255)
        gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE)
        some(rest, open)
        gl.disable(gl.DEPTH_TEST)
        gl.stencilFunc(gl.EQUAL, 1, 255)
        gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP)
        some(rest + open, inside)
        gl.disable(gl.STENCIL_TEST)
      }

      gl.disable(gl.DEPTH_TEST)
      gl.bindVertexArray(empty)
      gl.bindFramebuffer(gl.FRAMEBUFFER, marked.f)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.enable(gl.SCISSOR_TEST)
      gl.scissor(...area.map((v) => v * ss))
      lines.use()
      bind(lines, 'colour', 0, shot.list[0])
      bind(lines, 'shape', 1, shot.list[1])
      gl.uniform1f(lines.at('px'), detail)
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      gl.viewport(0, 0, w, h)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.disable(gl.SCISSOR_TEST)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.enable(gl.SCISSOR_TEST)
      gl.scissor(...area)
      finish.use()
      bind(finish, 'colour', 0, shot.list[0])
      bind(finish, 'marks', 1, marked.list[0])
      if (JELLY) bind(finish, 'shape', 2, shot.list[1])
      gl.uniform1i(finish.at('ss'), ss)
      gl.uniform1f(finish.at('px'), detail)
      gl.uniform1f(finish.at('shut'), mood.shut || 0)
      gl.uniform2f(finish.at('rim'), 4.6 * detail, 17 * detail)
      gl.uniform3f(finish.at('bristle'), ((VIEW.x * unit) / wide) * W, (1 - ((VIEW.y - 0.6) * unit) / high) * H, puff)
      gl.uniform3fv(finish.at('line'), coat.line)
      gl.uniform3fv(finish.at('ink'), coat.ink)
      gl.uniform3fv(finish.at('lash'), coat.lash)
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      const place = (p) => {
        const [x, y] = seen(...through(world, o, p), ch, sh)
        return { x, y }
      }
      return { ...place(DATA.top || [0, 0.83, 0]), mouth: place(MOUTH) }
    }
    const wear = (name) => {
      const next = name !== worn && coatOf(name)
      if (!next) return
      worn = name
      coat = next
    }
    return { canvas, draw, wear, get shade() { return shade }, set shade(v) { shade = v }, dispose: () => gl.getExtension('WEBGL_lose_context')?.loseContext() }
  }
