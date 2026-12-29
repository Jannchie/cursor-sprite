<script setup>
import { RButton, RColorField, RDropzone, RSlider, RSwitch } from '@roku-ui/vue'
import { computed, onMounted, reactive, ref, shallowReactive, watch } from 'vue'
import { another, breedOf, colorOf, COLORS, keysOf, kimera, MOST, ORIGINAL } from '../../desktop/shared/characters.js'
import PROMPT from '../../docs/character-prompt.txt?raw'
import { EXAMPLES } from './examples.js'
import { portraits } from './portrait.js'
import { lang, LANGS, speak, T } from './words.js'

const REPO = 'https://github.com/Jannchie/cursor-sprite'
const readme = computed(() => (lang.value === 'en' ? `${REPO}#web-page` : `${REPO}/blob/main/README.${lang.value}.md`))
const CODE = '<script src="cursor-sprite.js"><\/script>\n<script>\n  CursorSprite.start({ size: 200 })\n<\/script>'

const touch = matchMedia('(hover: none)').matches
const cats = reactive(Object.keys(T.value.names).map((id) => ({ id })))
const nameOf = ({ id, title }) => T.value.names[id] || T.value.borrowed[id] || title
const pictures = shallowReactive({})
/** The coat of every cat on the page. */
const cast = ref(['shorthair'])
const picked = ref(0)
const COLOURS = COLORS.map((c) => c || ORIGINAL)
const colour = computed({
  get: () => colorOf(cast.value[picked.value]) || ORIGINAL,
  set: (c) => { cast.value = cast.value.map((was, i) => (i === picked.value ? kimera(c) : was)) },
})
const members = computed(() => {
  const keys = keysOf(cast.value)
  return cast.value.map((coat, i) => ({ coat, key: keys[i], ...cats.find((c) => c.id === breedOf(coat)) }))
})
const size = ref(touch ? 150 : 260)
const footprints = ref(false)
const shy = ref(true)
const wrong = ref('')
const busy = ref(false)
const fetching = ref('')
let flock = null, x = innerWidth * (touch ? 0.6 : 0.72), y = innerHeight * (touch ? 0.8 : 0.66)

const point = (clientX, clientY) => dispatchEvent(new PointerEvent('pointermove', { clientX, clientY, pointerType: 'mouse' }))
addEventListener('pointermove', (e) => { x = e.clientX; y = e.clientY })
// The cats take no notice of a finger; here a tap stands in for the pointer.
addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') point(e.clientX, e.clientY) })

function start() {
  const Cat = window.CursorSprite
  if (!Cat) return
  flock?.stop()
  flock = Cat.start({ coats: [...cast.value], count: cast.value.length, size: size.value, footprints: footprints.value, shy: shy.value, force: touch })
  point(x, y)
}
function add(id) {
  if (cast.value.length >= MOST) return
  picked.value = cast.value.length
  cast.value = [...cast.value, another(id, cast.value)]
}
function leave(i) {
  const left = cast.value.filter((_, k) => k !== i)
  if (i < picked.value || picked.value === left.length) picked.value--
  cast.value = left
}
/** Pictures of the coats that have none, if the file of the cat has come by now. */
const draw = () => Object.assign(pictures, portraits([...new Set([...cats.map((c) => c.id), ...cast.value])].filter((c) => window.CursorSprite.clan[breedOf(c)] && !pictures[c])))
let later = 0, drawn = 0
watch(cast, (list, was) => {
  if (flock) flock.cast = [...list]
  clearTimeout(drawn)
  drawn = setTimeout(draw, list.length === was.length ? 150 : 0) // a colour may still be on the move
})
watch(size, () => { clearTimeout(later); later = setTimeout(start, 150) })
watch(footprints, (on) => { if (flock) flock.footprints = on })
watch(shy, (on) => { if (flock) flock.shy = on })

/** Put a picture on the canvas of its button. */
const vDraw = (canvas, { value }) => {
  if (!value || canvas.drawn === value) return
  const { width: w, height: h } = value, whole = Object.assign(document.createElement('canvas'), { width: w, height: h })
  whole.getContext('2d').putImageData(value, 0, 0)
  const k = Math.min(1, Math.min(canvas.clientWidth / w, canvas.clientHeight / h) * devicePixelRatio) // left to the browser, thin lines break up
  canvas.width = Math.round(w * k)
  canvas.height = Math.round(h * k)
  const g = canvas.getContext('2d')
  g.imageSmoothingQuality = 'high'
  g.drawImage(whole, 0, 0, canvas.width, canvas.height)
  canvas.drawn = value
}
async function take(files) {
  wrong.value = ''
  busy.value = true
  await new Promise((done) => setTimeout(done, 50)) // let the page say so: a recipe keeps the page busy for a second
  let again = false
  for (const f of files) {
    try {
      const id = await window.CursorSprite.load(f)
      delete pictures[id] // it may have come before, looking otherwise
      if (!cats.some((c) => c.id === id)) cats.push({ id, title: window.CursorSprite.clan[id].title })
      if (cast.value.includes(id)) again = true
      else add(id)
    } catch (e) { wrong.value += `${f.name}: ${e.message}\n` }
  }
  busy.value = false
  draw()
  if (again) start() // one that is there has come anew
}
/** Put an example on the page; its file is only fetched for that. */
async function borrow({ id, file }) {
  if (cats.some((c) => c.id === id)) return add(id)
  fetching.value = id
  try {
    const r = await fetch(file)
    if (!r.ok) throw new Error(r.status)
    await take([new File([await r.blob()], `${id}.json`)])
  } catch (e) { wrong.value = `${id}.json: ${e.message}` }
  fetching.value = ''
}
// A file may be dropped anywhere, not only on the area for it.
addEventListener('dragover', (e) => e.preventDefault())
addEventListener('drop', (e) => { if (e.defaultPrevented) return; e.preventDefault(); if (e.dataTransfer.files.length) take([...e.dataTransfer.files]) })

const script = (src) => new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src, onload: ok, onerror: no })))
onMounted(async () => {
  await script('/cursor-sprite.js')
  await window.CursorSprite.ready
  start()
  draw()
  await script('/cursor-sprite-classic.js') // the black and white cats, in a file of their own
  await window.CursorSprite.ready
  draw()
})
</script>

<template>
  <main class="page-one">
    <header class="first">
      <div class="langs" role="group" aria-label="Language">
        <button v-for="(name, l) in LANGS" :key="l" type="button" :lang="l" :aria-pressed="lang === l" @click="speak(l)">{{ name }}</button>
      </div>
      <h1><svg aria-label="Cursor Sprite" role="img"><text y=".8em">Cursor Sprite</text></svg></h1>
      <p class="lead">{{ T.lead }}<template v-if="touch"><br>{{ T.tap }}</template></p>
      <div class="links">
        <a class="btn btn--primary" :href="`${REPO}/releases/latest`">{{ T.get }}</a>
        <a class="btn" href="#own">{{ T.make }}</a>
        <a class="btn" :href="REPO">GitHub</a>
      </div>
    </header>

    <section id="own">
      <h2>{{ T.own }}</h2>
      <div>
        <p class="how">{{ T.how }}</p>
        <p class="more own"><RButton :copy="PROMPT" :copied-label="T.copied">{{ T.prompt }}</RButton><a class="btn" :href="`${REPO}/blob/main/.claude/skills/make-character-model/SKILL.md`">make-character-model skill</a><a class="btn" :href="`${REPO}/blob/main/docs/model-format.md`">{{ T.format }}</a></p>
        <RDropzone :label="T.load" accept=".json,.txt" multiple :disabled="busy" @files="take">{{ busy ? T.busy : T.load }}</RDropzone>
        <p v-if="wrong" class="wrong" role="alert">{{ wrong }}</p>
      </div>
    </section>

    <section id="examples">
      <h2>{{ T.examples }}</h2>
      <ul class="examples">
        <li v-for="e in EXAMPLES" :key="e.id">
          <picture><source :srcset="e.still" media="(prefers-reduced-motion: reduce)"><img :src="e.picture" alt="" loading="lazy"></picture>
          <h3>{{ T.borrowed[e.id] }}</h3>
          <a v-if="e.by" class="by" :href="e.from">{{ e.by }}</a>
          <div class="more">
            <RButton size="sm" :disabled="busy || !!fetching || cast.length >= MOST" :aria-label="`${T.add} ${T.borrowed[e.id]}`" @click="borrow(e)">{{ fetching === e.id ? T.busy : T.add }}</RButton>
            <a class="btn btn--sm" :href="e.file" download :aria-label="`${T.download} ${T.borrowed[e.id]}`">{{ T.download }}</a>
          </div>
        </li>
      </ul>
    </section>

    <section>
      <h2>{{ T.web }}</h2>
      <div>
        <pre class="code"><code>{{ CODE }}</code><RButton :copy="CODE" :label="T.copy" :copied-label="T.copied" size="sm" /></pre>
        <p class="more"><a class="btn" href="/cursor-sprite.js" download>cursor-sprite.js</a><a class="btn" :href="readme">{{ T.docs }}</a></p>
      </div>
    </section>

    <section>
      <h2>{{ T.cats }}</h2>
      <div>
        <div class="cats" role="group" :aria-label="T.cats">
          <div v-for="(c, i) in members" :key="c.key" class="member" :class="{ picked: i === picked }">
            <button class="cat" type="button" :aria-label="nameOf(c)" :aria-pressed="i === picked" @click="picked = i"><canvas v-draw="pictures[c.coat]" aria-hidden="true" /></button>
            <button v-if="cast.length > 1" class="leave" type="button" :aria-label="T.remove(nameOf(c))" @click="leave(i)">
              <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" /></svg>
            </button>
          </div>
        </div>
        <div v-if="members[picked].id === 'hachiware-kimera'" class="colours" role="group" :aria-label="T.colour">
          <button v-for="c in COLOURS" :key="c" class="colour" type="button" :aria-label="c" :aria-pressed="colour === c" :style="{ background: c }" @click="colour = c" />
          <RColorField v-model="colour" :label="T.colour" class="own-colour" />
        </div>
        <h3>{{ T.add }}</h3>
        <div class="cats more-cats" role="group" :aria-label="T.add">
          <button v-for="c in cats" :key="c.id" class="cat" type="button" :aria-label="nameOf(c)" :disabled="!pictures[c.id] || cast.length >= MOST" @click="add(c.id)">
            <canvas v-draw="pictures[c.id]" aria-hidden="true" />
          </button>
        </div>
        <div class="settings">
          <div><span>{{ T.size }}</span><span class="size"><RSlider v-model="size" :label="T.size" :min="80" :max="360" :step="10" /><span class="num">{{ size }}</span></span></div>
          <div><span>{{ T.footprints }}</span><RSwitch v-model="footprints" :label="T.footprints" /></div>
          <div><span>{{ T.shy }}</span><span class="shy"><input type="password" autocomplete="off" :placeholder="T.tryShy" :aria-label="T.tryShy"><RSwitch v-model="shy" :label="T.shy" /></span></div>
        </div>
      </div>
    </section>
  </main>
</template>
